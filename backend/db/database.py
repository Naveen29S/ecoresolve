"""Async PostgreSQL (Supabase/Render) + SQLite persistence layer for EcoResolve."""

from __future__ import annotations

import asyncio
import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import uuid

import aiosqlite

try:
    import asyncpg  # type: ignore
except ImportError:  # pragma: no cover - optional in pure SQLite setups
    asyncpg = None  # type: ignore

from config import IST, get_settings
from schemas import (
    ClaimVenueRequest,
    DispatchInfo,
    DispatchRecordResponse,
    DuplicateCluster,
    EcoImpact,
    NotificationItem,
    PhoneEntry,
    SlaInfo,
    TicketLocation,
    TicketResponse,
    TimelineEvent,
    VenueContact,
)


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS tickets (
    ticket_id TEXT PRIMARY KEY,
    service_sector TEXT NOT NULL,
    venue_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    assigned_authority TEXT NOT NULL,
    priority TEXT NOT NULL,
    priority_score INTEGER NOT NULL,
    status TEXT NOT NULL,
    place_id TEXT NOT NULL,
    venue_name TEXT NOT NULL,
    formatted_address TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    official_phone TEXT,
    official_email TEXT,
    website_uri TEXT,
    contact_source TEXT NOT NULL,
    ward_name TEXT,
    email_dispatched INTEGER NOT NULL DEFAULT 0,
    dispatch_timestamp TEXT,
    escalation_portal TEXT NOT NULL,
    escalation_url TEXT NOT NULL,
    escalation_helpline TEXT,
    mailto_link TEXT,
    tel_link TEXT,
    dispatch_count INTEGER NOT NULL DEFAULT 0,
    is_merged INTEGER NOT NULL DEFAULT 0,
    merged_report_count INTEGER NOT NULL DEFAULT 1,
    master_ticket_id TEXT NOT NULL,
    resource_type TEXT NOT NULL DEFAULT 'none',
    estimated_waste_per_hour REAL NOT NULL DEFAULT 0.0,
    eco_unit TEXT NOT NULL DEFAULT 'none',
    total_saved_estimate REAL NOT NULL DEFAULT 0.0,
    deadline_iso TEXT NOT NULL,
    is_breached INTEGER NOT NULL DEFAULT 0,
    escalation_level INTEGER NOT NULL DEFAULT 0,
    photo_url TEXT,
    proof_photo_url TEXT,
    voice_transcript TEXT,
    reporter_email TEXT,
    additional_phones_json TEXT NOT NULL DEFAULT '[]',
    ai_analysis_json TEXT,
    timeline_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    resolved_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_tickets_sector ON tickets(service_sector);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_place_cat ON tickets(place_id, category);

CREATE TABLE IF NOT EXISTS reports (
    report_id TEXT PRIMARY KEY,
    master_ticket_id TEXT NOT NULL,
    reporter_name TEXT NOT NULL,
    description TEXT NOT NULL,
    photo_url TEXT,
    voice_transcript TEXT,
    place_id TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (master_ticket_id) REFERENCES tickets(ticket_id)
);

CREATE TABLE IF NOT EXISTS dispatches (
    dispatch_id TEXT PRIMARY KEY,
    ticket_id TEXT NOT NULL,
    channel TEXT NOT NULL,
    delivery_status TEXT NOT NULL,
    recipient_email TEXT,
    recipient_phone TEXT,
    sender_email TEXT,
    attachment_name TEXT,
    has_attachment INTEGER NOT NULL DEFAULT 0,
    subject TEXT NOT NULL,
    body_text TEXT NOT NULL,
    mailto_link TEXT NOT NULL,
    tel_link TEXT,
    whatsapp_link TEXT,
    escalation_portal TEXT NOT NULL,
    escalation_url TEXT NOT NULL,
    escalation_helpline TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (ticket_id) REFERENCES tickets(ticket_id)
);

CREATE TABLE IF NOT EXISTS user_sessions (
    token TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    smtp_host TEXT,
    smtp_port INTEGER NOT NULL DEFAULT 587,
    smtp_password TEXT,
    smtp_use_tls INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    ticket_id TEXT NOT NULL,
    service_sector TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS venue_cache (
    place_id TEXT PRIMARY KEY,
    query_key TEXT,
    venue_name TEXT NOT NULL,
    formatted_address TEXT NOT NULL,
    primary_type TEXT NOT NULL,
    service_sector TEXT NOT NULL,
    venue_type TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    official_phone TEXT,
    official_email TEXT,
    website_uri TEXT,
    contact_source TEXT NOT NULL,
    assigned_authority TEXT NOT NULL,
    ward_name TEXT,
    secondary_emails_json TEXT NOT NULL DEFAULT '[]',
    cached_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claimed_venues (
    place_id TEXT PRIMARY KEY,
    venue_name TEXT NOT NULL,
    venue_type TEXT NOT NULL,
    formatted_address TEXT NOT NULL DEFAULT '',
    owner_name TEXT NOT NULL,
    owner_email TEXT NOT NULL,
    owner_phone TEXT NOT NULL DEFAULT '',
    private_window_hours INTEGER NOT NULL DEFAULT 12,
    verified_badge INTEGER NOT NULL DEFAULT 1,
    claimed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profiles (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'Citizen / Student',
    phone TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pg_directory (
    id TEXT PRIMARY KEY,
    pg_name TEXT NOT NULL,
    address TEXT NOT NULL,
    area TEXT,
    owner_name TEXT,
    primary_phone TEXT,
    additional_phones TEXT NOT NULL DEFAULT '[]',
    owner_email TEXT,
    website_or_blog_url TEXT,
    google_maps_url TEXT,
    verified_by_owner INTEGER NOT NULL DEFAULT 0,
    created_by TEXT,
    created_at TEXT NOT NULL
);
"""

_PG_POOLS: Dict[Tuple[int, str], Any] = {}


class CompatRow(dict):
    """Dict subclass compatible with aiosqlite.Row and asyncpg.Record access."""

    def keys(self):  # type: ignore[override]
        return super().keys()


def _translate_sql_to_postgres(sql: str, params: Any = None) -> Tuple[str, List[Any]]:
    """Convert SQLite `?` or `:name` placeholders outside string literals to Postgres `$1, $2`."""
    if params is None:
        raw_params: Any = ()
    else:
        raw_params = params

    is_named = isinstance(raw_params, dict)
    out: List[str] = []
    args: List[Any] = []
    i = 0
    n = len(sql)
    in_quote = False
    pos_idx = 0

    while i < n:
        ch = sql[i]
        if ch == "'":
            out.append(ch)
            if in_quote and i + 1 < n and sql[i + 1] == "'":
                out.append("'")
                i += 2
                continue
            in_quote = not in_quote
            i += 1
            continue

        if not in_quote:
            if ch == "?" and not is_named:
                args.append(raw_params[pos_idx])
                pos_idx += 1
                out.append(f"${len(args)}")
                i += 1
                continue
            if ch == ":" and is_named and i + 1 < n and (sql[i + 1].isalpha() or sql[i + 1] == "_"):
                if i > 0 and sql[i - 1] == ":":
                    out.append(ch)
                    i += 1
                    continue
                j = i + 1
                while j < n and (sql[j].isalnum() or sql[j] == "_"):
                    j += 1
                key = sql[i + 1 : j]
                args.append(raw_params[key])
                out.append(f"${len(args)}")
                i = j
                continue

        out.append(ch)
        i += 1

    if not is_named and not args and raw_params:
        args = list(raw_params)
    return "".join(out), args


def _split_sql_statements(script: str) -> List[str]:
    """Split a SQL script on semicolons outside single-quoted string literals."""
    statements: List[str] = []
    buf: List[str] = []
    in_quote = False
    i = 0
    n = len(script)
    while i < n:
        ch = script[i]
        if ch == "'":
            buf.append(ch)
            if in_quote and i + 1 < n and script[i + 1] == "'":
                buf.append("'")
                i += 2
                continue
            in_quote = not in_quote
            i += 1
            continue
        if ch == ";" and not in_quote:
            stmt = "".join(buf).strip()
            if stmt:
                statements.append(stmt)
            buf = []
            i += 1
            continue
        buf.append(ch)
        i += 1
    tail = "".join(buf).strip()
    if tail:
        statements.append(tail)
    return statements


class PostgresCursor:
    """Async cursor adapter matching the subset of aiosqlite.Cursor used by EcoResolve."""

    def __init__(self, rows: List[CompatRow]) -> None:
        self._rows = rows
        self._idx = 0

    async def fetchone(self) -> Optional[CompatRow]:
        if self._idx >= len(self._rows):
            return None
        row = self._rows[self._idx]
        self._idx += 1
        return row

    async def fetchall(self) -> List[CompatRow]:
        remaining = self._rows[self._idx :]
        self._idx = len(self._rows)
        return remaining


class PostgresConnection:
    """Async PostgreSQL connection adapter mimicking aiosqlite.Connection."""

    def __init__(self, conn: Any, pool: Any = None) -> None:
        self._conn = conn
        self._pool = pool

    async def execute(self, sql: str, params: Any = None) -> PostgresCursor:
        pg_sql, args = _translate_sql_to_postgres(sql, params)
        stripped = pg_sql.lstrip().upper()
        if stripped.startswith(("SELECT", "WITH", "SHOW")) or re.search(r"\bRETURNING\b", stripped):
            records = await self._conn.fetch(pg_sql, *args)
            return PostgresCursor([CompatRow(dict(r)) for r in records])
        await self._conn.execute(pg_sql, *args)
        return PostgresCursor([])

    async def executescript(self, script: str) -> None:
        for stmt in _split_sql_statements(script):
            await self._conn.execute(stmt)

    async def commit(self) -> None:
        return None

    async def close(self) -> None:
        if self._pool is not None:
            await self._pool.release(self._conn)
        else:
            await self._conn.close()


def _is_postgres_dsn(dsn: str) -> bool:
    lowered = dsn.strip().lower()
    return lowered.startswith("postgresql://") or lowered.startswith("postgres://")


async def _get_pg_pool(dsn: str) -> Any:
    if asyncpg is None:
        raise RuntimeError(
            "DATABASE_URL is configured for PostgreSQL, but 'asyncpg' is not installed."
        )
    loop_id = id(asyncio.get_running_loop())
    key = (loop_id, dsn)
    pool = _PG_POOLS.get(key)
    if pool is None or getattr(pool, "_closed", False):
        pool = await asyncpg.create_pool(
            dsn=dsn,
            min_size=1,
            max_size=10,
            statement_cache_size=0,  # Required for Supabase PgBouncer transaction pooling
        )
        _PG_POOLS[key] = pool
    return pool


def now_ist_iso() -> str:
    return datetime.now(IST).replace(microsecond=0).isoformat()


def _resolve_db_path(db_path: Optional[Path] = None) -> Path:
    path = db_path or get_settings().database_path
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def is_postgres_active(db_path: Optional[Path] = None) -> bool:
    """Return True when DATABASE_URL is a PostgreSQL DSN and no explicit SQLite file override was passed."""
    if db_path is not None:
        return False
    return _is_postgres_dsn(get_settings().database_url)


async def get_connection(db_path: Optional[Path] = None) -> Any:
    """Return an async database connection (PostgreSQL via asyncpg if configured, else SQLite)."""
    if db_path is None:
        dsn = get_settings().database_url
        if _is_postgres_dsn(dsn):
            pool = await _get_pg_pool(dsn)
            conn = await pool.acquire()
            return PostgresConnection(conn, pool=pool)

    conn = await aiosqlite.connect(str(_resolve_db_path(db_path)))
    conn.row_factory = aiosqlite.Row
    return conn


async def init_db(db_path: Optional[Path] = None) -> None:
    conn = await get_connection(db_path)
    try:
        if isinstance(conn, PostgresConnection):
            pg_schema = re.sub(r"\bREAL\b", "DOUBLE PRECISION", SCHEMA_SQL)
            await conn.executescript(pg_schema)
            for col_sql in (
                "ALTER TABLE dispatches ADD COLUMN IF NOT EXISTS sender_email TEXT",
                "ALTER TABLE dispatches ADD COLUMN IF NOT EXISTS attachment_name TEXT",
                "ALTER TABLE dispatches ADD COLUMN IF NOT EXISTS has_attachment INTEGER NOT NULL DEFAULT 0",
                "ALTER TABLE dispatches ADD COLUMN IF NOT EXISTS whatsapp_link TEXT",
                "ALTER TABLE tickets ADD COLUMN IF NOT EXISTS reporter_email TEXT",
                "ALTER TABLE tickets ADD COLUMN IF NOT EXISTS additional_phones_json TEXT NOT NULL DEFAULT '[]'",
            ):
                await conn.execute(col_sql)
        else:
            await conn.executescript(SCHEMA_SQL)
            for col_sql in (
                "ALTER TABLE dispatches ADD COLUMN sender_email TEXT",
                "ALTER TABLE dispatches ADD COLUMN attachment_name TEXT",
                "ALTER TABLE dispatches ADD COLUMN has_attachment INTEGER NOT NULL DEFAULT 0",
                "ALTER TABLE dispatches ADD COLUMN whatsapp_link TEXT",
                "ALTER TABLE tickets ADD COLUMN reporter_email TEXT",
                "ALTER TABLE tickets ADD COLUMN additional_phones_json TEXT NOT NULL DEFAULT '[]'",
            ):
                try:
                    await conn.execute(col_sql)
                except Exception:
                    pass
        await conn.commit()
    finally:
        await conn.close()


def row_to_ticket(row: Any) -> TicketResponse:
    timeline_raw = json.loads(row["timeline_json"] or "[]")
    timeline = [TimelineEvent(**item) for item in timeline_raw]
    ai_analysis = json.loads(row["ai_analysis_json"]) if row["ai_analysis_json"] else None
    row_keys = set(row.keys())
    raw_extra_phones = (
        json.loads(row["additional_phones_json"] or "[]")
        if "additional_phones_json" in row_keys
        else []
    )
    extra_phones = [
        PhoneEntry(**p) if isinstance(p, dict) else PhoneEntry(label="Other", number=str(p))
        for p in raw_extra_phones
    ]

    return TicketResponse(
        ticket_id=row["ticket_id"],
        service_sector=row["service_sector"],
        venue_type=row["venue_type"],
        title=row["title"],
        description=row["description"],
        category=row["category"],
        assigned_authority=row["assigned_authority"],
        priority=row["priority"],
        priority_score=row["priority_score"],
        status=row["status"],
        location=TicketLocation(
            place_id=row["place_id"],
            venue_name=row["venue_name"],
            formatted_address=row["formatted_address"],
            lat=row["lat"],
            lng=row["lng"],
        ),
        venue_contact=VenueContact(
            official_phone=row["official_phone"],
            additional_phones=extra_phones,
            official_email=row["official_email"],
            website_uri=row["website_uri"],
            contact_source=row["contact_source"],
            ward_name=row["ward_name"],
        ),
        dispatch=DispatchInfo(
            email_dispatched=bool(row["email_dispatched"]),
            dispatch_timestamp=row["dispatch_timestamp"],
            escalation_portal=row["escalation_portal"],
            escalation_url=row["escalation_url"],
            escalation_helpline=row["escalation_helpline"],
            mailto_link=row["mailto_link"],
            tel_link=row["tel_link"],
            dispatch_count=row["dispatch_count"],
        ),
        duplicate_cluster=DuplicateCluster(
            is_merged=bool(row["is_merged"]),
            merged_report_count=row["merged_report_count"],
            master_ticket_id=row["master_ticket_id"],
        ),
        eco_impact=EcoImpact(
            resource_type=row["resource_type"],
            estimated_waste_per_hour=row["estimated_waste_per_hour"],
            unit=row["eco_unit"],
            total_saved_estimate=row["total_saved_estimate"],
        ),
        sla=SlaInfo(
            deadline_iso=row["deadline_iso"],
            is_breached=bool(row["is_breached"]),
            escalation_level=row["escalation_level"],
        ),
        photo_url=row["photo_url"],
        proof_photo_url=row["proof_photo_url"],
        voice_transcript=row["voice_transcript"],
        reporter_email=row["reporter_email"] if "reporter_email" in row_keys else None,
        ai_analysis=ai_analysis,
        timeline=timeline,
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        resolved_at=row["resolved_at"],
    )


async def next_ticket_id(conn: aiosqlite.Connection) -> str:
    cursor = await conn.execute("SELECT ticket_id FROM tickets")
    rows = await cursor.fetchall()
    max_num = 2053
    for row in rows:
        tid = str(row["ticket_id"])
        if tid.startswith("ECO-"):
            suffix = tid.split("-", 1)[1]
            if suffix.isdigit():
                max_num = max(max_num, int(suffix))
    return f"ECO-{max_num + 1}"


async def insert_ticket_row(conn: Any, data: Dict[str, Any]) -> None:
    cols = ", ".join(data.keys())
    placeholders = ", ".join("?" for _ in data.keys())
    await conn.execute(f"INSERT INTO tickets ({cols}) VALUES ({placeholders})", tuple(data.values()))


async def insert_report_row(
    conn: aiosqlite.Connection,
    master_ticket_id: str,
    reporter_name: str,
    description: str,
    place_id: str,
    lat: float,
    lng: float,
    photo_url: Optional[str] = None,
    voice_transcript: Optional[str] = None,
    created_at: Optional[str] = None,
) -> str:
    report_id = f"RPT-{uuid.uuid4().hex[:8].upper()}"
    await conn.execute(
        """
        INSERT INTO reports (
            report_id, master_ticket_id, reporter_name, description,
            photo_url, voice_transcript, place_id, lat, lng, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            report_id,
            master_ticket_id,
            reporter_name,
            description,
            photo_url,
            voice_transcript,
            place_id,
            lat,
            lng,
            created_at or now_ist_iso(),
        ),
    )
    return report_id


async def create_notification(
    conn: aiosqlite.Connection,
    ticket_id: str,
    service_sector: str,
    notif_type: str,
    title: str,
    message: str,
    created_at: Optional[str] = None,
) -> str:
    notif_id = f"NTF-{uuid.uuid4().hex[:8].upper()}"
    await conn.execute(
        """
        INSERT INTO notifications (
            id, ticket_id, service_sector, type, title, message, is_read, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
        """,
        (
            notif_id,
            ticket_id,
            service_sector,
            notif_type,
            title,
            message,
            created_at or now_ist_iso(),
        ),
    )
    return notif_id


async def fetch_tickets(
    db_path: Optional[Path] = None,
    sector: str = "all",
    status: Optional[str] = None,
    category: Optional[str] = None,
    priority: Optional[str] = None,
    search: Optional[str] = None,
    reporter_email: Optional[str] = None,
) -> List[TicketResponse]:
    conn = await get_connection(db_path)
    try:
        clauses: List[str] = []
        params: List[Any] = []
        if sector in ("public", "private"):
            clauses.append("service_sector = ?")
            params.append(sector)
        if status and status != "all":
            clauses.append("status = ?")
            params.append(status)
        if category and category != "all":
            clauses.append("category = ?")
            params.append(category)
        if priority and priority != "all":
            clauses.append("priority = ?")
            params.append(priority)
        if reporter_email and reporter_email.strip():
            clauses.append("LOWER(COALESCE(reporter_email, '')) = ?")
            params.append(reporter_email.strip().lower())
        if search:
            like = f"%{search.strip()}%"
            clauses.append(
                "(title LIKE ? OR venue_name LIKE ? OR description LIKE ? OR ticket_id LIKE ?)"
            )
            params.extend([like, like, like, like])

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"""
            SELECT * FROM tickets
            {where_sql}
            ORDER BY
                CASE WHEN status IN ('Resolved', 'Verified') THEN 1 ELSE 0 END ASC,
                priority_score DESC,
                created_at DESC
        """
        cursor = await conn.execute(sql, params)
        rows = await cursor.fetchall()
        return [row_to_ticket(row) for row in rows]
    finally:
        await conn.close()


async def fetch_ticket_by_id(
    ticket_id: str, db_path: Optional[Path] = None
) -> Optional[TicketResponse]:
    conn = await get_connection(db_path)
    try:
        cursor = await conn.execute("SELECT * FROM tickets WHERE ticket_id = ?", (ticket_id,))
        row = await cursor.fetchone()
        return row_to_ticket(row) if row else None
    finally:
        await conn.close()


async def fetch_dispatches_for_ticket(
    ticket_id: str, db_path: Optional[Path] = None
) -> List[DispatchRecordResponse]:
    conn = await get_connection(db_path)
    try:
        cursor = await conn.execute(
            "SELECT * FROM dispatches WHERE ticket_id = ? ORDER BY created_at DESC",
            (ticket_id,),
        )
        rows = await cursor.fetchall()
        return [
            DispatchRecordResponse(
                dispatch_id=row["dispatch_id"],
                ticket_id=row["ticket_id"],
                channel=row["channel"],
                delivery_status=row["delivery_status"],
                recipient_email=row["recipient_email"],
                recipient_phone=row["recipient_phone"],
                sender_email=row["sender_email"] if "sender_email" in row.keys() else None,
                attachment_name=row["attachment_name"] if "attachment_name" in row.keys() else None,
                has_attachment=bool(row["has_attachment"]) if "has_attachment" in row.keys() else False,
                subject=row["subject"],
                body_text=row["body_text"],
                mailto_link=row["mailto_link"],
                tel_link=row["tel_link"],
                whatsapp_link=row["whatsapp_link"] if "whatsapp_link" in row.keys() else None,
                evidence_pack_pdf_url=f"/api/tickets/{row['ticket_id']}/evidence-pack.pdf",
                escalation_portal=row["escalation_portal"],
                escalation_url=row["escalation_url"],
                escalation_helpline=row["escalation_helpline"],
                timestamp=row["created_at"],
            )
            for row in rows
        ]
    finally:
        await conn.close()


async def fetch_reports_for_ticket(
    ticket_id: str, db_path: Optional[Path] = None
) -> List[Dict[str, Any]]:
    conn = await get_connection(db_path)
    try:
        cursor = await conn.execute(
            "SELECT * FROM reports WHERE master_ticket_id = ? ORDER BY created_at DESC",
            (ticket_id,),
        )
        rows = await cursor.fetchall()
        return [dict(row) for row in rows]
    finally:
        await conn.close()


async def fetch_notifications(
    db_path: Optional[Path] = None, unread_only: bool = False
) -> List[NotificationItem]:
    conn = await get_connection(db_path)
    try:
        where_sql = "WHERE is_read = 0" if unread_only else ""
        cursor = await conn.execute(
            f"SELECT * FROM notifications {where_sql} ORDER BY created_at DESC LIMIT 50"
        )
        rows = await cursor.fetchall()
        return [
            NotificationItem(
                id=row["id"],
                ticket_id=row["ticket_id"],
                service_sector=row["service_sector"],
                type=row["type"],
                title=row["title"],
                message=row["message"],
                is_read=bool(row["is_read"]),
                created_at=row["created_at"],
            )
            for row in rows
        ]
    finally:
        await conn.close()


async def upsert_claimed_venue(
    payload: ClaimVenueRequest,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    """Register or update a Private Venue under Reputation Shield protection."""
    clean_slug = re.sub(r"[^a-z0-9]+", "_", payload.venue_name.lower()).strip("_")[:48]
    place_id = (payload.place_id or "").strip() or f"shield_{clean_slug or uuid.uuid4().hex[:8]}"
    window_hours = max(4, min(72, int(payload.private_window_hours or 12)))
    claimed_at = now_ist_iso()

    conn = await get_connection(db_path)
    try:
        await conn.execute(
            """
            INSERT INTO claimed_venues (
                place_id, venue_name, venue_type, formatted_address,
                owner_name, owner_email, owner_phone, private_window_hours,
                verified_badge, claimed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            ON CONFLICT(place_id) DO UPDATE SET
                venue_name = excluded.venue_name,
                venue_type = excluded.venue_type,
                formatted_address = excluded.formatted_address,
                owner_name = excluded.owner_name,
                owner_email = excluded.owner_email,
                owner_phone = excluded.owner_phone,
                private_window_hours = excluded.private_window_hours,
                verified_badge = 1,
                claimed_at = excluded.claimed_at
            """,
            (
                place_id,
                payload.venue_name.strip(),
                payload.venue_type.strip() or "private_commercial",
                payload.formatted_address.strip(),
                payload.owner_name.strip(),
                payload.owner_email.strip().lower(),
                payload.owner_phone.strip(),
                window_hours,
                claimed_at,
            ),
        )
        await conn.commit()
        cur = await conn.execute("SELECT * FROM claimed_venues WHERE place_id = ?", (place_id,))
        row = await cur.fetchone()
        return dict(row) if row else {
            "place_id": place_id,
            "venue_name": payload.venue_name.strip(),
            "venue_type": payload.venue_type.strip() or "private_commercial",
            "formatted_address": payload.formatted_address.strip(),
            "owner_name": payload.owner_name.strip(),
            "owner_email": payload.owner_email.strip().lower(),
            "owner_phone": payload.owner_phone.strip(),
            "private_window_hours": window_hours,
            "verified_badge": 1,
            "claimed_at": claimed_at,
        }
    finally:
        await conn.close()


async def fetch_claimed_venues(db_path: Optional[Path] = None) -> List[Dict[str, Any]]:
    conn = await get_connection(db_path)
    try:
        cur = await conn.execute(
            "SELECT * FROM claimed_venues ORDER BY claimed_at DESC"
        )
        rows = await cur.fetchall()
        return [dict(r) for r in rows]
    finally:
        await conn.close()
