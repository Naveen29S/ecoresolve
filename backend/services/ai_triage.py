"""Multimodal AI triage service using Gemini Interactions API (gemini-4-hydrogen),
optional local YOLO11/Whisper hooks, and rule-based classification fallback."""

from __future__ import annotations

import asyncio
import base64
from pathlib import Path
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from config import CANONICAL_CATEGORIES, Settings, get_settings
from schemas import (
    AITriageResult,
    BoundingBoxDetection,
    PlaceResolveResponse,
    PriorityLevel,
    ResourceType,
    ServiceSector,
)


class _GeminiTriageOutput(BaseModel):
    service_sector: ServiceSector = Field(
        description="Service sector: 'public' for civic/govt/streets/subways/govt campuses, 'private' for PGs/hostels/malls/restaurants/private campuses/halls."
    )
    venue_type: str = Field(description="Venue type slug such as public_university, public_subway, private_hostel_pg, restaurant, shopping_mall.")
    category: str = Field(
        description="Must be one of: Plumbing / Water, Electrical, Sanitation / Waste, Food Safety / Hygiene, Internet / IT, Classroom / Facility, Roads / Infrastructure."
    )
    title: str = Field(description="Concise actionable ticket title.")
    summary: str = Field(description="One-sentence diagnostic summary.")
    priority: PriorityLevel = Field(description="Critical, Urgent, High, Medium, or Low.")
    priority_score: int = Field(ge=0, le=100)
    safety_risk: str = Field(description="Short safety hazard description.")
    resource_type: ResourceType = Field(description="water, electricity, or none.")
    estimated_waste_per_hour: float = Field(ge=0.0, description="Estimated resource waste rate per hour in liters or kWh.")
    eco_unit: str = Field(description="liters, kWh, or none.")
    voice_transcript: Optional[str] = Field(default=None, description="Transcript if audio input was provided.")
    bounding_boxes: List[BoundingBoxDetection] = Field(default_factory=list)


def _priority_from_score(score: int) -> PriorityLevel:
    if score >= 93:
        return "Critical"
    if score >= 82:
        return "Urgent"
    if score >= 62:
        return "High"
    if score >= 40:
        return "Medium"
    return "Low"


def _run_optional_local_yolo(image_bytes: Optional[bytes], settings: Settings) -> List[BoundingBoxDetection]:
    if not settings.enable_local_yolo or not image_bytes:
        return []
    if not settings.yolo_model_path.exists():
        return []
    try:
        import io
        from PIL import Image
        from ultralytics import YOLO

        model = YOLO(str(settings.yolo_model_path))
        img = Image.open(io.BytesIO(image_bytes))
        w, h = img.size
        results = model.predict(img, verbose=False)
        boxes: List[BoundingBoxDetection] = []
        for res in results:
            names = res.names or {}
            for box in res.boxes:
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                cls_id = int(box.cls[0].item())
                conf = float(box.conf[0].item())
                label = str(names.get(cls_id, "hazard"))
                boxes.append(
                    BoundingBoxDetection(
                        box_2d=[
                            int(max(0, min(1000, y1 / h * 1000))),
                            int(max(0, min(1000, x1 / w * 1000))),
                            int(max(0, min(1000, y2 / h * 1000))),
                            int(max(0, min(1000, x2 / w * 1000))),
                        ],
                        label=label,
                        confidence=round(conf, 3),
                    )
                )
        return boxes
    except Exception:
        return []


def _run_optional_local_whisper(audio_bytes: Optional[bytes], settings: Settings) -> Optional[str]:
    if not settings.enable_local_whisper or not audio_bytes:
        return None
    try:
        import tempfile
        from faster_whisper import WhisperModel

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
            tmp.write(audio_bytes)
            tmp.flush()
            model = WhisperModel("tiny", compute_type="int8")
            segments, _ = model.transcribe(tmp.name)
            transcript = " ".join(seg.text.strip() for seg in segments).strip()
            return transcript or None
    except Exception:
        return None


def _call_gemini_sync(
    settings: Settings,
    prompt: str,
    image_bytes: Optional[bytes],
    image_mime_type: str,
    audio_bytes: Optional[bytes],
    audio_mime_type: str,
) -> _GeminiTriageOutput:
    from google import genai

    client = genai.Client(api_key=settings.gemini_api_key)
    inputs: List[Dict[str, Any]] = [{"type": "text", "text": prompt}]

    if image_bytes:
        inputs.append(
            {
                "type": "image",
                "data": base64.b64encode(image_bytes).decode("utf-8"),
                "mime_type": image_mime_type,
            }
        )
    if audio_bytes:
        inputs.append(
            {
                "type": "audio",
                "data": base64.b64encode(audio_bytes).decode("utf-8"),
                "mime_type": audio_mime_type,
            }
        )

    interaction = client.interactions.create(
        model=settings.gemini_model,
        input=inputs,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": _GeminiTriageOutput.model_json_schema(),
        },
    )
    return _GeminiTriageOutput.model_validate_json(interaction.output_text)


