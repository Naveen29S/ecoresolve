"""AI complaint email drafter and attachment-aware Resend/SMTP/call/escalation dispatcher."""

from __future__ import annotations

import asyncio
import base64
import html as html_lib
import json
import logging
import mimetypes
import smtplib
from email.message import EmailMessage
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote, urlparse
import uuid

import httpx
from pydantic import BaseModel, Field

try:
    import resend  # type: ignore
except ImportError:  # pragma: no cover
    resend = None  # type: ignore

logger = logging.getLogger(__name__)

from config import Settings, get_settings, resolve_escalation_channel
from db.database import (
    create_notification,
    fetch_dispatches_for_ticket,
    get_connection,
    now_ist_iso,
    row_to_ticket,
)
from schemas import DispatchLinks, DispatchRecordResponse, EmailDraftResponse, TicketResponse
from services.pdf_report_service import build_ticket_evidence_pack_pdf


class _GeminiEmailDraft(BaseModel):
    subject: str = Field(description="Clear formal email subject line referencing the venue and problem.")
    body_text: str = Field(description="Well-structured formal complaint email body referencing the attached photo evidence and requested repair.")


def build_mailto_link(email: Optional[str], subject: str, body: str) -> str:
    target = email or ""
    return f"mailto:{target}?subject={quote(subject)}&body={quote(body)}"


def build_tel_link(phone: Optional[str]) -> Optional[str]:
    if not phone:
        return None
    cleaned = "".join(ch for ch in phone if ch.isdigit() or ch == "+")
    return f"tel:{cleaned}" if cleaned else None


def _whatsapp_digits(phone: Optional[str]) -> Optional[str]:
    if not phone:
        return None
    digits = "".join(ch for ch in phone if ch.isdigit())
    if not digits:
        return None
    if digits.startswith("0") and len(digits) == 11:
        digits = "91" + digits[1:]
    elif len(digits) == 10:
        digits = "91" + digits
    return digits


def build_whatsapp_link(
    phone: Optional[str],
    ticket: TicketResponse,
    public_photo_url: Optional[str] = None,
    evidence_pdf_url: Optional[str] = None,
) -> Optional[str]:
    digits = _whatsapp_digits(phone)
    if not digits:
        return None
    lines = [
        f"EcoResolve Complaint Notice (#{ticket.ticket_id})",
        f"Location: {ticket.location.venue_name} ({ticket.location.formatted_address})",
        f"Category: {ticket.category} | Priority: {ticket.priority}",
        f"Issue: {ticket.description[:260]}",
    ]
    if public_photo_url:
        lines.append(f"Photo Proof: {public_photo_url}")
    if evidence_pdf_url:
        lines.append(f"Full Evidence PDF: {evidence_pdf_url}")
    lines.append("Please inspect and resolve before the fix deadline.")
    return f"https://wa.me/{digits}?text={quote(chr(10).join(lines))}"


def resolve_ticket_attachment(
    photo_url: Optional[str], upload_dir: Optional[Path] = None
) -> Tuple[Optional[bytes], Optional[str], str]:
    """Read complaint photo bytes from local uploads folder for SMTP attachment or AI drafting."""
    if not photo_url:
        return None, None, "image/jpeg"

    base_upload = upload_dir or get_settings().upload_dir
    if photo_url.startswith("/uploads/"):
        rel = photo_url[len("/uploads/"):]
        file_path = base_upload / rel
    elif photo_url.startswith(("http://", "https://")):
        # Handled asynchronously by resolve_ticket_attachment_async
        return None, None, "image/jpeg"
    else:
        file_path = Path(photo_url)

    if not file_path.exists() or not file_path.is_file():
        return None, None, "image/jpeg"

    try:
        raw = file_path.read_bytes()
        mime, _ = mimetypes.guess_type(str(file_path))
        return raw, file_path.name, mime or "image/jpeg"
    except Exception:
        return None, None, "image/jpeg"


