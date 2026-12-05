"""Google Maps Places API (New), Geocoding/Geolocation APIs, website contact parser, and civic directory."""

from __future__ import annotations

import json
import logging
import math
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

from config import (
    AMBIGUOUS_INSTITUTION_TYPES,
    PRIVATE_NAME_KEYWORDS,
    PRIVATE_PRIMARY_TYPES,
    PUBLIC_NAME_KEYWORDS,
    PUBLIC_PRIMARY_TYPES,
    Settings,
    get_settings,
    resolve_escalation_channel,
)
from db.database import get_connection, now_ist_iso
from schemas import PhoneEntry, PlaceCandidate, PlaceResolveResponse, ServiceSector, VenueContact
from services.pg_directory_service import find_pg_match

PLACES_FIELD_MASK = (
    "places.id,places.displayName,places.formattedAddress,"
    "places.primaryType,places.nationalPhoneNumber,places.websiteUri,places.location"
)
PLACE_DETAILS_FIELD_MASK = (
    "id,displayName,formattedAddress,primaryType,nationalPhoneNumber,websiteUri,location"
)

EMAIL_REGEX = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
IGNORED_EMAIL_EXTENSIONS = (".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".css", ".js")
PREFERRED_EMAIL_PREFIXES = (
    "grievance",
    "complaints",
    "complaint",
    "support",
    "helpdesk",
    "guestcare",
    "customercare",
    "care",
    "info",
    "contact",
    "admin",
    "feedback",
    "warden",
)


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlng / 2) ** 2
    )
    return 2 * r * math.asin(math.sqrt(a))


def _load_directory(directory_path: Path) -> Dict[str, Any]:
    with directory_path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def classify_sector_and_venue_type(
    primary_type: str,
    display_name: str,
    address: str = "",
) -> Tuple[ServiceSector, str]:
    """Determine Public vs Private service sector and canonical venue_type."""
    ptype = (primary_type or "").lower().strip()
    haystack = f"{display_name} {address}".lower()

    has_public_kw = any(kw in haystack for kw in PUBLIC_NAME_KEYWORDS)
    has_private_kw = any(kw in haystack for kw in PRIVATE_NAME_KEYWORDS)

    if ptype in PRIVATE_PRIMARY_TYPES and not ("govt" in haystack or "government" in haystack):
        sector: ServiceSector = "private"
    elif ptype in PUBLIC_PRIMARY_TYPES and not has_private_kw:
        sector = "public"
    elif ptype in AMBIGUOUS_INSTITUTION_TYPES:
        if has_private_kw and not has_public_kw:
            sector = "private"
        elif has_public_kw:
            sector = "public"
        elif "hospital" in ptype or "school" in ptype or "university" in ptype:
            sector = "private" if "institute" in haystack and "indian institute" not in haystack else "public"
        else:
            sector = "public"
    else:
        sector = "private" if (has_private_kw and not has_public_kw) else "public"

    # Map canonical venue_type
    if sector == "public":
        if "subway" in ptype or "subway" in haystack or "underpass" in haystack:
            vtype = "public_subway"
        elif "hospital" in ptype or "hospital" in haystack:
            vtype = "public_hospital"
        elif "university" in ptype or "university" in haystack or "campus" in haystack:
            vtype = "public_university"
        elif "school" in ptype or "school" in haystack:
            vtype = "public_school"
        elif ptype in {"route", "street_address", "intersection"} or any(
            k in haystack for k in ("road", "street", "salai", "junction")
        ):
            vtype = "public_road"
        elif "park" in ptype or "park" in haystack:
            vtype = "public_park"
        else:
            vtype = "public_building"
    else:
        if ptype in {"hostel", "lodging", "guest_house"}:
            vtype = "private_hostel_pg"
        elif ptype == "shopping_mall":
            vtype = "shopping_mall"
        elif ptype in {"supermarket", "grocery_store"}:
            vtype = "supermarket"
        elif ptype in {"banquet_hall", "event_venue", "wedding_venue"}:
            vtype = "party_hall"
        elif ptype in {"clothing_store", "shoe_store"}:
            vtype = "retail_dress_shop"
        elif ptype in {"cafe", "bakery"}:
            vtype = "cafe"
        elif ptype in {"restaurant", "meal_takeaway", "meal_delivery", "food_store"}:
            vtype = "restaurant"
        elif ptype == "university":
            vtype = "private_campus"
        elif any(k in haystack for k in ("pg", "hostel", "lodging")):
            vtype = "private_hostel_pg"
        elif "campus" in haystack or "srm" in haystack or "tech park" in haystack or "university" in haystack:
            vtype = "private_campus"
        elif "mall" in haystack:
            vtype = "shopping_mall"
        elif "supermarket" in haystack or "grocery" in haystack:
            vtype = "supermarket"
        elif any(k in haystack for k in ("party hall", "marriage hall", "mandapam", "banquet")):
            vtype = "party_hall"
        elif any(k in haystack for k in ("dress", "silk", "textile", "clothing")):
            vtype = "retail_dress_shop"
        elif "bakery" in haystack or "cafe" in haystack:
            vtype = "cafe"
        elif "restaurant" in haystack:
            vtype = "restaurant"
        else:
            vtype = "private_venue"

    return sector, vtype