def _deterministic_triage(
    description: str,
    voice_transcript: Optional[str],
    place_context: Optional[PlaceResolveResponse],
    override_sector: Optional[ServiceSector],
    override_category: Optional[str],
    photo_filename: Optional[str] = None,
    local_boxes: Optional[List[BoundingBoxDetection]] = None,
) -> AITriageResult:
    combined = " ".join(
        part for part in [description, voice_transcript or "", photo_filename or ""] if part
    ).lower()

    sector: ServiceSector = override_sector or (
        place_context.service_sector if place_context else "public"
    )
    venue_name = place_context.venue_name if place_context else "Reported Facility"
    venue_type = place_context.venue_type if place_context else (
        "public_building" if sector == "public" else "private_venue"
    )
    assigned_authority = (
        place_context.assigned_authority
        if place_context
        else (f"{venue_name} Civic Dept" if sector == "public" else f"{venue_name} Management")
    )

    category = override_category if override_category in CANONICAL_CATEGORIES else ""
    resource_type: ResourceType = "none"
    waste_per_hr = 0.0
    eco_unit = "none"
    score = 68
    safety_risk = "Moderate operational impact"
    default_label = "Detected Hazard"

    if not category:
        if any(k in combined for k in ("subway", "underpass", "pothole", "road", "manhole", "footpath", "street", "flooded")):
            category = "Roads / Infrastructure"
            if any(k in combined for k in ("flood", "waterlog", "subway", "drain")):
                resource_type, waste_per_hr, eco_unit = "water", 95.0, "liters"
                score = 94
                safety_risk = "Critical - Commuter waterlogging & electrical exposure"
                default_label = "Flooded Subway / Drainage"
            else:
                score = 78
                safety_risk = "High - Road surface traffic hazard"
                default_label = "Road Pothole / Infrastructure"
        elif any(k in combined for k in ("food", "hygiene", "kitchen", "spoiled", "pest", "cockroach", "chiller", "dairy", "grease", "stale")):
            category = "Food Safety / Hygiene"
            if any(k in combined for k in ("chiller", "fridge", "freezer")):
                resource_type, waste_per_hr, eco_unit = "electricity", 3.0, "kWh"
            else:
                resource_type, waste_per_hr, eco_unit = "water", 15.0, "liters"
            score = 91
            safety_risk = "Critical - Foodborne contamination & FSSAI risk"
            default_label = "Food Hygiene Hazard"
        elif any(k in combined for k in ("pipe", "leak", "tank", "overflow", "water", "tap", "flush", "valve", "plumbing")):
            category = "Plumbing / Water"
            resource_type = "water"
            eco_unit = "liters"
            waste_per_hr = 60.0 if "burst" in combined else (45.0 if "tank" in combined or "overflow" in combined else 28.0)
            score = 88 if waste_per_hr >= 40 else 74
            safety_risk = "High - Continuous potable water loss & slip hazard"
            default_label = "Active Water Leak"
        elif any(k in combined for k in ("electric", "spark", "wire", "ac ", "air condition", "fan", "light", "power", "breaker", "escalator", "generator", "short")):
            category = "Electrical"
            resource_type = "electricity"
            eco_unit = "kWh"
            waste_per_hr = 4.5 if any(k in combined for k in ("ac", "chiller", "escalator", "generator")) else 2.2
            score = 84 if "spark" in combined or "short" in combined else 75
            safety_risk = "High - Electrical fire & shock hazard"
            default_label = "Electrical / HVAC Fault"
        elif any(k in combined for k in ("garbage", "trash", "waste", "washroom", "toilet", "sewage", "smell", "dirty", "sanitation")):
            category = "Sanitation / Waste"
            score = 72
            safety_risk = "Moderate-High - Sanitation & public health concern"
            default_label = "Sanitation / Waste Overflow"
        elif any(k in combined for k in ("wifi", "wi-fi", "internet", "network", "router", "projector")):
            category = "Internet / IT"
            score = 54
            safety_risk = "Low - Connectivity disruption"
            default_label = "IT / Network Fault"
        else:
            category = "Classroom / Facility"
            score = 64
            safety_risk = "Moderate - Facility maintenance required"
            default_label = "Facility Issue"

    # If local YOLO detected potholes, reinforce category & bounding boxes
    boxes = list(local_boxes or [])
    if boxes and any("pothole" in b.label.lower() for b in boxes):
        category = "Roads / Infrastructure"
        score = max(score, 82)
    elif not boxes:
        boxes = [BoundingBoxDetection(box_2d=[180, 160, 780, 840], label=default_label, confidence=0.91)]

    priority = _priority_from_score(score)
    clean_desc = (description or voice_transcript or f"{category} fault reported").strip()
    short_phrase = clean_desc[:72].rstrip(".")
    title = f"{short_phrase} at {venue_name}" if venue_name.lower() not in short_phrase.lower() else short_phrase

    return AITriageResult(
        service_sector=sector,
        venue_type=venue_type,
        category=category,
        title=title,
        summary=clean_desc,
        priority=priority,
        priority_score=score,
        safety_risk=safety_risk,
        assigned_authority=assigned_authority,
        resource_type=resource_type,
        estimated_waste_per_hour=waste_per_hr,
        eco_unit=eco_unit,
        voice_transcript=voice_transcript,
        bounding_boxes=boxes,
        confidence=0.91,
        triage_mode="yolo11_plus_fallback" if local_boxes else "heuristic_fallback",
    )