async def resolve_ticket_attachment_async(
    photo_url: Optional[str],
    upload_dir: Optional[Path] = None,
) -> Tuple[Optional[bytes], Optional[str], str]:
    """Resolve photo bytes from either local /uploads disk OR remote Supabase HTTPS URL."""
    if not photo_url:
        return None, None, "image/jpeg"
    if not photo_url.startswith(("http://", "https://")):
        return resolve_ticket_attachment(photo_url, upload_dir)
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(photo_url)
            if 200 <= resp.status_code < 300:
                parsed = urlparse(photo_url)
                name = Path(parsed.path).name or "evidence.jpg"
                mime = resp.headers.get("content-type", "").split(";")[0].strip() or (
                    mimetypes.guess_type(name)[0] or "image/jpeg"
                )
                return resp.content, name, mime
    except Exception as exc:
        logger.warning("Could not fetch remote evidence photo (%s): %s", photo_url, exc)
    return None, None, "image/jpeg"


def resolve_public_photo_url(photo_url: Optional[str], api_base_url: str) -> Optional[str]:
    if not photo_url:
        return None
    if photo_url.startswith(("http://", "https://")):
        return photo_url
    if photo_url.startswith("/") and api_base_url:
        return f"{api_base_url.rstrip('/')}{photo_url}"
    return photo_url


def format_complaint_email_html(
    ticket: TicketResponse,
    subject: str,
    body_text: str,
    public_photo_url: Optional[str] = None,
    sender_name: Optional[str] = None,
    sender_email: Optional[str] = None,
) -> str:
    """Build a crisp HTML complaint email with issue details and photo evidence link."""
    esc = resolve_escalation_channel(
        ticket.service_sector, ticket.venue_type, ticket.category
    )
    sector_label = (
        "Public Place (Civic / Government)"
        if ticket.service_sector == "public"
        else "Private Venue (Campus / Business)"
    )
    safe_body = "<br/>".join(html_lib.escape(body_text).splitlines())
    photo_block = ""
    if public_photo_url:
        safe_url = html_lib.escape(public_photo_url, quote=True)
        photo_block = (
            '<div style="margin-top:16px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">'
            '<div style="font-size:12px;font-weight:700;color:#334155;margin-bottom:8px;">Attached Photo Evidence</div>'
            f'<a href="{safe_url}" target="_blank" style="display:inline-block;color:#059669;font-size:12px;font-weight:600;text-decoration:none;">'
            f'View Full Photo Evidence ({safe_url})</a>'
            f'<div style="margin-top:8px;"><img src="{safe_url}" alt="Issue photo evidence" style="max-width:100%;max-height:280px;border-radius:8px;border:1px solid #cbd5e1;" /></div>'
            "</div>"
        )

    waste_row = ""
    if ticket.eco_impact.estimated_waste_per_hour > 0:
        waste_row = (
            f'<tr><td style="padding:6px 0;color:#64748b;font-size:12px;">Estimated Waste</td>'
            f'<td style="padding:6px 0;color:#0f172a;font-size:12px;font-weight:600;">'
            f'{html_lib.escape(str(ticket.eco_impact.estimated_waste_per_hour))} {html_lib.escape(ticket.eco_impact.unit)}/hour</td></tr>'
        )

    sender_line = html_lib.escape(sender_name or "EcoResolve Reporter")
    if sender_email:
        sender_line = f"{sender_line} ({html_lib.escape(sender_email)})"

    return f"""<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
      <div style="padding:18px 22px;background:#0f172a;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#34d399;font-weight:700;">EcoResolve Official Issue Notice</div>
        <div style="font-size:18px;font-weight:700;margin-top:4px;">{html_lib.escape(subject)}</div>
      </div>
      <div style="padding:20px 22px;">
        <table style="width:100%;border-collapse:collapse;margin-bottom:14px;background:#f8fafc;border-radius:10px;padding:10px 14px;">
          <tr>
            <td style="padding:6px 10px;color:#64748b;font-size:12px;width:36%;">Ticket Reference</td>
            <td style="padding:6px 10px;color:#0f172a;font-size:12px;font-weight:700;">#{html_lib.escape(ticket.ticket_id)}</td>
          </tr>
          <tr>
            <td style="padding:6px 10px;color:#64748b;font-size:12px;">Venue / Location</td>
            <td style="padding:6px 10px;color:#0f172a;font-size:12px;font-weight:600;">{html_lib.escape(ticket.location.venue_name)} — {html_lib.escape(ticket.location.formatted_address)}</td>
          </tr>
          <tr>
            <td style="padding:6px 10px;color:#64748b;font-size:12px;">Service Type &amp; Category</td>
            <td style="padding:6px 10px;color:#0f172a;font-size:12px;">{html_lib.escape(sector_label)} · {html_lib.escape(ticket.category)} ({html_lib.escape(ticket.priority)})</td>
          </tr>
          <tr>
            <td style="padding:6px 10px;color:#64748b;font-size:12px;">Combined Reports</td>
            <td style="padding:6px 10px;color:#0f172a;font-size:12px;">{ticket.duplicate_cluster.merged_report_count} citizen/student report(s)</td>
          </tr>
          {waste_row}
          <tr>
            <td style="padding:6px 10px;color:#64748b;font-size:12px;">Submitted By</td>
            <td style="padding:6px 10px;color:#0f172a;font-size:12px;">{sender_line}</td>
          </tr>
        </table>
        <div style="font-size:14px;line-height:1.6;color:#1e293b;">{safe_body}</div>
        {photo_block}
        <div style="margin-top:18px;padding:12px 14px;background:#fef3c7;border:1px solid #fde68a;border-radius:10px;font-size:12px;color:#92400e;">
          <strong>Escalation Notice:</strong> If left unresolved beyond the response target, this complaint can be forwarded to
          <strong>{html_lib.escape(esc["escalation_portal"])}</strong> (Helpline: {html_lib.escape(esc["helpline"])}).
        </div>
      </div>
    </div>
  </body>
</html>"""


