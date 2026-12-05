"""PG & Hostel multi-channel contact directory and live website/blogsite contact extractor."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import parse_qs, unquote_plus, urljoin, urlparse
import uuid

import httpx
from bs4 import BeautifulSoup

from db.database import get_connection, now_ist_iso
from schemas import (
    ExtractContactResponse,
    PgDirectoryCreateRequest,
    PgDirectoryEntry,
    PgListResponse,
    PhoneEntry,
)

EMAIL_REGEX = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
IGNORED_EMAIL_DOMAINS = ("blogger.com", "wixpress.com", "sentry.io", "w3.org", "schema.org")
IGNORED_EMAIL_EXTS = (".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".css", ".js")
PHONE_REGEX = re.compile(
    r"(?:\+?91[\s.-]*)?(?:0[\s.-]*)?[6-9]\d{4}[\s.-]?\d{5}"
    r"|(?:\+?91[\s.-]*|0)\d{2,4}[\s.-]+\d{3,4}[\s.-]?\d{4}"
)
GENERIC_PG_TOKENS = {
    "pg",
    "hostel",
    "mens",
    "men",
    "ladies",
    "women",
    "womens",
    "boys",
    "girls",
    "stay",
    "homes",
    "residency",
    "chennai",
    "road",
    "salai",
    "nagar",
}
WHATSAPP_REGEX = re.compile(r"https?://(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)[^\s\"'<>]+", re.I)


def _normalize_phone_display(raw: str) -> str:
    digits = re.sub(r"\D", "", raw)
    if digits.startswith("91") and len(digits) == 12:
        core = digits[2:]
        return f"+91 {core[:5]} {core[5:]}"
    if digits.startswith("0") and len(digits) == 11 and digits[1] in "6789":
        core = digits[1:]
        return f"+91 {core[:5]} {core[5:]}"
    if len(digits) == 10 and digits[0] in "6789":
        return f"+91 {digits[:5]} {digits[5:]}"
    if digits.startswith("0") and len(digits) >= 10:
        return f"+91 {digits[1:3]} {digits[3:7]} {digits[7:]}"
    if digits.startswith("91") and len(digits) >= 11:
        return f"+91 {digits[2:4]} {digits[4:8]} {digits[8:]}"
    return raw.strip()


def _digits_key(raw: str) -> str:
    digits = re.sub(r"\D", "", raw)
    return digits[-10:] if len(digits) >= 10 else digits


def _infer_phone_label(context_text: str, idx: int) -> str:
    low = context_text.lower()
    if "owner" in low or "proprietor" in low:
        return "Owner"
    if "warden" in low:
        return "Hostel Warden"
    if "manager" in low:
        return "Manager"
    if "reception" in low or "desk" in low or "office" in low:
        return "Reception Desk"
    if "whatsapp" in low:
        return "WhatsApp"
    return "Primary Contact" if idx == 0 else f"Alternate #{idx + 1}"


def _row_to_pg_entry(row: Any) -> PgDirectoryEntry:
    raw_phones = row["additional_phones"] or "[]"
    try:
        parsed_phones = json.loads(raw_phones) if isinstance(raw_phones, str) else list(raw_phones)
    except Exception:
        parsed_phones = []
    phones = [
        PhoneEntry(**p) if isinstance(p, dict) else PhoneEntry(label="Other", number=str(p))
        for p in parsed_phones
    ]
    return PgDirectoryEntry(
        id=row["id"],
        pg_name=row["pg_name"],
        address=row["address"],
        area=row["area"] or "",
        owner_name=row["owner_name"] or "",
        primary_phone=row["primary_phone"],
        additional_phones=phones,
        owner_email=row["owner_email"],
        website_or_blog_url=row["website_or_blog_url"],
        google_maps_url=row["google_maps_url"],
        verified_by_owner=bool(row["verified_by_owner"]),
        created_by=row["created_by"],
        created_at=row["created_at"],
    )


def _seed_pg_rows(created_at: str) -> List[Dict[str, Any]]:
    return [
        {
            "id": "PG-CH-001",
            "pg_name": "Aadhya Elite PG",
            "address": "18 Rajiv Gandhi Salai (OMR), Sholinganallur, Chennai, Tamil Nadu 600119",
            "area": "Sholinganallur",
            "owner_name": "Ramesh Babu",
            "primary_phone": "+91 74060 63344",
            "additional_phones": json.dumps(
                [
                    {"label": "Hostel Warden", "number": "+91 98401 22110"},
                    {"label": "Reception Desk", "number": "+91 44 2450 1122"},
                ]
            ),
            "owner_email": "warden@aadhyaelitepg-demo.in",
            "website_or_blog_url": "https://aadhyaelitepg.blogspot.com",
            "google_maps_url": "https://maps.google.com/?q=Aadhya+Elite+PG+Sholinganallur+Chennai",
            "verified_by_owner": 0,
            "created_by": "seed@ecoresolve.in",
            "created_at": created_at,
        },
        {
            "id": "PG-CH-002",
            "pg_name": "Sunrise Men's PG & Hostel",
            "address": "14 Anna Salai, Guindy, Chennai, Tamil Nadu 600032",
            "area": "Guindy",
            "owner_name": "Karthik Sundaram",
            "primary_phone": "+91 44 2234 5678",
            "additional_phones": json.dumps(
                [
                    {"label": "Owner Mobile", "number": "+91 98400 34567"},
                    {"label": "Night Supervisor", "number": "+91 98400 99812"},
                ]
            ),
            "owner_email": "support@sunrisepg-demo.in",
            "website_or_blog_url": "https://sunrisepg-demo.in",
            "google_maps_url": "https://maps.google.com/?q=Sunrise+Mens+PG+Guindy+Chennai",
            "verified_by_owner": 1,
            "created_by": "seed@ecoresolve.in",
            "created_at": created_at,
        },
        {
            "id": "PG-CH-003",
            "pg_name": "Emerald Ladies Hostel & PG",
            "address": "42 100 Feet Bypass Road, Velachery, Chennai, Tamil Nadu 600042",
            "area": "Velachery",
            "owner_name": "Anitha Krishnan",
            "primary_phone": "+91 98412 55090",
            "additional_phones": json.dumps(
                [{"label": "Assistant Warden", "number": "+91 98412 55091"}]
            ),
            "owner_email": "care@emeraldpg-demo.in",
            "website_or_blog_url": "https://emeraldladiespg.blogspot.com",
            "google_maps_url": "https://maps.google.com/?q=Emerald+Ladies+Hostel+Velachery+Chennai",
            "verified_by_owner": 0,
            "created_by": "seed@ecoresolve.in",
            "created_at": created_at,
        },
    ]


async def ensure_pg_seed(conn: Any) -> None:
    cur = await conn.execute("SELECT COUNT(*) AS cnt FROM pg_directory")
    row = await cur.fetchone()
    if row and int(row["cnt"]) > 0:
        return

    now_iso = now_ist_iso()
    for pg in _seed_pg_rows(now_iso):
        await conn.execute(
            """
            INSERT INTO pg_directory (
                id, pg_name, address, area, owner_name, primary_phone,
                additional_phones, owner_email, website_or_blog_url, google_maps_url,
                verified_by_owner, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                pg["id"],
                pg["pg_name"],
                pg["address"],
                pg["area"],
                pg["owner_name"],
                pg["primary_phone"],
                pg["additional_phones"],
                pg["owner_email"],
                pg["website_or_blog_url"],
                pg["google_maps_url"],
                pg["verified_by_owner"],
                pg["created_by"],
                pg["created_at"],
            ),
        )


