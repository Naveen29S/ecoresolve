"""Application settings, dual-sector mappings, and SLA / escalation constants."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from datetime import timedelta, timezone
from pathlib import Path
from typing import Dict, List, Set

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent

# Load .env from project root or backend directory if present
_ENV_FILES = (PROJECT_ROOT / ".env", BACKEND_DIR / ".env")
_ENV_MTIMES: Dict[Path, float] = {}


def _refresh_dotenv_if_changed(override: bool = True) -> None:
    """Reload .env files automatically if created or edited after startup."""
    for env_path in _ENV_FILES:
        if not env_path.exists():
            continue
        try:
            mtime = env_path.stat().st_mtime
        except OSError:
            continue
        prev = _ENV_MTIMES.get(env_path)
        if prev is None or mtime > prev:
            load_dotenv(env_path, override=override if prev is not None else False)
            _ENV_MTIMES[env_path] = mtime


_refresh_dotenv_if_changed(override=False)

IST = timezone(timedelta(hours=5, minutes=30))

CANONICAL_CATEGORIES: List[str] = [
    "Plumbing / Water",
    "Electrical",
    "Sanitation / Waste",
    "Food Safety / Hygiene",
    "Internet / IT",
    "Classroom / Facility",
    "Roads / Infrastructure",
]

VALID_STATUSES: List[str] = [
    "Reported",
    "Contact Resolved",
    "Dispatched",
    "Assigned",
    "In Progress",
    "Resolved",
    "Verified",
    "Escalated",
]

SLA_HOURS_BY_PRIORITY: Dict[str, int] = {
    "Critical": 2,
    "Urgent": 4,
    "High": 8,
    "Medium": 24,
    "Low": 48,
}

# Google Maps Places API (New) primaryType mappings
PUBLIC_PRIMARY_TYPES: Set[str] = {
    "local_government_office",
    "city_hall",
    "courthouse",
    "police",
    "fire_station",
    "post_office",
    "transit_station",
    "subway_station",
    "bus_station",
    "train_station",
    "light_rail_station",
    "park",
    "public_bath",
    "street_address",
    "route",
    "intersection",
    "neighborhood",
    "locality",
    "library",
}

PRIVATE_PRIMARY_TYPES: Set[str] = {
    "restaurant",
    "cafe",
    "bakery",
    "meal_takeaway",
    "meal_delivery",
    "food_store",
    "supermarket",
    "grocery_store",
    "shopping_mall",
    "department_store",
    "clothing_store",
    "shoe_store",
    "convenience_store",
    "store",
    "banquet_hall",
    "event_venue",
    "wedding_venue",
    "lodging",
    "hotel",
    "hostel",
    "guest_house",
    "apartment_building",
    "condominium_complex",
    "gym",
    "movie_theater",
    "gas_station",
    "pharmacy",
    "dental_clinic",
    "corporate_office",
}

AMBIGUOUS_INSTITUTION_TYPES: Set[str] = {
    "school",
    "primary_school",
    "secondary_school",
    "university",
    "hospital",
    "medical_center",
}

PUBLIC_NAME_KEYWORDS: Set[str] = {
    "government",
    "govt",
    "municipal",
    "corporation",
    "panchayat",
    "taluk",
    "collectorate",
    "public",
    "subway",
    "underpass",
    "bus stand",
    "railway",
    "metro",
    "anna university",
    "iit ",
    "nit ",
    "central university",
    "state university",
    "general hospital",
    "ward ",
    "highway",
    "main road",
    "street",
}

PRIVATE_NAME_KEYWORDS: Set[str] = {
    "private",
    "pg",
    "men's pg",
    "ladies pg",
    "hostel",
    "srm",
    "vit",
    "amity",
    "manipal",
    "apollo",
    "fortis",
    "mall",
    "marketcity",
    "supermarket",
    "freshmart",
    "restaurant",
    "cafe",
    "bakery",
    "hotel",
    "party hall",
    "marriage hall",
    "mandapam",
    "banquet",
    "dress",
    "textiles",
    "silk",
    "showroom",
    "apartments",
    "gated",
    "clinic",
    "tech park",
    "cinema",
}

FOOD_VENUE_TYPES: Set[str] = {
    "restaurant",
    "cafe",
    "bakery",
    "food_shop",
    "food_store",
    "supermarket",
    "grocery_store",
    "meal_takeaway",
}


def _as_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass
class Settings:
    """Runtime settings read from environment variables."""

    demo_mode: bool = field(default_factory=lambda: _as_bool(os.getenv("DEMO_MODE"), False))
    gemini_api_key: str = field(default_factory=lambda: os.getenv("GEMINI_API_KEY", "").strip())
    gemini_model: str = field(default_factory=lambda: os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip())
    google_maps_api_key: str = field(default_factory=lambda: os.getenv("GOOGLE_MAPS_API_KEY", "").strip())

    smtp_host: str = field(default_factory=lambda: os.getenv("SMTP_HOST", "").strip())
    smtp_port: int = field(default_factory=lambda: int(os.getenv("SMTP_PORT", "587")))
    smtp_user: str = field(default_factory=lambda: os.getenv("SMTP_USER", "").strip())
    smtp_pass: str = field(default_factory=lambda: os.getenv("SMTP_PASS", "").strip())
    smtp_from: str = field(default_factory=lambda: os.getenv("SMTP_FROM", "complaints@ecoresolve.in").strip())
    smtp_use_tls: bool = field(default_factory=lambda: _as_bool(os.getenv("SMTP_USE_TLS"), True))

    enable_local_yolo: bool = field(default_factory=lambda: _as_bool(os.getenv("ENABLE_LOCAL_YOLO"), False))
    yolo_model_path: Path = field(
        default_factory=lambda: Path(
            os.getenv("YOLO_MODEL_PATH", str(BACKEND_DIR / "models" / "pothole_yolo11.pt"))
        )
    )
    enable_local_whisper: bool = field(default_factory=lambda: _as_bool(os.getenv("ENABLE_LOCAL_WHISPER"), False))

    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", "").strip())
    database_path: Path = field(
        default_factory=lambda: Path(os.getenv("DATABASE_PATH", str(BACKEND_DIR / "db" / "ecoresolve.db")))
    )
    upload_dir: Path = field(
        default_factory=lambda: Path(os.getenv("UPLOAD_DIR", str(BACKEND_DIR / "uploads")))
    )
    supabase_url: str = field(default_factory=lambda: os.getenv("SUPABASE_URL", "").strip().rstrip("/"))
    supabase_service_key: str = field(default_factory=lambda: os.getenv("SUPABASE_SERVICE_KEY", "").strip())
    supabase_storage_bucket: str = field(
        default_factory=lambda: os.getenv("SUPABASE_STORAGE_BUCKET", "ecoresolve-evidence").strip()
        or "ecoresolve-evidence"
    )
    resend_api_key: str = field(default_factory=lambda: os.getenv("RESEND_API_KEY", "").strip())
    resend_from_email: str = field(
        default_factory=lambda: os.getenv("RESEND_FROM_EMAIL", "EcoResolve <onboarding@resend.dev>").strip()
        or "EcoResolve <onboarding@resend.dev>"
    )
    official_directory_path: Path = field(
        default_factory=lambda: BACKEND_DIR / "db" / "official_directory.json"
    )

    frontend_url: str = field(default_factory=lambda: os.getenv("FRONTEND_URL", "").strip().rstrip("/"))
    public_api_base_url: str = field(
        default_factory=lambda: os.getenv("PUBLIC_API_BASE_URL", "http://localhost:8000").rstrip("/")
    )
    cors_origins: List[str] = field(
        default_factory=lambda: [
            origin.strip().rstrip("/")
            for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
            if origin.strip()
        ]
    )

    def __post_init__(self) -> None:
        if self.frontend_url:
            for origin in self.frontend_url.split(","):
                cleaned = origin.strip().rstrip("/")
                if cleaned and cleaned not in self.cors_origins:
                    self.cors_origins.append(cleaned)


def get_settings() -> Settings:
    """Return fresh settings reflecting current environment variables."""
    _refresh_dotenv_if_changed(override=True)
    return Settings()


def resolve_escalation_channel(
    service_sector: str,
    venue_type: str,
    category: str,
) -> Dict[str, str]:
    """Return the authoritative escalation portal, URL, and helpline for a ticket."""
    if service_sector == "public":
        if category == "Sanitation / Waste":
            return {
                "escalation_portal": "Swachh City & CPGRAMS Municipal Portal",
                "escalation_url": "https://pgportal.gov.in/",
                "secondary_url": "https://www.swachh.city/",
                "helpline": "1913 / 155304",
            }
        return {
            "escalation_portal": "CPGRAMS (Centralized Public Grievance Portal)",
            "escalation_url": "https://pgportal.gov.in/",
            "secondary_url": "https://www.swachh.city/",
            "helpline": "1913",
        }

    # Private sector routing: food safety goes to FSSAI; retail/PGs/halls/campuses go to NCH 1915
    if category == "Food Safety / Hygiene" or venue_type in FOOD_VENUE_TYPES:
        return {
            "escalation_portal": "FSSAI Food Safety Connect (1800112100)",
            "escalation_url": "https://fssai.gov.in/food-safety-connect",
            "secondary_url": "https://consumerhelpline.gov.in/",
            "helpline": "1800112100",
        }

    return {
        "escalation_portal": "National Consumer Helpline (1915)",
        "escalation_url": "https://consumerhelpline.gov.in/",
        "secondary_url": "https://consumeraffairs.gov.in/pages/nch",
        "helpline": "1915",
    }