def build_dispatch_links(ticket: TicketResponse) -> DispatchLinks:
    cfg = get_settings()
    esc = resolve_escalation_channel(
        ticket.service_sector, ticket.venue_type, ticket.category
    )
    subject, body = format_complaint_email(ticket)
    public_photo = resolve_public_photo_url(ticket.photo_url, cfg.public_api_base_url)
    evidence_pdf = (
        f"{cfg.public_api_base_url}/api/tickets/{ticket.ticket_id}/evidence-pack.pdf"
        if cfg.public_api_base_url
        else f"/api/tickets/{ticket.ticket_id}/evidence-pack.pdf"
    )
    return DispatchLinks(
        mailto_link=build_mailto_link(ticket.venue_contact.official_email, subject, body),
        tel_link=build_tel_link(ticket.venue_contact.official_phone),
        whatsapp_link=build_whatsapp_link(
            ticket.venue_contact.official_phone, ticket, public_photo, evidence_pdf
        ),
        evidence_pack_pdf_url=evidence_pdf,
        escalation_portal=esc["escalation_portal"],
        escalation_url=esc["escalation_url"],
        escalation_helpline=esc["helpline"],
    )


def format_complaint_email(
    ticket: TicketResponse,
    custom_message: Optional[str] = None,
    tone: str = "formal",
    sender_name: Optional[str] = None,
    sender_email: Optional[str] = None,
    attachment_name: Optional[str] = None,
) -> tuple[str, str]:
    sector_label = (
        "Public Place (Civic / Government)"
        if ticket.service_sector == "public"
        else "Private Venue (Campus / Business)"
    )
    esc = resolve_escalation_channel(
        ticket.service_sector, ticket.venue_type, ticket.category
    )

    if tone == "urgent":
        subject = f"[URGENT ACTION REQUIRED · #{ticket.ticket_id}] {ticket.category} Hazard at {ticket.location.venue_name}"
        opener = (
            f"Dear {ticket.assigned_authority},\n\n"
            f"We are writing to raise an urgent complaint regarding a {ticket.priority.lower()}-severity "
            f"{ticket.category} issue at {ticket.location.venue_name} ({ticket.location.formatted_address}) "
            f"that requires immediate attention."
        )
    elif tone == "follow_up":
        subject = f"[Follow-Up · #{ticket.ticket_id}] Pending {ticket.category} Repair at {ticket.location.venue_name}"
        opener = (
            f"Dear {ticket.assigned_authority},\n\n"
            f"This is a formal follow-up regarding issue #{ticket.ticket_id} at {ticket.location.venue_name} "
            f"({ticket.location.formatted_address}), which currently has {ticket.duplicate_cluster.merged_report_count} "
            f"combined reports waiting on resolution."
        )
    else:
        subject = f"[EcoResolve #{ticket.ticket_id}] {ticket.priority} {ticket.category} Complaint — {ticket.location.venue_name}"
        opener = (
            f"Dear {ticket.assigned_authority},\n\n"
            f"Please find below an official complaint submitted via EcoResolve regarding a "
            f"{ticket.category} issue at {ticket.location.venue_name} ({ticket.location.formatted_address})."
        )

    eco_line = (
        f"{ticket.eco_impact.estimated_waste_per_hour} {ticket.eco_impact.unit}/hour "
        f"({ticket.eco_impact.resource_type} resource loss)"
        if ticket.eco_impact.estimated_waste_per_hour > 0
        else "Safety & hygiene monitoring active"
    )
    evidence_line = (
        f"Attached complaint photo ({attachment_name})"
        if attachment_name
        else (ticket.photo_url or "Visual evidence logged in EcoResolve")
    )

    lines = [
        opener,
        "",
        "Issue Summary:",
        f"- Reference: #{ticket.ticket_id} ({sector_label})",
        f"- Category: {ticket.category}",
        f"- Severity: {ticket.priority} ({ticket.priority_score}/100) · {ticket.duplicate_cluster.merged_report_count} combined report(s)",
        f"- Details: {ticket.description}",
        f"- Estimated Waste / Impact: {eco_line}",
        f"- Photo Attachment: {evidence_line}",
    ]

    if ticket.voice_transcript:
        lines.append(f"- Voice Note Summary: \"{ticket.voice_transcript}\"")

    if custom_message:
        lines.extend(["", f"Additional Note from Reporter: {custom_message}"])

    signature_name = sender_name or "EcoResolve Reporter"
    signature_email = f" ({sender_email})" if sender_email else ""

    lines.extend(
        [
            "",
            f"Kindly arrange inspection and repair as soon as possible. If this remains unresolved past the target timeline, "
            f"this complaint may be escalated to {esc['escalation_portal']} ({esc['escalation_url']}, Helpline: {esc['helpline']}).",
            "",
            "Sincerely,",
            f"{signature_name}{signature_email}",
            "Sent via EcoResolve",
        ]
    )
    return subject, "\n".join(lines)