async def list_pgs(
    q: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> PgListResponse:
    conn = await get_connection(db_path)
    try:
        if q and q.strip():
            like = f"%{q.strip()}%"
            cur = await conn.execute(
                """
                SELECT * FROM pg_directory
                WHERE LOWER(pg_name) LIKE LOWER(?)
                   OR LOWER(address) LIKE LOWER(?)
                   OR LOWER(COALESCE(area, '')) LIKE LOWER(?)
                   OR LOWER(COALESCE(owner_name, '')) LIKE LOWER(?)
                ORDER BY verified_by_owner DESC, created_at DESC
                """,
                (like, like, like, like),
            )
        else:
            cur = await conn.execute(
                "SELECT * FROM pg_directory ORDER BY verified_by_owner DESC, created_at DESC"
            )
        rows = await cur.fetchall()
        items = [_row_to_pg_entry(r) for r in rows]
        return PgListResponse(pgs=items, total=len(items))
    finally:
        await conn.close()


async def find_pg_match(
    query: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> Optional[PgDirectoryEntry]:
    if not query or not query.strip():
        return None
    q_clean = query.strip().lower()
    res = await list_pgs(q=None, db_path=db_path)
    for pg in res.pgs:
        if q_clean in pg.pg_name.lower() or pg.pg_name.lower() in q_clean:
            return pg
    q_tokens = {
        w for w in re.findall(r"[a-z0-9]+", q_clean)
        if len(w) > 2 and w not in GENERIC_PG_TOKENS
    }
    if not q_tokens:
        return None
    best_pg: Optional[PgDirectoryEntry] = None
    best_score = 0
    for pg in res.pgs:
        hay_tokens = {
            w
            for w in re.findall(r"[a-z0-9]+", f"{pg.pg_name} {pg.area} {pg.address}".lower())
            if len(w) > 2 and w not in GENERIC_PG_TOKENS
        }
        overlap = len(q_tokens & hay_tokens)
        if overlap >= 1 and overlap > best_score and (
            overlap >= 2 or any(w in pg.pg_name.lower() for w in q_tokens)
        ):
            best_score = overlap
            best_pg = pg
    return best_pg


async def create_pg_entry(
    payload: PgDirectoryCreateRequest,
    created_by: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> PgDirectoryEntry:
    pg_id = f"PG-{uuid.uuid4().hex[:8].upper()}"
    now_iso = now_ist_iso()

    clean_primary = _normalize_phone_display(payload.primary_phone) if payload.primary_phone else None
    seen_keys = {_digits_key(clean_primary)} if clean_primary else set()
    extras: List[Dict[str, str]] = []
    for item in payload.additional_phones:
        norm = _normalize_phone_display(item.number)
        dk = _digits_key(norm)
        if norm and dk and dk not in seen_keys:
            seen_keys.add(dk)
            extras.append({"label": (item.label or "Other").strip(), "number": norm})

    conn = await get_connection(db_path)
    try:
        await conn.execute(
            """
            INSERT INTO pg_directory (
                id, pg_name, address, area, owner_name, primary_phone,
                additional_phones, owner_email, website_or_blog_url, google_maps_url,
                verified_by_owner, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                pg_id,
                payload.pg_name.strip(),
                payload.address.strip(),
                (payload.area or "").strip(),
                (payload.owner_name or "").strip(),
                clean_primary,
                json.dumps(extras),
                payload.owner_email.strip().lower() if payload.owner_email else None,
                payload.website_or_blog_url.strip() if payload.website_or_blog_url else None,
                payload.google_maps_url.strip() if payload.google_maps_url else None,
                1 if payload.verified_by_owner else 0,
                created_by or "citizen@ecoresolve.in",
                now_iso,
            ),
        )
        await conn.commit()
        cur = await conn.execute("SELECT * FROM pg_directory WHERE id = ?", (pg_id,))
        row = await cur.fetchone()
        assert row is not None
        return _row_to_pg_entry(row)
    finally:
        await conn.close()


def _extract_from_html_text(
    html: str,
    base_url: str,
) -> tuple[Optional[str], List[str], List[PhoneEntry], List[str], Optional[str]]:
    soup = BeautifulSoup(html, "html.parser")
    pg_name_hint: Optional[str] = None
    og_title = soup.find("meta", attrs={"property": "og:title"})
    if og_title and og_title.get("content"):
        pg_name_hint = str(og_title["content"]).strip()
    elif soup.title and soup.title.string:
        pg_name_hint = soup.title.string.strip().split("|")[0].split("-")[0].strip()

    emails: List[str] = []
    seen_emails = set()

    for tag in soup.select('a[href^="mailto:"]'):
        addr = tag.get("href", "")[7:].split("?")[0].strip().lower()
        if addr and "@" in addr and not addr.endswith(IGNORED_EMAIL_EXTS) and addr not in seen_emails:
            seen_emails.add(addr)
            emails.append(addr)

    visible_text = soup.get_text(" ", strip=True)
    for match in EMAIL_REGEX.findall(visible_text):
        lowered = match.lower()
        domain = lowered.split("@")[-1]
        if lowered.endswith(IGNORED_EMAIL_EXTS) or any(d in domain for d in IGNORED_EMAIL_DOMAINS):
            continue
        if lowered not in seen_emails:
            seen_emails.add(lowered)
            emails.append(lowered)

    phones: List[PhoneEntry] = []
    seen_phone_keys = set()

    for tag in soup.select('a[href^="tel:"]'):
        raw_num = tag.get("href", "")[4:].strip()
        dk = _digits_key(raw_num)
        if len(dk) >= 8 and dk not in seen_phone_keys:
            seen_phone_keys.add(dk)
            label = tag.get_text(" ", strip=True)
            phones.append(
                PhoneEntry(
                    label=label[:28] if label and not label.replace("+", "").replace(" ", "").isdigit() else _infer_phone_label(tag.parent.get_text(" ", strip=True) if tag.parent else "", len(phones)),
                    number=_normalize_phone_display(raw_num),
                )
            )

    for m in PHONE_REGEX.finditer(visible_text):
        raw_num = m.group(0)
        dk = _digits_key(raw_num)
        if len(dk) >= 10 and dk not in seen_phone_keys:
            seen_phone_keys.add(dk)
            ctx_start = max(0, m.start() - 40)
            raw_ctx = visible_text[ctx_start : m.start()]
            # Restrict label inference to text after the previous separator (e.g. `|` or `,`)
            for sep in ("|", "\n", ";", ","):
                if sep in raw_ctx:
                    raw_ctx = raw_ctx.rsplit(sep, 1)[-1]
            phones.append(
                PhoneEntry(
                    label=_infer_phone_label(raw_ctx, len(phones)),
                    number=_normalize_phone_display(raw_num),
                )
            )

    whatsapp_links: List[str] = []
    seen_wa = set()
    for tag in soup.select("a[href]"):
        href = str(tag.get("href", ""))
        if "wa.me/" in href.lower() or "whatsapp.com/" in href.lower():
            abs_href = urljoin(base_url, href)
            if abs_href not in seen_wa:
                seen_wa.add(abs_href)
                whatsapp_links.append(abs_href)
    for wa in WHATSAPP_REGEX.findall(html):
        if wa not in seen_wa:
            seen_wa.add(wa)
            whatsapp_links.append(wa)

    address_hint: Optional[str] = None
    addr_match = re.search(
        r"(?:Address|Location)\s*[:\-]\s*([^|\n]{10,120})", visible_text, re.I
    )
    if addr_match:
        address_hint = addr_match.group(1).strip()

    return pg_name_hint, emails, phones, whatsapp_links, address_hint


async def extract_contacts_from_url(
    raw_url: str,
    http_client: Optional[httpx.AsyncClient] = None,
) -> ExtractContactResponse:
    """Scan a pasted PG website, blogspot page, or Google Maps URL for emails, phone numbers, and WhatsApp links."""
    cleaned = raw_url.strip()
    if not cleaned.startswith(("http://", "https://")):
        cleaned = f"https://{cleaned}"

    parsed = urlparse(cleaned)
    query_name_hint: Optional[str] = None
    if "google." in parsed.netloc and "maps" in parsed.path:
        qs = parse_qs(parsed.query)
        q_vals = qs.get("q") or qs.get("query")
        if q_vals:
            query_name_hint = unquote_plus(q_vals[0])

    async def _run_fetch(client: httpx.AsyncClient) -> ExtractContactResponse:
        try:
            resp = await client.get(
                cleaned,
                headers={"User-Agent": "Mozilla/5.0 (compatible; EcoResolveBot/1.0)"},
                follow_redirects=True,
            )
            if resp.status_code >= 400:
                return ExtractContactResponse(
                    url=cleaned,
                    pg_name_hint=query_name_hint,
                    source_status=f"unreachable_http_{resp.status_code}",
                )
            pg_hint, emails, phones, wa_links, addr_hint = _extract_from_html_text(
                resp.text, str(resp.url)
            )
            if not emails:
                # Follow up to 1 contact/about page on same host if main page had no email
                soup = BeautifulSoup(resp.text, "html.parser")
                for link in soup.select("a[href]"):
                    href = str(link.get("href", ""))
                    if any(k in href.lower() for k in ("contact", "about", "reach")):
                        sub_url = urljoin(str(resp.url), href)
                        if urlparse(sub_url).netloc == urlparse(str(resp.url)).netloc:
                            try:
                                sub_resp = await client.get(sub_url, follow_redirects=True)
                                if sub_resp.status_code < 400:
                                    _, e2, p2, w2, a2 = _extract_from_html_text(
                                        sub_resp.text, sub_url
                                    )
                                    for e in e2:
                                        if e not in emails:
                                            emails.append(e)
                                    known_keys = {_digits_key(p.number) for p in phones}
                                    for p in p2:
                                        if _digits_key(p.number) not in known_keys:
                                            phones.append(p)
                                    for w in w2:
                                        if w not in wa_links:
                                            wa_links.append(w)
                                    addr_hint = addr_hint or a2
                            except Exception:
                                pass
                            break

            return ExtractContactResponse(
                url=str(resp.url),
                pg_name_hint=pg_hint or query_name_hint,
                emails=emails,
                phones=phones,
                whatsapp_links=wa_links,
                address_hint=addr_hint,
                source_status="extracted",
            )
        except Exception:
            return ExtractContactResponse(
                url=cleaned,
                pg_name_hint=query_name_hint,
                source_status="network_fallback",
            )

    if http_client is not None:
        return await _run_fetch(http_client)
    async with httpx.AsyncClient(timeout=10.0) as client:
        return await _run_fetch(client)