def _rank_emails(emails: List[str], website_host: str = "") -> List[str]:
    cleaned: List[str] = []
    seen = set()
    for raw in emails:
        email = raw.strip().lower().rstrip(".,;:")
        if not email or "@" not in email:
            continue
        if email.endswith(IGNORED_EMAIL_EXTENSIONS):
            continue
        if email not in seen:
            seen.add(email)
            cleaned.append(email)

    def score(addr: str) -> Tuple[int, int, str]:
        local, _, domain = addr.partition("@")
        same_domain = 0 if (website_host and website_host in domain) else 1
        prefix_rank = len(PREFERRED_EMAIL_PREFIXES)
        for idx, pref in enumerate(PREFERRED_EMAIL_PREFIXES):
            if local.startswith(pref):
                prefix_rank = idx
                break
        if local.startswith("noreply") or local.startswith("no-reply"):
            prefix_rank += 50
        return (same_domain, prefix_rank, addr)

    return sorted(cleaned, key=score)


def _extract_emails_from_html(html: str) -> List[str]:
    soup = BeautifulSoup(html, "html.parser")
    found: List[str] = []
    for anchor in soup.select('a[href^="mailto:"]'):
        href = anchor.get("href", "")
        addr = href.split("mailto:", 1)[-1].split("?", 1)[0].strip()
        if addr:
            found.append(addr)
    text = soup.get_text(" ", strip=True)
    found.extend(EMAIL_REGEX.findall(text))
    found.extend(EMAIL_REGEX.findall(html))
    return found


async def extract_emails_from_website(
    website_uri: Optional[str],
    http_client: Optional[httpx.AsyncClient] = None,
) -> List[str]:
    """Fetch website homepage and /contact or /about pages to extract official emails."""
    if not website_uri:
        return []
    parsed = urlparse(website_uri)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return []

    host = parsed.netloc.lower().removeprefix("www.")
    base = f"{parsed.scheme}://{parsed.netloc}"
    candidate_urls = [
        website_uri,
        urljoin(base, "/contact"),
        urljoin(base, "/contact-us"),
        urljoin(base, "/about"),
    ]

    collected: List[str] = []
    owns_client = http_client is None
    client = http_client or httpx.AsyncClient(timeout=4.0, follow_redirects=True)
    try:
        for url in candidate_urls:
            try:
                resp = await client.get(
                    url,
                    headers={"User-Agent": "EcoResolve-ContactResolver/1.0"},
                )
                if resp.status_code == 200 and resp.text:
                    collected.extend(_extract_emails_from_html(resp.text))
                    ranked = _rank_emails(collected, host)
                    if ranked:
                        return ranked
            except Exception:
                continue
    finally:
        if owns_client:
            await client.aclose()

    return _rank_emails(collected, host)