def _call_gemini_email_drafter_sync(
    settings: Settings,
    prompt: str,
    image_bytes: Optional[bytes],
    image_mime_type: str,
) -> _GeminiEmailDraft:
    from google import genai

    client = genai.Client(api_key=settings.gemini_api_key)
    inputs: list[Dict[str, Any]] = [{"type": "text", "text": prompt}]
    if image_bytes:
        inputs.append(
            {
                "type": "image",
                "data": base64.b64encode(image_bytes).decode("utf-8"),
                "mime_type": image_mime_type,
            }
        )

    interaction = client.interactions.create(
        model=settings.gemini_model,
        input=inputs,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": _GeminiEmailDraft.model_json_schema(),
        },
    )
    return _GeminiEmailDraft.model_validate_json(interaction.output_text)


async def draft_complaint_email_with_ai(
    ticket: TicketResponse,
    tone: str = "formal",
    custom_note: Optional[str] = None,
    attach_photo: bool = True,
    sender_email: Optional[str] = None,
    sender_name: Optional[str] = None,
    upload_dir: Optional[Path] = None,
    settings: Optional[Settings] = None,
) -> EmailDraftResponse:
    """Use Gemini multimodal AI (or smart offline fallback) to draft a complaint email referencing the photo."""
    cfg = settings or get_settings()
    img_bytes, img_name, img_mime = (
        await resolve_ticket_attachment_async(ticket.photo_url, upload_dir)
        if attach_photo
        else (None, None, "image/jpeg")
    )

    subject, body_text = format_complaint_email(
        ticket,
        custom_message=custom_note,
        tone=tone,
        sender_name=sender_name,
        sender_email=sender_email,
        attachment_name=img_name,
    )
    draft_mode = "ai_template"

    if not cfg.demo_mode and cfg.gemini_api_key:
        esc = resolve_escalation_channel(
            ticket.service_sector, ticket.venue_type, ticket.category
        )
        prompt = (
            "Write a clear, polite, persuasive complaint email in everyday English to the responsible authority.\n"
            f"Tone: {tone}\n"
            f"Addressed To: {ticket.assigned_authority} at {ticket.location.venue_name} ({ticket.location.formatted_address})\n"
            f"Ticket Reference: #{ticket.ticket_id} | Category: {ticket.category} | Priority: {ticket.priority}\n"
            f"Combined Reports: {ticket.duplicate_cluster.merged_report_count}\n"
            f"Complaint Details: {ticket.description}\n"
            f"Voice Summary: {ticket.voice_transcript or 'None'}\n"
            f"Waste Rate: {ticket.eco_impact.estimated_waste_per_hour} {ticket.eco_impact.unit}/hr\n"
            f"Photo Attachment Included: {'Yes (' + img_name + ') — describe visible fault from the attached image.' if img_bytes and img_name else 'Reference uploaded evidence.'}\n"
            f"Additional User Note: {custom_note or 'None'}\n"
            f"Sender Signature: {sender_name or 'EcoResolve Reporter'} ({sender_email or 'via EcoResolve'})\n"
            f"Escalation Helpline Mention: {esc['escalation_portal']} ({esc['helpline']})\n"
            "Return JSON with 'subject' and 'body_text'."
        )
        try:
            gem = await asyncio.to_thread(
                _call_gemini_email_drafter_sync, cfg, prompt, img_bytes, img_mime
            )
            subject = gem.subject.strip() or subject
            body_text = gem.body_text.strip() or body_text
            draft_mode = f"gemini:{cfg.gemini_model}"
        except Exception:
            pass

    target_email = ticket.venue_contact.official_email
    return EmailDraftResponse(
        ticket_id=ticket.ticket_id,
        subject=subject,
        body_text=body_text,
        recipient_email=target_email,
        sender_email=sender_email,
        sender_name=sender_name,
        attachment_name=img_name,
        attachment_url=ticket.photo_url if img_name else None,
        has_attachment=bool(img_bytes),
        draft_mode=draft_mode,
        mailto_link=build_mailto_link(target_email, subject, body_text),
    )


