"""Session authentication (Supabase JWT verification + local SMTP fallback) & user profile helpers."""

from __future__ import annotations

import logging
import re
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

import httpx

from config import Settings, get_settings
from db.database import get_connection, now_ist_iso
from schemas import AuthSessionResponse, LoginRequest, UserProfileResponse

logger = logging.getLogger(__name__)
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def infer_smtp_server(email: str) -> tuple[Optional[str], int]:
    domain = email.split("@")[-1].lower().strip()
    if domain in {"gmail.com", "googlemail.com"}:
        return "smtp.gmail.com", 587
    if domain in {"outlook.com", "hotmail.com", "live.com", "office365.com"}:
        return "smtp.office365.com", 587
    if domain in {"yahoo.com", "ymail.com"}:
        return "smtp.mail.yahoo.com", 587
    return None, 587


def normalize_role(raw_role: Optional[str]) -> str:
    clean = (raw_role or "").strip()
    lower = clean.lower()
    if clean in {
        "Citizen",
        "Campus Admin",
        "Venue Owner",
        "Citizen / Student",
        "PG / Shop Owner",
        "Campus / City Officer",
    }:
        return clean
    if lower in {"citizen / student", "citizen", "student", "resident"}:
        return "Citizen / Student"
    if lower in {"pg / shop owner", "pg owner", "shop owner", "owner", "venue_owner"}:
        return "PG / Shop Owner"
    if lower in {"campus / city officer", "officer", "campus_admin", "admin"}:
        return "Campus / City Officer"
    return clean or "Citizen / Student"


async def upsert_user_profile(
    user_id: str,
    email: str,
    full_name: str = "",
    role: str = "Citizen / Student",
    phone: str = "",
    db_path: Optional[Path] = None,
) -> UserProfileResponse:
    created_at = now_ist_iso()
    clean_role = normalize_role(role)
    clean_email = email.strip().lower()
    clean_name = full_name.strip() or clean_email.split("@")[0].replace(".", " ").title()
    clean_phone = phone.strip()

    conn = await get_connection(db_path)
    try:
        await conn.execute(
            """
            INSERT INTO user_profiles (id, email, full_name, role, phone, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                email = excluded.email,
                full_name = CASE WHEN excluded.full_name != '' THEN excluded.full_name ELSE user_profiles.full_name END,
                role = excluded.role,
                phone = CASE WHEN excluded.phone != '' THEN excluded.phone ELSE user_profiles.phone END
            """,
            (user_id, clean_email, clean_name, clean_role, clean_phone, created_at),
        )
        await conn.commit()
        cur = await conn.execute("SELECT * FROM user_profiles WHERE id = ?", (user_id,))
        row = await cur.fetchone()
        if row:
            return UserProfileResponse(
                id=row["id"],
                email=row["email"],
                full_name=row["full_name"],
                role=row["role"],
                phone=row["phone"] or "",
                created_at=row["created_at"],
            )
        return UserProfileResponse(
            id=user_id,
            email=clean_email,
            full_name=clean_name,
            role=clean_role,
            phone=clean_phone,
            created_at=created_at,
        )
    finally:
        await conn.close()