def _match_ward_directory(
    directory: Dict[str, Any],
    address: str = "",
    lat: Optional[float] = None,
    lng: Optional[float] = None,
) -> Optional[Dict[str, Any]]:
    wards = directory.get("municipal_wards", [])
    pin_match = re.search(r"\b(\d{6})\b", address or "")
    if pin_match:
        pin = pin_match.group(1)
        for ward in wards:
            if pin in ward.get("pin_codes", []):
                return ward

    if lat is not None and lng is not None:
        best_ward = None
        best_dist = float("inf")
        for ward in wards:
            if ward.get("ward_id") == "WARD-DEFAULT":
                continue
            dist = _haversine_km(lat, lng, ward["lat"], ward["lng"])
            if dist < best_dist:
                best_dist = dist
                best_ward = ward
        if best_ward and best_dist <= 25.0:
            return best_ward
        return None

    for ward in wards:
        if ward.get("ward_id") == "WARD-DEFAULT":
            return ward
    return wards[0] if wards else None


def _default_authority(venue_name: str, sector: ServiceSector, ward: Optional[Dict[str, Any]] = None) -> str:
    if sector == "private":
        return f"{venue_name} Management"
    if ward:
        return f"{ward['corporation']} ({ward['ward_name']})"
    return f"{venue_name} Civic Maintenance Dept"


def _build_response_from_fields(
    place_id: str,
    venue_name: str,
    formatted_address: str,
    primary_type: str,
    service_sector: ServiceSector,
    venue_type: str,
    lat: float,
    lng: float,
    official_phone: Optional[str],
    official_email: Optional[str],
    website_uri: Optional[str],
    contact_source: str,
    assigned_authority: str,
    ward_name: Optional[str] = None,
    secondary_emails: Optional[List[str]] = None,
    additional_phones: Optional[List[PhoneEntry]] = None,
    from_cache: bool = False,
    maps_api_active: bool = False,
    maps_error: Optional[str] = None,
    candidates: Optional[List[PlaceCandidate]] = None,
) -> PlaceResolveResponse:
    esc = resolve_escalation_channel(service_sector, venue_type, "")
    return PlaceResolveResponse(
        place_id=place_id,
        venue_name=venue_name,
        formatted_address=formatted_address,
        primary_type=primary_type,
        service_sector=service_sector,
        venue_type=venue_type,
        lat=lat,
        lng=lng,
        venue_contact=VenueContact(
            official_phone=official_phone,
            additional_phones=additional_phones or [],
            official_email=official_email,
            website_uri=website_uri,
            contact_source=contact_source,
            secondary_emails=secondary_emails or [],
            ward_name=ward_name,
        ),
        assigned_authority=assigned_authority,
        escalation_portal=esc["escalation_portal"],
        escalation_url=esc["escalation_url"],
        escalation_helpline=esc["helpline"],
        from_cache=from_cache,
        maps_api_active=maps_api_active,
        maps_error=maps_error,
        candidates=candidates or [],
    )


async def _get_cached(
    place_id: Optional[str],
    query: Optional[str],
    db_path: Optional[Path],
) -> Optional[PlaceResolveResponse]:
    conn = await get_connection(db_path)
    try:
        row = None
        if place_id:
            cur = await conn.execute(
                "SELECT * FROM venue_cache WHERE place_id = ?", (place_id,)
            )
            row = await cur.fetchone()
        elif query:
            cur = await conn.execute(
                "SELECT * FROM venue_cache WHERE query_key = ?", (query.strip().lower(),)
            )
            row = await cur.fetchone()
        if not row:
            return None
        return _build_response_from_fields(
            place_id=row["place_id"],
            venue_name=row["venue_name"],
            formatted_address=row["formatted_address"],
            primary_type=row["primary_type"],
            service_sector=row["service_sector"],
            venue_type=row["venue_type"],
            lat=row["lat"],
            lng=row["lng"],
            official_phone=row["official_phone"],
            official_email=row["official_email"],
            website_uri=row["website_uri"],
            contact_source=row["contact_source"],
            assigned_authority=row["assigned_authority"],
            ward_name=row["ward_name"],
            secondary_emails=json.loads(row["secondary_emails_json"] or "[]"),
            from_cache=True,
        )
    finally:
        await conn.close()


