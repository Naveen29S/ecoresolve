"""Session authentication & user email SMTP profile helpers."""

from __future__ import annotations

import re
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

from db.database import get_connection, now_ist_iso
from schemas import AuthSessionResponse, LoginRequest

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
    if lower in {"campus admin", "maintenance admin", "admin", "campus_admin"}:
        return "Campus Admin"
    if lower in {"venue owner", "venue_owner", "business owner", "owner", "pg owner"}:
        return "Venue Owner"
    if lower in {"citizen", "resident / student", "resident", "student", ""}:
        return "Citizen"
    return clean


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
    token: Optional[str], db_path: Optional[Path] = None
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
        return dict(row) if row else None
    finally:
        await conn.close()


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