async def create_login_session(
    payload: LoginRequest, db_path: Optional[Path] = None
) -> AuthSessionResponse:
    email = payload.email.strip().lower()
    if not EMAIL_PATTERN.match(email):
        raise ValueError("Please provide a valid email address.")

    display_name = payload.name.strip() or email.split("@")[0].replace(".", " ").title()
    resolved_role = normalize_role(payload.role)
    inferred_host, inferred_port = infer_smtp_server(email)
    smtp_host = (payload.smtp_host or "").strip() or inferred_host
    smtp_port = payload.smtp_port or inferred_port
    smtp_password = (payload.smtp_password or "").strip() or None
    smtp_use_tls = 1 if payload.smtp_use_tls else 0
    token = f"eco_{uuid.uuid4().hex}"
    created_at = now_ist_iso()

    conn = await get_connection(db_path)
    try:
        await conn.execute(
            """
            INSERT INTO user_sessions (
                token, email, name, role, smtp_host, smtp_port, smtp_password, smtp_use_tls, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                token,
                email,
                display_name,
                resolved_role,
                smtp_host,
                smtp_port,
                smtp_password,
                smtp_use_tls,
                created_at,
            ),
        )
        await conn.commit()
    finally:
        await conn.close()

    await upsert_user_profile(
        user_id=f"local_{uuid.uuid5(uuid.NAMESPACE_DNS, email).hex[:16]}",
        email=email,
        full_name=display_name,
        role=resolved_role,
        db_path=db_path,
    )

    return AuthSessionResponse(
        token=token,
        email=email,
        name=display_name,
        role=resolved_role,
        smtp_host=smtp_host,
        smtp_port=smtp_port,
        has_smtp_credentials=bool(smtp_host and smtp_password),
        created_at=created_at,
    )


async def get_session_by_token(
    token: Optional[str],
    db_path: Optional[Path] = None,
    settings: Optional[Settings] = None,
    http_client: Optional[httpx.AsyncClient] = None,
) -> Optional[Dict[str, Any]]:
    if not token:
        return None
    clean = token.strip()
    if clean.lower().startswith("bearer "):
        clean = clean[7:].strip()
    if not clean:
        return None

    conn = await get_connection(db_path)
    try:
        cur = await conn.execute(
            "SELECT * FROM user_sessions WHERE token = ?", (clean,)
        )
        row = await cur.fetchone()
        if row:
            return dict(row)
    finally:
        await conn.close()

    # Verify real Supabase Auth JWT against {SUPABASE_URL}/auth/v1/user
    cfg = settings or get_settings()
    if not (cfg.supabase_url and cfg.supabase_service_key):
        return None

    auth_url = f"{cfg.supabase_url}/auth/v1/user"
    headers = {
        "Authorization": f"Bearer {clean}",
        "apikey": cfg.supabase_service_key,
    }
    try:
        if http_client is not None:
            resp = await http_client.get(auth_url, headers=headers)
        else:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(auth_url, headers=headers)
        if resp.status_code != 200:
            return None
        data = resp.json()
        supa_id = str(data.get("id") or "")
        supa_email = str(data.get("email") or "").strip().lower()
        if not supa_id or not supa_email:
            return None
        meta = data.get("user_metadata") or {}
        full_name = str(meta.get("full_name") or meta.get("name") or "").strip() or supa_email.split("@")[0].title()
        role = normalize_role(meta.get("role"))
        phone = str(meta.get("phone") or data.get("phone") or "").strip()
        created_at = str(data.get("created_at") or now_ist_iso())

        await upsert_user_profile(
            user_id=supa_id,
            email=supa_email,
            full_name=full_name,
            role=role,
            phone=phone,
            db_path=db_path,
        )
        return {
            "token": clean,
            "id": supa_id,
            "email": supa_email,
            "name": full_name,
            "role": role,
            "phone": phone,
            "smtp_host": None,
            "smtp_port": 587,
            "smtp_password": None,
            "smtp_use_tls": 1,
            "created_at": created_at,
            "auth_provider": "supabase",
        }
    except Exception as exc:
        logger.warning("Supabase token verification failed: %s", exc)
        return None


def session_to_public_response(session: Dict[str, Any]) -> AuthSessionResponse:
    return AuthSessionResponse(
        token=session["token"],
        email=session["email"],
        name=session["name"],
        role=session["role"],
        smtp_host=session.get("smtp_host"),
        smtp_port=int(session.get("smtp_port") or 587),
        has_smtp_credentials=bool(session.get("smtp_host") and session.get("smtp_password")),
        created_at=session["created_at"],
    )


async def delete_session(token: Optional[str], db_path: Optional[Path] = None) -> None:
    if not token:
        return
    clean = token.strip()
    if clean.lower().startswith("bearer "):
        clean = clean[7:].strip()
    if not clean:
        return

    conn = await get_connection(db_path)
    try:
        await conn.execute("DELETE FROM user_sessions WHERE token = ?", (clean,))
        await conn.commit()
    finally:
        await conn.close()