async def _cache_result(
    result: PlaceResolveResponse,
    query: Optional[str],
    db_path: Optional[Path],
) -> None:
    conn = await get_connection(db_path)
    try:
        await conn.execute(
            """
            INSERT INTO venue_cache (
                place_id, query_key, venue_name, formatted_address, primary_type,
                service_sector, venue_type, lat, lng, official_phone, official_email,
                website_uri, contact_source, assigned_authority, ward_name,
                secondary_emails_json, cached_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(place_id) DO UPDATE SET
                query_key=excluded.query_key,
                official_phone=excluded.official_phone,
                official_email=excluded.official_email,
                website_uri=excluded.website_uri,
                contact_source=excluded.contact_source,
                cached_at=excluded.cached_at
            """,
            (
                result.place_id,
                query.strip().lower() if query else None,
                result.venue_name,
                result.formatted_address,
                result.primary_type,
                result.service_sector,
                result.venue_type,
                result.lat,
                result.lng,
                result.venue_contact.official_phone,
                result.venue_contact.official_email,
                result.venue_contact.website_uri,
                result.venue_contact.contact_source,
                result.assigned_authority,
                result.venue_contact.ward_name,
                json.dumps(result.venue_contact.secondary_emails),
                now_ist_iso(),
            ),
        )
        await conn.commit()
    finally:
        await conn.close()


def _resolve_from_directory(
    directory: Dict[str, Any],
    query: Optional[str],
    lat: Optional[float],
    lng: Optional[float],
    place_id: Optional[str],
) -> PlaceResolveResponse:
    venues = directory.get("venues", [])
    q_norm = (query or "").strip().lower()
    q_tokens = set(re.findall(r"[a-z0-9]+", q_norm))

    matched_venue: Optional[Dict[str, Any]] = None
    best_score = 0.0

    if place_id:
        for venue in venues:
            if venue["place_id"] == place_id:
                matched_venue = venue
                best_score = 1.0
                break

    if not matched_venue and q_norm:
        for venue in venues:
            name_low = venue["display_name"].lower()
            aliases = [a.lower() for a in venue.get("aliases", [])]
            if q_norm in name_low or any(q_norm in al or al in q_norm for al in aliases):
                score = 0.9 if q_norm in name_low else 0.75
            else:
                v_tokens = set(re.findall(r"[a-z0-9]+", f"{name_low} {' '.join(aliases)} {venue['formatted_address'].lower()}"))
                overlap = len(q_tokens & v_tokens)
                score = overlap / max(1, len(q_tokens))
            if score > best_score:
                best_score = score
                matched_venue = venue

    if not matched_venue and not q_norm and lat is not None and lng is not None:
        nearest = None
        nearest_km = float("inf")
        for venue in venues:
            dist = _haversine_km(lat, lng, venue["lat"], venue["lng"])
            if dist < nearest_km:
                nearest_km = dist
                nearest = venue
        if nearest and nearest_km <= 0.25:
            matched_venue = nearest
            best_score = 0.8

    if matched_venue and best_score >= 0.4:
        return _build_response_from_fields(
            place_id=matched_venue["place_id"],
            venue_name=matched_venue["display_name"],
            formatted_address=matched_venue["formatted_address"],
            primary_type=matched_venue["primary_type"],
            service_sector=matched_venue["service_sector"],
            venue_type=matched_venue["venue_type"],
            lat=matched_venue["lat"],
            lng=matched_venue["lng"],
            official_phone=matched_venue["official_phone"],
            official_email=matched_venue["official_email"],
            website_uri=matched_venue.get("website_uri"),
            contact_source="official_directory",
            assigned_authority=matched_venue["assigned_authority"],
            ward_name=matched_venue.get("ward_name"),
        )

    display_name = (query or "").strip() or f"Location ({lat:.4f}, {lng:.4f})"
    sector, venue_type = classify_sector_and_venue_type("", display_name, display_name)
    ward = _match_ward_directory(directory, display_name, lat, lng)
    resolved_lat = lat if lat is not None else (ward["lat"] if ward else 13.0067)
    resolved_lng = lng if lng is not None else (ward["lng"] if ward else 80.2206)
    slug = re.sub(r"[^a-z0-9]+", "", display_name.lower())[:20] or "venue"

    if sector == "public":
        return _build_response_from_fields(
            place_id=place_id or f"LOC_{slug}",
            venue_name=display_name,
            formatted_address=(
                f"{display_name}, {ward['corporation']}, Chennai"
                if ward and lat is None
                else display_name
            ),
            primary_type="civic_structure",
            service_sector="public",
            venue_type=venue_type,
            lat=resolved_lat,
            lng=resolved_lng,
            official_phone=ward["official_phone"] if ward else "112 / Municipal Helpline",
            official_email=ward["official_email"] if ward else None,
            website_uri=ward["website_uri"] if ward else None,
            contact_source="official_directory_ward_fallback" if ward else "not_found_manual_entry_required",
            assigned_authority=_default_authority(display_name, "public", ward),
            ward_name=ward["ward_name"] if ward else None,
        )

    return _build_response_from_fields(
        place_id=place_id or f"LOC_{slug}",
        venue_name=display_name,
        formatted_address=display_name,
        primary_type=venue_type,
        service_sector="private",
        venue_type=venue_type,
        lat=resolved_lat,
        lng=resolved_lng,
        official_phone=None,
        official_email=None,
        website_uri=None,
        contact_source="not_found_manual_entry_required",
        assigned_authority=_default_authority(display_name, "private"),
    )