def _send_smtp_sync(
    smtp_host: str,
    smtp_port: int,
    smtp_user: Optional[str],
    smtp_pass: Optional[str],
    smtp_use_tls: bool,
    from_header: str,
    recipient: str,
    subject: str,
    body: str,
    reply_to: Optional[str] = None,
    attachment_bytes: Optional[bytes] = None,
    attachment_name: Optional[str] = None,
    attachment_mime: str = "image/jpeg",
    extra_attachments: Optional[List[Tuple[bytes, str, str]]] = None,
) -> None:
    msg = EmailMessage()
    msg["From"] = from_header
    msg["To"] = recipient
    if reply_to:
        msg["Reply-To"] = reply_to
    msg["Subject"] = subject
    msg.set_content(body)

    if attachment_bytes and attachment_name:
        maintype, _, subtype = attachment_mime.partition("/")
        msg.add_attachment(
            attachment_bytes,
            maintype=maintype or "image",
            subtype=subtype or "jpeg",
            filename=attachment_name,
        )
    for eb, ename, emime in extra_attachments or []:
        maintype, _, subtype = emime.partition("/")
        msg.add_attachment(
            eb,
            maintype=maintype or "application",
            subtype=subtype or "pdf",
            filename=ename,
        )

    with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
        if smtp_use_tls:
            server.starttls()
        if smtp_user and smtp_pass:
            server.login(smtp_user, smtp_pass)
        server.send_message(msg)


def _send_resend_sync(
    api_key: str,
    from_email: str,
    recipient: str,
    subject: str,
    text_body: str,
    html_body: str,
    reply_to: Optional[str] = None,
    attachment_bytes: Optional[bytes] = None,
    attachment_name: Optional[str] = None,
    attachment_mime: str = "image/jpeg",
    extra_attachments: Optional[List[Tuple[bytes, str, str]]] = None,
) -> Any:
    """Deliver real HTML + text complaint email with photo & PDF attachments via official Resend SDK."""
    if resend is None:
        raise RuntimeError("resend package is not installed")
    resend.api_key = api_key
    params: Dict[str, Any] = {
        "from": from_email,
        "to": [recipient],
        "subject": subject,
        "html": html_body,
        "text": text_body,
    }
    if reply_to:
        params["reply_to"] = reply_to
    attachments: List[Dict[str, Any]] = []
    if attachment_bytes and attachment_name:
        attachments.append(
            {
                "filename": attachment_name,
                "content": list(attachment_bytes),
                "content_type": attachment_mime,
            }
        )
    for eb, ename, emime in extra_attachments or []:
        attachments.append(
            {
                "filename": ename,
                "content": list(eb),
                "content_type": emime,
            }
        )
    if attachments:
        params["attachments"] = attachments
    return resend.Emails.send(params)  # type: ignore[arg-type]


