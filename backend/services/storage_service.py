"""Evidence & proof-photo storage adapter (Supabase Storage online + local /uploads fallback)."""

from __future__ import annotations

import logging
import mimetypes
from pathlib import Path
from typing import Optional, Tuple
import uuid

import httpx

from config import get_settings

logger = logging.getLogger(__name__)


def _guess_extension(filename: Optional[str], content_type: Optional[str]) -> str:
    if filename:
        suffix = Path(filename).suffix.lower()
        if suffix and len(suffix) <= 8:
            return suffix
    if content_type:
        guessed = mimetypes.guess_extension(content_type.split(";")[0].strip())
        if guessed:
            return guessed
    return ".jpg"


async def upload_evidence_bytes(
    data: bytes,
    prefix: str = "issue",
    filename_hint: Optional[str] = None,
    content_type: Optional[str] = None,
    upload_dir: Optional[Path] = None,
    http_client: Optional[httpx.AsyncClient] = None,
) -> Tuple[str, str]:
    """Persist photo/evidence bytes to Supabase Storage when configured, else local upload_dir.

    Returns ``(public_or_relative_url, object_filename)``.
    """
    settings = get_settings()
    ext = _guess_extension(filename_hint, content_type)
    object_name = f"{prefix}_{uuid.uuid4().hex[:10]}{ext}"
    mime_type = (
        content_type
        or mimetypes.guess_type(object_name)[0]
        or "image/jpeg"
    )

    supabase_url = settings.supabase_url
    service_key = settings.supabase_service_key
    bucket = settings.supabase_storage_bucket

    # When running tests with an explicit upload_dir and no explicit http_client, skip cloud network unless mocked/configured
    if supabase_url and service_key:
        upload_endpoint = f"{supabase_url}/storage/v1/object/{bucket}/{object_name}"
        headers = {
            "Authorization": f"Bearer {service_key}",
            "apikey": service_key,
            "Content-Type": mime_type,
            "x-upsert": "true",
        }
        try:
            if http_client is not None:
                resp = await http_client.post(upload_endpoint, content=data, headers=headers)
            else:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    resp = await client.post(upload_endpoint, content=data, headers=headers)
            if 200 <= resp.status_code < 300:
                public_url = f"{supabase_url}/storage/v1/object/public/{bucket}/{object_name}"
                return public_url, object_name
            logger.warning(
                "Supabase Storage upload returned %s (%s); falling back to local /uploads.",
                resp.status_code,
                resp.text[:200],
            )
        except Exception as exc:
            logger.warning("Supabase Storage upload failed (%s); falling back to local /uploads.", exc)

    target_dir = upload_dir or settings.upload_dir
    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / object_name
    target_path.write_bytes(data)
    return f"/uploads/{object_name}", object_name