async def _reverse_geocode_google(
    lat: float,
    lng: float,
    api_key: str,
    client: httpx.AsyncClient,
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """Call Google Maps Geocoding API to turn GPS coordinates into a real street address."""
    try:
        resp = await client.get(
            "https://maps.googleapis.com/maps/api/geocode/json",
            params={"latlng": f"{lat},{lng}", "key": api_key},
        )
        if resp.status_code != 200:
            return None, f"Google Geocoding HTTP {resp.status_code}"
        data = resp.json()
        status = data.get("status")
        if status != "OK" or not data.get("results"):
            err_msg = data.get("error_message") or status or "No geocoding results"
            return None, f"Google Geocoding: {err_msg}"

        top = data["results"][0]
        formatted = top.get("formatted_address") or f"Location ({lat:.4f}, {lng:.4f})"
        components = top.get("address_components") or []
        short_parts: List[str] = []
        for comp in components:
            types = set(comp.get("types") or [])
            if types & {"premise", "point_of_interest", "establishment", "route", "sublocality_level_1"}:
                short_parts.append(comp.get("long_name", ""))
                if len(short_parts) >= 2:
                    break
        venue_name = ", ".join(p for p in short_parts if p) or formatted.split(",")[0].strip()
        types_list = top.get("types") or ["street_address"]
        return {
            "place_id": top.get("place_id") or f"GEO_{lat:.4f}_{lng:.4f}",
            "venue_name": venue_name,
            "formatted_address": formatted,
            "primary_type": types_list[0],
        }, None
    except Exception as exc:
        return None, f"Google Geocoding request failed: {exc}"


async def _reverse_geocode_nominatim(
    lat: float,
    lng: float,
    client: httpx.AsyncClient,
) -> Optional[Dict[str, str]]:
    """Zero-key OpenStreetMap Nominatim reverse geocoding when GOOGLE_MAPS_API_KEY is unset."""
    try:
        resp = await client.get(
            "https://nominatim.openstreetmap.org/reverse",
            params={"format": "jsonv2", "lat": f"{lat}", "lon": f"{lng}", "zoom": "17"},
            headers={"User-Agent": "EcoResolve-CivicPlatform/1.0"},
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        addr = data.get("address") or {}
        display = data.get("display_name")
        if not display:
            return None
        name_parts = [
            data.get("name"),
            addr.get("road"),
            addr.get("neighbourhood") or addr.get("suburb"),
            addr.get("city") or addr.get("town") or addr.get("state_district"),
        ]
        short = ", ".join(dict.fromkeys([p for p in name_parts if p]))[:90] or display.split(",")[0].strip()
        return {
            "venue_name": short,
            "formatted_address": display,
            "primary_type": str(data.get("type") or "route"),
        }
    except Exception:
        return None


async def geolocate_current_device(
    settings: Optional[Settings] = None,
    http_client: Optional[httpx.AsyncClient] = None,
) -> Dict[str, Any]:
    """Fallback geolocation via Google Maps Geolocation API or IP lookup when browser GPS fails."""
    cfg = settings or get_settings()
    owns_client = http_client is None
    client = http_client or httpx.AsyncClient(timeout=6.0, follow_redirects=True)
    try:
        if cfg.google_maps_api_key:
            try:
                resp = await client.post(
                    f"https://www.googleapis.com/geolocation/v1/geolocate?key={cfg.google_maps_api_key}",
                    json={"considerIp": True},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    loc = data.get("location") or {}
                    if "lat" in loc and "lng" in loc:
                        return {
                            "lat": float(loc["lat"]),
                            "lng": float(loc["lng"]),
                            "accuracy_meters": float(data.get("accuracy") or 2000.0),
                            "source": "google_geolocation_api",
                            "city": None,
                        }
                else:
                    logger.warning("Google Geolocation API HTTP %s: %s", resp.status_code, resp.text[:200])
            except Exception as exc:
                logger.warning("Google Geolocation API error: %s", exc)

        try:
            ip_resp = await client.get(
                "https://ipapi.co/json/",
                headers={"User-Agent": "EcoResolve/1.0"},
            )
            if ip_resp.status_code == 200:
                ip_data = ip_resp.json()
                if ip_data.get("latitude") is not None and ip_data.get("longitude") is not None:
                    return {
                        "lat": float(ip_data["latitude"]),
                        "lng": float(ip_data["longitude"]),
                        "accuracy_meters": 5000.0,
                        "source": "ip_geolocation",
                        "city": ip_data.get("city"),
                    }
        except Exception as exc:
            logger.warning("IP geolocation fallback failed: %s", exc)

        raise RuntimeError(
            "Unable to determine location automatically. Allow browser location permission or configure GOOGLE_MAPS_API_KEY in .env."
        )
    finally:
        if owns_client:
            await client.aclose()


async def resolve_place(
    query: Optional[str] = None,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    place_id: Optional[str] = None,
    db_path: Optional[Path] = None,
    settings: Optional[Settings] = None,
    http_client: Optional[httpx.AsyncClient] = None,
    bypass_cache: bool = False,
) -> PlaceResolveResponse:
    """Resolve venue details, sector, phone, and official email via Google Maps APIs or directory."""
    cfg = settings or get_settings()
    maps_active = bool(cfg.google_maps_api_key and not cfg.demo_mode)
    maps_error: Optional[str] = None

    if query:
        pg_match = await find_pg_match(query=query, db_path=db_path)
        if pg_match:
            return _build_response_from_fields(
                place_id=pg_match.id,
                venue_name=pg_match.pg_name,
                formatted_address=pg_match.address,
                primary_type="hostel",
                service_sector="private",
                venue_type="private_hostel_pg",
                lat=lat if lat is not None else (12.9012 if "sholinganallur" in pg_match.address.lower() else 13.0067),
                lng=lng if lng is not None else (80.2279 if "sholinganallur" in pg_match.address.lower() else 80.2206),
                official_phone=pg_match.primary_phone,
                additional_phones=pg_match.additional_phones,
                official_email=pg_match.owner_email,
                website_uri=pg_match.website_or_blog_url or pg_match.google_maps_url,
                contact_source="pg_directory",
                assigned_authority=f"{pg_match.pg_name} Management",
                from_cache=False,
                maps_api_active=maps_active,
            )

    if not bypass_cache and (query or place_id):
        cached = await _get_cached(place_id, query, db_path)
        if cached:
            cached.maps_api_active = maps_active
            return cached

    directory = _load_directory(cfg.official_directory_path)

    if maps_active:
        owns_client = http_client is None
        client = http_client or httpx.AsyncClient(timeout=8.0, follow_redirects=True)
        try:
            places: List[Dict[str, Any]] = []
            if place_id and not query and not place_id.startswith(("LOC_", "GEO_", "PG-", "ChIJ_")):
                detail_headers = {
                    "Content-Type": "application/json",
                    "X-Goog-Api-Key": cfg.google_maps_api_key,
                    "X-Goog-FieldMask": PLACE_DETAILS_FIELD_MASK,
                }
                d_resp = await client.get(
                    f"https://places.googleapis.com/v1/places/{place_id}",
                    headers=detail_headers,
                )
                if d_resp.status_code == 200:
                    places = [d_resp.json()]
                else:
                    maps_error = f"Google Place Details returned HTTP {d_resp.status_code}"
            elif query or (lat is not None and lng is not None):
                headers = {
                    "Content-Type": "application/json",
                    "X-Goog-Api-Key": cfg.google_maps_api_key,
                    "X-Goog-FieldMask": PLACES_FIELD_MASK,
                }
                if query:
                    payload: Dict[str, Any] = {"textQuery": query, "maxResultCount": 8}
                    if lat is not None and lng is not None:
                        payload["locationBias"] = {
                            "circle": {
                                "center": {"latitude": lat, "longitude": lng},
                                "radius": 5000.0,
                            }
                        }
                    endpoint = "https://places.googleapis.com/v1/places:searchText"
                else:
                    payload = {
                        "locationRestriction": {
                            "circle": {
                                "center": {"latitude": lat, "longitude": lng},
                                "radius": 500.0,
                            }
                        },
                        "rankPreference": "DISTANCE",
                        "maxResultCount": 8,
                    }
                    endpoint = "https://places.googleapis.com/v1/places:searchNearby"

                resp = await client.post(endpoint, headers=headers, json=payload)
                if resp.status_code == 200:
                    places = resp.json().get("places", [])
                else:
                    try:
                        err_json = resp.json()
                        err_detail = err_json.get("error", {}).get("message") or resp.text[:160]
                    except Exception:
                        err_detail = resp.text[:160]
                    maps_error = f"Google Places API error ({resp.status_code}): {err_detail}"
                    logger.warning("%s", maps_error)

            if places:
                primary = places[0]
                p_id = primary.get("id") or place_id or "ChIJ_places_resolved"
                name = (primary.get("displayName") or {}).get("text") or (query or "Resolved Venue")
                addr = primary.get("formattedAddress") or "Address unavailable"
                ptype = primary.get("primaryType") or "point_of_interest"
                phone = primary.get("nationalPhoneNumber")
                website = primary.get("websiteUri")
                loc = primary.get("location") or {}
                r_lat = float(loc.get("latitude", lat if lat is not None else 13.0067))
                r_lng = float(loc.get("longitude", lng if lng is not None else 80.2206))

                sector, vtype = classify_sector_and_venue_type(ptype, name, addr)
                emails = await extract_emails_from_website(website, http_client=client)
                ward = _match_ward_directory(directory, addr, r_lat, r_lng) if sector == "public" else None

                if emails:
                    primary_email = emails[0]
                    secondary = emails[1:4]
                    source = "google_places_and_website_parser"
                elif sector == "public" and ward:
                    primary_email = ward["official_email"]
                    phone = phone or ward["official_phone"]
                    secondary = [ward["water_board_email"], ward["electricity_email"]]
                    source = "google_places_and_ward_directory"
                elif website:
                    host = urlparse(website).netloc.lower().removeprefix("www.")
                    primary_email = f"support@{host}" if host else None
                    secondary = []
                    source = "google_places_domain_fallback"
                else:
                    primary_email = None
                    secondary = []
                    source = "google_places_phone_only"

                candidates: List[PlaceCandidate] = []
                for c in places[:8]:
                    c_name = (c.get("displayName") or {}).get("text") or ""
                    c_addr = c.get("formattedAddress") or ""
                    c_ptype = c.get("primaryType") or "point_of_interest"
                    c_sec, c_vtype = classify_sector_and_venue_type(c_ptype, c_name, c_addr)
                    c_loc = c.get("location") or {}
                    candidates.append(
                        PlaceCandidate(
                            place_id=c.get("id", ""),
                            venue_name=c_name,
                            formatted_address=c_addr,
                            primary_type=c_ptype,
                            service_sector=c_sec,
                            venue_type=c_vtype,
                            lat=float(c_loc.get("latitude", r_lat)),
                            lng=float(c_loc.get("longitude", r_lng)),
                            official_phone=c.get("nationalPhoneNumber"),
                            website_uri=c.get("websiteUri"),
                        )
                    )

                resolved = _build_response_from_fields(
                    place_id=p_id,
                    venue_name=name,
                    formatted_address=addr,
                    primary_type=ptype,
                    service_sector=sector,
                    venue_type=vtype,
                    lat=r_lat,
                    lng=r_lng,
                    official_phone=phone,
                    official_email=primary_email,
                    website_uri=website,
                    contact_source=source,
                    assigned_authority=_default_authority(name, sector, ward),
                    ward_name=ward["ward_name"] if ward else None,
                    secondary_emails=secondary,
                    from_cache=False,
                    maps_api_active=True,
                    maps_error=maps_error,
                    candidates=candidates,
                )
                if query:
                    await _cache_result(resolved, query, db_path)
                return resolved

            # Reverse-geocode GPS coordinates if searchNearby returned zero places
            if lat is not None and lng is not None and not query:
                geo, geo_err = await _reverse_geocode_google(lat, lng, cfg.google_maps_api_key, client)
                if geo_err and not maps_error:
                    maps_error = geo_err
                if geo:
                    addr = geo["formatted_address"]
                    ward = _match_ward_directory(directory, addr, lat, lng)
                    return _build_response_from_fields(
                        place_id=geo["place_id"],
                        venue_name=geo["venue_name"],
                        formatted_address=addr,
                        primary_type=geo["primary_type"],
                        service_sector="public",
                        venue_type="public_road",
                        lat=lat,
                        lng=lng,
                        official_phone=ward["official_phone"] if ward else "112 / Municipal Helpline",
                        official_email=ward["official_email"] if ward else None,
                        website_uri=ward["website_uri"] if ward else None,
                        contact_source="google_geocoding_api",
                        assigned_authority=_default_authority(geo["venue_name"], "public", ward),
                        ward_name=ward["ward_name"] if ward else None,
                        maps_api_active=True,
                        maps_error=maps_error,
                    )
        except Exception as exc:
            maps_error = f"Google Maps lookup failed: {exc}"
            logger.warning("%s", maps_error)
        finally:
            if owns_client:
                await client.aclose()

    fallback = _resolve_from_directory(directory, query, lat, lng, place_id)
    if (
        not maps_active
        and not query
        and lat is not None
        and lng is not None
        and fallback.venue_contact.contact_source != "official_directory"
    ):
        owns_client = http_client is None
        client = http_client or httpx.AsyncClient(timeout=4.0, follow_redirects=True)
        try:
            osm = await _reverse_geocode_nominatim(lat, lng, client)
            if osm:
                addr = osm["formatted_address"]
                ward = _match_ward_directory(directory, addr, lat, lng)
                fallback = _build_response_from_fields(
                    place_id=f"GPS_{lat:.4f}_{lng:.4f}",
                    venue_name=osm["venue_name"],
                    formatted_address=addr,
                    primary_type=osm["primary_type"],
                    service_sector="public",
                    venue_type="public_road",
                    lat=lat,
                    lng=lng,
                    official_phone=ward["official_phone"] if ward else "112 / Municipal Helpline",
                    official_email=ward["official_email"] if ward else None,
                    website_uri=ward["website_uri"] if ward else None,
                    contact_source="gps_openstreetmap_geocode",
                    assigned_authority=_default_authority(osm["venue_name"], "public", ward),
                    ward_name=ward["ward_name"] if ward else None,
                    maps_api_active=False,
                    maps_error=maps_error,
                )
        finally:
            if owns_client:
                await client.aclose()

    fallback.maps_api_active = maps_active
    fallback.maps_error = maps_error
    if query:
        await _cache_result(fallback, query, db_path)
    return fallback