async def dispatch_ticket_complaint(
    ticket_id: str,
    channel: str = "email",
    custom_message: Optional[str] = None,
    custom_subject: Optional[str] = None,
    custom_body: Optional[str] = None,
    recipient_email_override: Optional[str] = None,
    recipient_phone_override: Optional[str] = None,
    attach_photo: bool = True,
    attach_pdf: bool = True,
    sender_session: Optional[Dict[str, Any]] = None,
    sender_email_override: Optional[str] = None,
    sender_name_override: Optional[str] = None,
    upload_dir: Optional[Path] = None,
    db_path: Optional[Path] = None,
    settings: Optional[Settings] = None,
) -> Optional[DispatchRecordResponse]:
    """Send or log official complaint email (with photo + PDF), WhatsApp photo link, call dispute, or higher-authority notice."""
    cfg = settings or get_settings()
    conn = await get_connection(db_path)
    try:
        cur = await conn.execute("SELECT * FROM tickets WHERE ticket_id = ?", (ticket_id,))
        row = await cur.fetchone()
        if not row:
            return None

        ticket = row_to_ticket(row)
        target_email = recipient_email_override or ticket.venue_contact.official_email
        target_phone = recipient_phone_override or ticket.venue_contact.official_phone
        esc = resolve_escalation_channel(
            ticket.service_sector, ticket.venue_type, ticket.category
        )

        resolved_sender_email = (
            sender_email_override
            or (sender_session.get("email") if sender_session else None)
            or (cfg.smtp_from if cfg.smtp_host else None)
        )
        resolved_sender_name = (
            sender_name_override
            or (sender_session.get("name") if sender_session else None)
        )

        img_bytes, img_name, img_mime = (
            await resolve_ticket_attachment_async(ticket.photo_url, upload_dir)
            if attach_photo
            else (None, None, "image/jpeg")
        )
        public_photo_url = resolve_public_photo_url(ticket.photo_url, cfg.public_api_base_url)
        evidence_pdf_url = (
            f"{cfg.public_api_base_url}/api/tickets/{ticket_id}/evidence-pack.pdf"
            if cfg.public_api_base_url
            else f"/api/tickets/{ticket_id}/evidence-pack.pdf"
        )

        extra_attachments: List[Tuple[bytes, str, str]] = []
        if attach_pdf and channel in {"email", "all"}:
            try:
                existing_dispatches = await fetch_dispatches_for_ticket(ticket_id, db_path=db_path)
                pdf_bytes = build_ticket_evidence_pack_pdf(
                    ticket=ticket,
                    dispatches=existing_dispatches,
                    photo_bytes=img_bytes,
                )
                extra_attachments.append(
                    (pdf_bytes, f"{ticket_id}-evidence-pack.pdf", "application/pdf")
                )
            except Exception as exc:
                logger.warning("Could not attach Evidence Pack PDF: %s", exc)

        default_subject, default_body = format_complaint_email(
            ticket,
            custom_message=custom_message,
            sender_name=resolved_sender_name,
            sender_email=resolved_sender_email,
            attachment_name=img_name,
        )
        subject = (custom_subject or "").strip() or default_subject
        body = (custom_body or "").strip() or default_body
        html_body = format_complaint_email_html(
            ticket=ticket,
            subject=subject,
            body_text=body,
            public_photo_url=public_photo_url,
            sender_name=resolved_sender_name,
            sender_email=resolved_sender_email,
        )

        mailto_link = build_mailto_link(target_email, subject, body)
        tel_link = build_tel_link(target_phone)
        whatsapp_link = build_whatsapp_link(
            target_phone, ticket, public_photo_url, evidence_pdf_url
        )

        delivery_status = "logged_offline"
        if channel == "escalate":
            delivery_status = "escalated"
        elif channel == "call":
            delivery_status = "call_dispute_logged"
        elif channel == "whatsapp":
            delivery_status = "whatsapp_link_ready"
        elif channel in {"email", "all"} and target_email:
            # 1) User's own SMTP credentials if supplied on login
            # 2) Official Resend SDK (RESEND_API_KEY) for live cloud SaaS HTML email dispatch with photo + PDF
            # 3) Server SMTP when enabled (SMTP_HOST + DEMO_MODE=false)
            # 4) Safe offline dispatch log fallback
            user_smtp_host = sender_session.get("smtp_host") if sender_session else None
            user_smtp_pass = sender_session.get("smtp_password") if sender_session else None
            user_smtp_port = int(sender_session.get("smtp_port") or 587) if sender_session else 587
            user_smtp_tls = bool(sender_session.get("smtp_use_tls", 1)) if sender_session else True

            if user_smtp_host and user_smtp_pass and resolved_sender_email:
                from_hdr = (
                    f"{resolved_sender_name} <{resolved_sender_email}>"
                    if resolved_sender_name
                    else resolved_sender_email
                )
                try:
                    await asyncio.to_thread(
                        _send_smtp_sync,
                        user_smtp_host,
                        user_smtp_port,
                        resolved_sender_email,
                        user_smtp_pass,
                        user_smtp_tls,
                        from_hdr,
                        target_email,
                        subject,
                        body,
                        resolved_sender_email,
                        img_bytes,
                        img_name,
                        img_mime,
                        extra_attachments,
                    )
                    delivery_status = "sent_smtp"
                except Exception as exc:
                    logger.warning("User SMTP send failed (%s); checking Resend/fallback.", exc)

            if delivery_status != "sent_smtp" and cfg.resend_api_key:
                try:
                    await asyncio.to_thread(
                        _send_resend_sync,
                        cfg.resend_api_key,
                        cfg.resend_from_email,
                        target_email,
                        subject,
                        body,
                        html_body,
                        resolved_sender_email,
                        img_bytes,
                        img_name,
                        img_mime,
                        extra_attachments,
                    )
                    delivery_status = "sent_resend"
                except Exception as exc:
                    logger.warning("Resend SDK send failed (%s); falling back to SMTP/offline log.", exc)

            if delivery_status not in {"sent_smtp", "sent_resend"} and cfg.smtp_host and not cfg.demo_mode:
                from_hdr = (
                    f"{resolved_sender_name} via EcoResolve <{cfg.smtp_from}>"
                    if resolved_sender_name
                    else cfg.smtp_from
                )
                try:
                    await asyncio.to_thread(
                        _send_smtp_sync,
                        cfg.smtp_host,
                        cfg.smtp_port,
                        cfg.smtp_user or None,
                        cfg.smtp_pass or None,
                        cfg.smtp_use_tls,
                        from_hdr,
                        target_email,
                        subject,
                        body,
                        resolved_sender_email,
                        img_bytes,
                        img_name,
                        img_mime,
                        extra_attachments,
                    )
                    delivery_status = "sent_smtp"
                except Exception as exc:
                    logger.warning("Server SMTP send failed (%s); logged offline.", exc)
                    delivery_status = "logged_offline"

        now_iso = now_ist_iso()
        dispatch_id = f"DSP-{ticket_id}-{uuid.uuid4().hex[:6].upper()}"

        await conn.execute(
            """
            INSERT INTO dispatches (
                dispatch_id, ticket_id, channel, delivery_status,
                recipient_email, recipient_phone, sender_email,
                attachment_name, has_attachment,
                subject, body_text, mailto_link, tel_link, whatsapp_link,
                escalation_portal, escalation_url, escalation_helpline, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                dispatch_id,
                ticket_id,
                channel,
                delivery_status,
                target_email,
                target_phone,
                resolved_sender_email,
                img_name or (f"{ticket_id}-evidence-pack.pdf" if extra_attachments else None),
                1 if (img_bytes or extra_attachments) else 0,
                subject,
                body,
                mailto_link,
                tel_link,
                whatsapp_link,
                esc["escalation_portal"],
                esc["escalation_url"],
                esc["helpline"],
                now_iso,
            ),
        )

        timeline = json.loads(row["timeline_json"] or "[]")
        new_status = row["status"]
        new_breached = row["is_breached"]
        new_esc_level = row["escalation_level"]

        if channel == "escalate":
            new_status = "Escalated"
            new_breached = 1
            new_esc_level = int(row["escalation_level"]) + 1
            timeline.append(
                {
                    "stage": "Escalated",
                    "timestamp": now_iso,
                    "actor": resolved_sender_name or "Higher Authority Forwarder",
                    "note": f"Sent to {esc['escalation_portal']} ({esc['helpline']}).",
                }
            )
            notif_type = "escalation"
            notif_title = f"Sent {ticket_id} to {esc['escalation_portal']}"
            notif_msg = f"Higher-authority report logged for {ticket.location.venue_name}."
        elif channel == "whatsapp":
            if new_status in ("Reported", "Contact Resolved"):
                new_status = "Dispatched"
            timeline.append(
                {
                    "stage": "Dispatched",
                    "timestamp": now_iso,
                    "actor": resolved_sender_name or "EcoResolve Alert Sender",
                    "note": f"WhatsApp evidence link prepared for {target_phone or ticket.location.venue_name}.",
                }
            )
            notif_type = "dispatch"
            notif_title = f"WhatsApp Alert Prepared ({ticket_id})"
            notif_msg = f"WhatsApp photo & evidence link prepared for {target_phone or ticket.location.venue_name}."
        elif channel == "call":
            if new_status in ("Reported", "Contact Resolved"):
                new_status = "Dispatched"
            timeline.append(
                {
                    "stage": "Dispatched",
                    "timestamp": now_iso,
                    "actor": resolved_sender_name or "EcoResolve Dispute Log",
                    "note": f"Call dispute logged for {target_phone or ticket.location.venue_name}: {custom_message or 'Called owner regarding repair'}",
                }
            )
            notif_type = "dispatch"
            notif_title = f"Call Dispute Logged ({ticket_id})"
            notif_msg = f"Recorded phone call dispute attempt to {target_phone or ticket.location.venue_name}."
        else:
            if new_status in ("Reported", "Contact Resolved"):
                new_status = "Dispatched"
            sender_tag = f" from {resolved_sender_email}" if resolved_sender_email else ""
            attach_tag = f" with photo ({img_name})" if img_bytes and img_name else ""
            timeline.append(
                {
                    "stage": "Dispatched",
                    "timestamp": now_iso,
                    "actor": resolved_sender_name or "EcoResolve Alert Sender",
                    "note": f"Complaint sent via {channel}{sender_tag}{attach_tag} to {target_email or target_phone}.",
                }
            )
            notif_type = "dispatch"
            notif_title = f"Complaint Notice Sent ({ticket_id})"
            notif_msg = f"Notice{attach_tag} sent to {target_email or ticket.location.venue_name}."

        await conn.execute(
            """
            UPDATE tickets
            SET email_dispatched = 1,
                dispatch_timestamp = ?,
                dispatch_count = dispatch_count + 1,
                mailto_link = ?,
                tel_link = ?,
                status = ?,
                is_breached = ?,
                escalation_level = ?,
                timeline_json = ?,
                updated_at = ?
            WHERE ticket_id = ?
            """,
            (
                now_iso,
                mailto_link,
                tel_link,
                new_status,
                new_breached,
                new_esc_level,
                json.dumps(timeline),
                now_iso,
                ticket_id,
            ),
        )

        await create_notification(
            conn,
            ticket_id=ticket_id,
            service_sector=ticket.service_sector,
            notif_type=notif_type,
            title=notif_title,
            message=notif_msg,
            created_at=now_iso,
        )
        await conn.commit()

        return DispatchRecordResponse(
            dispatch_id=dispatch_id,
            ticket_id=ticket_id,
            channel=channel,
            delivery_status=delivery_status,
            recipient_email=target_email,
            recipient_phone=target_phone,
            sender_email=resolved_sender_email,
            attachment_name=img_name or (f"{ticket_id}-evidence-pack.pdf" if extra_attachments else None),
            has_attachment=bool(img_bytes or extra_attachments),
            subject=subject,
            body_text=body,
            mailto_link=mailto_link,
            tel_link=tel_link,
            whatsapp_link=whatsapp_link,
            evidence_pack_pdf_url=evidence_pdf_url,
            escalation_portal=esc["escalation_portal"],
            escalation_url=esc["escalation_url"],
            escalation_helpline=esc["helpline"],
            timestamp=now_iso,
        )
    finally:
        await conn.close()