async def analyze_issue_multimodal(
    description: str = "",
    voice_transcript: Optional[str] = None,
    image_bytes: Optional[bytes] = None,
    image_mime_type: str = "image/jpeg",
    image_filename: Optional[str] = None,
    audio_bytes: Optional[bytes] = None,
    audio_mime_type: str = "audio/mp3",
    place_context: Optional[PlaceResolveResponse] = None,
    override_sector: Optional[ServiceSector] = None,
    override_category: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> AITriageResult:
    """Classify an issue report from photo, audio, description, and Google Place context."""
    cfg = settings or get_settings()

    local_boxes = _run_optional_local_yolo(image_bytes, cfg)
    whisper_text = _run_optional_local_whisper(audio_bytes, cfg)
    merged_transcript = voice_transcript or whisper_text

    if not cfg.demo_mode and cfg.gemini_api_key:
        venue_hint = ""
        if place_context:
            venue_hint = (
                f"Resolved Venue: {place_context.venue_name} ({place_context.formatted_address}), "
                f"primaryType={place_context.primary_type}, sector={place_context.service_sector}, "
                f"venue_type={place_context.venue_type}."
            )
        prompt = (
            "You are EcoResolve AI Triage for Indian campus, civic, and commercial issues.\n"
            f"{venue_hint}\n"
            f"Reporter text: {description or 'N/A'}\n"
            f"Voice transcript hint: {merged_transcript or 'N/A'}\n"
            f"Allowed categories: {', '.join(CANONICAL_CATEGORIES)}.\n"
            "Return strict JSON matching the schema, including normalized 2D bounding boxes [ymin, xmin, ymax, xmax] (0-1000) "
            "for visible faults and realistic hourly water (liters) or electricity (kWh) waste rates."
        )
        try:
            gem = await asyncio.to_thread(
                _call_gemini_sync,
                cfg,
                prompt,
                image_bytes,
                image_mime_type,
                audio_bytes,
                audio_mime_type,
            )
            sector: ServiceSector = override_sector or (
                place_context.service_sector if place_context else gem.service_sector
            )
            cat = override_category if override_category in CANONICAL_CATEGORIES else (
                gem.category if gem.category in CANONICAL_CATEGORIES else "Classroom / Facility"
            )
            boxes = local_boxes or gem.bounding_boxes
            return AITriageResult(
                service_sector=sector,
                venue_type=place_context.venue_type if place_context else gem.venue_type,
                category=cat,
                title=gem.title,
                summary=gem.summary,
                priority=gem.priority,
                priority_score=gem.priority_score,
                safety_risk=gem.safety_risk,
                assigned_authority=(
                    place_context.assigned_authority if place_context else "Municipal / Facility Authority"
                ),
                resource_type=gem.resource_type,
                estimated_waste_per_hour=gem.estimated_waste_per_hour,
                eco_unit=gem.eco_unit,
                voice_transcript=gem.voice_transcript or merged_transcript,
                bounding_boxes=boxes,
                confidence=0.95,
                triage_mode=f"gemini:{cfg.gemini_model}",
            )
        except Exception:
            # Safe fallback to deterministic classifier if Gemini API call fails
            pass

    return _deterministic_triage(
        description=description,
        voice_transcript=merged_transcript,
        place_context=place_context,
        override_sector=override_sector,
        override_category=override_category,
        photo_filename=image_filename,
        local_boxes=local_boxes,
    )
