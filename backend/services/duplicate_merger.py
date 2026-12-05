"""Spatial and semantic duplicate report clustering into one Master Ticket."""

from __future__ import annotations

import json
import math
import re
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional, Tuple

from config import IST
from db.database import (
    create_notification,
    get_connection,
    insert_report_row,
    now_ist_iso,
    row_to_ticket,
)
from schemas import PriorityLevel, TicketResponse

STOPWORDS = {
    "the",
    "a",
    "an",
    "at",
    "in",
    "on",
    "near",
    "is",
    "are",
    "and",
    "of",
    "for",
    "to",
    "with",
    "broken",
    "issue",
    "problem",
    "report",
}


def _haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlng / 2) ** 2
    )
    return 2 * r * math.asin(math.sqrt(a))


def _keywords(text: str) -> set[str]:
    tokens = set(re.findall(r"[a-z0-9]+", (text or "").lower()))
    return {t for t in tokens if len(t) > 2 and t not in STOPWORDS}


def _semantic_similarity(text_a: str, text_b: str) -> float:
    kw_a = _keywords(text_a)
    kw_b = _keywords(text_b)
    if not kw_a or not kw_b:
        return 0.0
    return len(kw_a & kw_b) / len(kw_a | kw_b)


def _distinct_room_conflict(text_a: str, text_b: str) -> bool:
    rooms_a = set(re.findall(r"\b(?:room|block|floor|wing)\s*([a-z0-9]+)\b", text_a.lower()))
    rooms_b = set(re.findall(r"\b(?:room|block|floor|wing)\s*([a-z0-9]+)\b", text_b.lower()))
    return bool(rooms_a and rooms_b and rooms_a.isdisjoint(rooms_b))


def _upgrade_priority(score: int) -> PriorityLevel:
    if score >= 93:
        return "Critical"
    if score >= 82:
        return "Urgent"
    if score >= 62:
        return "High"
    if score >= 40:
        return "Medium"
    return "Low"


async def try_merge_duplicate(
    place_id: str,
    venue_name: str,
    category: str,
    title: str,
    description: str,
    lat: float,
    lng: float,
    reporter_name: str,
    photo_url: Optional[str] = None,
    voice_transcript: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> Tuple[Optional[TicketResponse], bool, Optional[str]]:
    """Find an open Master Ticket in the same place/zone & category within 24h and merge if matching."""
    conn = await get_connection(db_path)
    try:
        cutoff = (datetime.now(IST) - timedelta(hours=24)).isoformat()
        cur = await conn.execute(
            """
            SELECT * FROM tickets
            WHERE category = ?
              AND status NOT IN ('Resolved', 'Verified')
              AND created_at >= ?
            ORDER BY priority_score DESC, created_at DESC
            """,
            (category, cutoff),
        )
        candidates = await cur.fetchall()
        incoming_text = f"{title} {description}"

        matched_row = None
        merge_reason = None

        for row in candidates:
            existing_text = f"{row['title']} {row['description']}"
            if _distinct_room_conflict(incoming_text, existing_text):
                continue

            same_place = row["place_id"] == place_id
            dist_m = _haversine_meters(lat, lng, row["lat"], row["lng"])
            sim = _semantic_similarity(incoming_text, existing_text)

            if same_place:
                matched_row = row
                merge_reason = (
                    f"Merged with active {category} ticket {row['ticket_id']} at {row['venue_name']} "
                    f"(same place_id, similarity {sim:.0%})."
                )
                break

            if dist_m <= 150.0 and sim >= 0.20:
                matched_row = row
                merge_reason = (
                    f"Merged spatially ({dist_m:.0f}m radius) & semantically ({sim:.0%}) "
                    f"with active ticket {row['ticket_id']}."
                )
                break

        if not matched_row:
            return None, False, None

        now_iso = now_ist_iso()
        new_count = int(matched_row["merged_report_count"]) + 1
        new_score = min(100, int(matched_row["priority_score"]) + 4)
        new_priority = _upgrade_priority(new_score)

        timeline = json.loads(matched_row["timeline_json"] or "[]")
        timeline.append(
            {
                "stage": "Duplicate Merged",
                "timestamp": now_iso,
                "actor": "EcoResolve Spatial & Semantic Merger",
                "note": f"Report #{new_count} from {reporter_name} merged; priority score boosted to {new_score}.",
            }
        )

        await conn.execute(
            """
            UPDATE tickets
            SET is_merged = 1,
                merged_report_count = ?,
                priority_score = ?,
                priority = ?,
                timeline_json = ?,
                updated_at = ?
            WHERE ticket_id = ?
            """,
            (
                new_count,
                new_score,
                new_priority,
                json.dumps(timeline),
                now_iso,
                matched_row["ticket_id"],
            ),
        )

        await insert_report_row(
            conn,
            master_ticket_id=matched_row["ticket_id"],
            reporter_name=reporter_name,
            description=description or title,
            place_id=place_id,
            lat=lat,
            lng=lng,
            photo_url=photo_url,
            voice_transcript=voice_transcript,
            created_at=now_iso,
        )

        await create_notification(
            conn,
            ticket_id=matched_row["ticket_id"],
            service_sector=matched_row["service_sector"],
            notif_type="merge",
            title=f"Report #{new_count} Merged into {matched_row['ticket_id']}",
            message=f"Duplicate {category} report at {venue_name} boosted priority to {new_priority} ({new_score}/100).",
            created_at=now_iso,
        )

        await conn.commit()

        cur2 = await conn.execute(
            "SELECT * FROM tickets WHERE ticket_id = ?", (matched_row["ticket_id"],)
        )
        updated_row = await cur2.fetchone()
        return row_to_ticket(updated_row), True, merge_reason
    finally:
        await conn.close()
