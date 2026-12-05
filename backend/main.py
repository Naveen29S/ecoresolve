"""FastAPI application entrypoint for EcoResolve."""

from __future__ import annotations

import base64
import json
import sys
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from config import get_settings, resolve_escalation_channel
from db.database import (
    create_notification,
    fetch_dispatches_for_ticket,
    fetch_notifications,
    fetch_reports_for_ticket,
    fetch_ticket_by_id,
    fetch_tickets,
    get_connection,
    init_db,
    insert_report_row,
    insert_ticket_row,
    is_postgres_active,
    next_ticket_id,
    now_ist_iso,
)
from schemas import (
    AnalyticsResponse,
    AuthSessionResponse,
    ClaimVenueRequest,
    ClaimedVenueInfo,
    DispatchActionRequest,
    DispatchRecordResponse,
    EmailDraftRequest,
    EmailDraftResponse,
    ExtractContactRequest,
    ExtractContactResponse,
    GeolocateResponse,
    IssueCreatePayload,
    IssueCreateResponse,
    LoginRequest,
    NotificationListResponse,
    PgDirectoryCreateRequest,
    PgDirectoryEntry,
    PgListResponse,
    PlaceResolveResponse,
    TicketDetailResponse,
    TicketListResponse,
    TicketResponse,
    TicketStatusUpdateRequest,
    UserProfileResponse,
    VenueShieldResponse,
)
from services.ai_triage import analyze_issue_multimodal
from services.analytics_service import get_analytics
from services.auth_service import (
    create_login_session,
    delete_session,
    get_session_by_token,
    session_to_public_response,
    upsert_user_profile,
)
from services.complaint_dispatcher import (
    build_dispatch_links,
    build_mailto_link,
    build_tel_link,
    dispatch_ticket_complaint,
    draft_complaint_email_with_ai,
    format_complaint_email,
    resolve_ticket_attachment_async,
)
from services.duplicate_merger import try_merge_duplicate
from services.pdf_report_service import (
    build_naac_green_audit_pdf,
    build_ticket_evidence_pack_pdf,
)
from services.pg_directory_service import (
    create_pg_entry,
    extract_contacts_from_url,
    list_pgs,
)
from services.places_contact_resolver import geolocate_current_device, resolve_place
from services.sla_engine import (
    compute_sla_deadline,
    evaluate_sla_breaches,
    update_ticket_status,
)
from services.storage_service import upload_evidence_bytes
from services.venue_shield_service import claim_private_venue, get_venue_shield_overview


def create_app(
    db_path: Optional[Path] = None,
    upload_dir: Optional[Path] = None,
) -> FastAPI:
    """Create and configure the EcoResolve FastAPI application."""
    settings = get_settings()
    resolved_upload_dir = upload_dir or settings.upload_dir
    resolved_upload_dir.mkdir(parents=True, exist_ok=True)

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        application.state.upload_dir.mkdir(parents=True, exist_ok=True)
        await init_db(application.state.db_path)
        yield

    app = FastAPI(
        title="EcoResolve Dual-Sector Issue Resolution API",
        version="1.0.0",
        description="Public & Private issue reporting, Google Maps official contact lookup, AI triage, duplicate merging, and SLA escalation.",
        lifespan=lifespan,
    )
    app.state.db_path = db_path
    app.state.upload_dir = resolved_upload_dir

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(
            dict.fromkeys(
                settings.cors_origins
                + [
                    "http://localhost:3000",
                    "http://127.0.0.1:3000",
                    "http://localhost:3001",
                    "http://127.0.0.1:3001",
                ]
            )
        ),
        allow_origin_regex=r"^https://([a-zA-Z0-9-]+\.)*(vercel\.app|onrender\.com)$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        return JSONResponse(
            status_code=500,
            content={"detail": f"Server error: {str(exc)[:220]}"},
        )

    app.mount("/uploads", StaticFiles(directory=str(resolved_upload_dir)), name="uploads")

    @app.get("/api/health")
    async def health_check():
        tickets = await fetch_tickets(db_path=app.state.db_path, sector="all")
        cfg = get_settings()
        return {
            "status": "ok",
            "demo_mode": cfg.demo_mode,
            "database_backend": "postgresql" if is_postgres_active(app.state.db_path) else "sqlite",
            "storage_backend": (
                "supabase" if (cfg.supabase_url and cfg.supabase_service_key) else "local"
            ),
            "email_backend": "resend" if cfg.resend_api_key else ("smtp" if cfg.smtp_host else "log"),
            "google_maps_configured": bool(cfg.google_maps_api_key),
            "gemini_configured": bool(cfg.gemini_api_key),
            "total_tickets": len(tickets),
        }

    @app.post("/api/auth/login", response_model=AuthSessionResponse)
    async def login_endpoint(payload: LoginRequest):
        try:
            return await create_login_session(payload, db_path=app.state.db_path)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.get("/api/auth/me", response_model=AuthSessionResponse)
    async def auth_me_endpoint(
        authorization: Optional[str] = Header(default=None),
        x_ecoresolve_token: Optional[str] = Header(default=None),
    ):
        session = await get_session_by_token(
            authorization or x_ecoresolve_token, db_path=app.state.db_path
        )
        if not session:
            raise HTTPException(status_code=401, detail="Not signed in.")
        return session_to_public_response(session)

    @app.post("/api/auth/logout")
    async def logout_endpoint(
        authorization: Optional[str] = Header(default=None),
        x_ecoresolve_token: Optional[str] = Header(default=None),
    ):
        await delete_session(authorization or x_ecoresolve_token, db_path=app.state.db_path)
        return {"status": "ok"}

    @app.get("/api/places/resolve", response_model=PlaceResolveResponse)
    async def resolve_place_endpoint(
        query: Optional[str] = Query(default=None),
        lat: Optional[float] = Query(default=None),
        lng: Optional[float] = Query(default=None),
        place_id: Optional[str] = Query(default=None),
        bypass_cache: bool = Query(default=False),
    ):
        if not query and not place_id and (lat is None or lng is None):
            raise HTTPException(
                status_code=400,
                detail="Provide at least 'query', 'place_id', or both 'lat' and 'lng'.",
            )
        return await resolve_place(
            query=query,
            lat=lat,
            lng=lng,
            place_id=place_id,
            db_path=app.state.db_path,
            bypass_cache=bypass_cache,
        )

    @app.post("/api/places/geolocate", response_model=GeolocateResponse)
    async def geolocate_endpoint():
        try:
            data = await geolocate_current_device()
            return GeolocateResponse(**data)
        except RuntimeError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc

    @app.post("/api/issues", response_model=IssueCreateResponse, status_code=201)
    async def create_issue_endpoint(request: Request):
        auth_header = request.headers.get("authorization") or request.headers.get("x-ecoresolve-token")
        sender_session = await get_session_by_token(auth_header, db_path=app.state.db_path)
        content_type = request.headers.get("content-type", "").lower()
        image_bytes: Optional[bytes] = None
        image_mime = "image/jpeg"
        image_filename: Optional[str] = None
        audio_bytes: Optional[bytes] = None
        audio_mime = "audio/mp3"

        if "multipart/form-data" in content_type:
            form = await request.form()
            photo_file = form.get("photo")
            if photo_file is not None and hasattr(photo_file, "read"):
                raw = await photo_file.read()
                if raw:
                    image_bytes = raw
                    image_filename = getattr(photo_file, "filename", "photo.jpg")
                    image_mime = getattr(photo_file, "content_type", None) or "image/jpeg"
                    saved_photo_url, _ = await upload_evidence_bytes(
                        raw,
                        prefix="issue",
                        filename_hint=image_filename,
                        content_type=image_mime,
                        upload_dir=app.state.upload_dir,
                    )
                else:
                    saved_photo_url = None
            else:
                saved_photo_url = form.get("photo_url") or None

            voice_file = form.get("voice") or form.get("audio")
            if voice_file is not None and hasattr(voice_file, "read"):
                araw = await voice_file.read()
                if araw:
                    audio_bytes = araw
                    audio_mime = getattr(voice_file, "content_type", None) or "audio/mp3"
                    await upload_evidence_bytes(
                        araw,
                        prefix="voice",
                        filename_hint=getattr(voice_file, "filename", "voice.webm"),
                        content_type=audio_mime,
                        upload_dir=app.state.upload_dir,
                    )

            def _opt_float(val: object) -> Optional[float]:
                if val is None or val == "":
                    return None
                return float(str(val))

            def _opt_bool(val: object, default: bool = True) -> bool:
                if val is None or val == "":
                    return default
                return str(val).strip().lower() in {"1", "true", "yes", "on"}

            payload = IssueCreatePayload(
                description=str(form.get("description") or ""),
                query=str(form.get("query")) if form.get("query") else None,
                place_id=str(form.get("place_id")) if form.get("place_id") else None,
                venue_name=str(form.get("venue_name")) if form.get("venue_name") else None,
                formatted_address=str(form.get("formatted_address")) if form.get("formatted_address") else None,
                lat=_opt_float(form.get("lat")),
                lng=_opt_float(form.get("lng")),
                service_sector=str(form.get("service_sector")) if form.get("service_sector") in ("public", "private") else None,
                category=str(form.get("category")) if form.get("category") else None,
                reporter_name=str(form.get("reporter_name") or "Anonymous Reporter"),
                reporter_email=str(form.get("reporter_email")) if form.get("reporter_email") else None,
                voice_transcript=str(form.get("voice_transcript")) if form.get("voice_transcript") else None,
                photo_url=saved_photo_url,
                auto_dispatch=_opt_bool(form.get("auto_dispatch"), True),
            )
        else:
            body = await request.json()
            payload = IssueCreatePayload.model_validate(body)
            if payload.photo_base64 and not payload.photo_url:
                raw_b64 = payload.photo_base64.split(",", 1)[-1]
                try:
                    image_bytes = base64.b64decode(raw_b64)
                    payload.photo_url, _ = await upload_evidence_bytes(
                        image_bytes,
                        prefix="issue",
                        filename_hint="upload.jpg",
                        content_type="image/jpeg",
                        upload_dir=app.state.upload_dir,
                    )
                except Exception:
                    image_bytes = None

        lookup_query = payload.query or payload.venue_name
        place_ctx: Optional[PlaceResolveResponse] = None
        if lookup_query or payload.place_id or (payload.lat is not None and payload.lng is not None):
            place_ctx = await resolve_place(
                query=lookup_query,
                lat=payload.lat,
                lng=payload.lng,
                place_id=payload.place_id,
                db_path=app.state.db_path,
            )

        triage = await analyze_issue_multimodal(
            description=payload.description,
            voice_transcript=payload.voice_transcript,
            image_bytes=image_bytes,
            image_mime_type=image_mime,
            image_filename=image_filename,
            audio_bytes=audio_bytes,
            audio_mime_type=audio_mime,
            place_context=place_ctx,
            override_sector=payload.service_sector,
            override_category=payload.category,
        )

        r_place_id = place_ctx.place_id if place_ctx else (payload.place_id or "ChIJ_custom_location")
        r_venue = place_ctx.venue_name if place_ctx else (payload.venue_name or "Reported Campus / Civic Zone")
        r_addr = place_ctx.formatted_address if place_ctx else (payload.formatted_address or "Chennai, Tamil Nadu")
        r_lat = payload.lat if payload.lat is not None else (place_ctx.lat if place_ctx else 13.0067)
        r_lng = payload.lng if payload.lng is not None else (place_ctx.lng if place_ctx else 80.2206)

        merged_ticket, is_merged, merge_reason = await try_merge_duplicate(
            place_id=r_place_id,
            venue_name=r_venue,
            category=triage.category,
            title=triage.title,
            description=payload.description or triage.summary,
            lat=r_lat,
            lng=r_lng,
            reporter_name=payload.reporter_name,
            photo_url=payload.photo_url,
            voice_transcript=triage.voice_transcript,
            db_path=app.state.db_path,
        )

        if merged_ticket:
            return IssueCreateResponse(
                ticket=merged_ticket,
                is_duplicate_merged=True,
                merge_reason=merge_reason,
                ai_triage=triage,
                dispatch_links=build_dispatch_links(merged_ticket),
            )

        # Create a brand new Master Ticket
        now_iso = now_ist_iso()
        deadline_iso = compute_sla_deadline(now_iso, triage.priority)
        esc = resolve_escalation_channel(triage.service_sector, triage.venue_type, triage.category)

        official_phone = place_ctx.venue_contact.official_phone if place_ctx else None
        additional_phones_json = (
            json.dumps([p.model_dump() for p in place_ctx.venue_contact.additional_phones])
            if place_ctx
            else "[]"
        )
        official_email = place_ctx.venue_contact.official_email if place_ctx else None
        website_uri = place_ctx.venue_contact.website_uri if place_ctx else None
        contact_source = place_ctx.venue_contact.contact_source if place_ctx else "manual_input"
        ward_name = place_ctx.venue_contact.ward_name if place_ctx else None
        resolved_reporter_email = (
            (sender_session.get("email") if sender_session else None)
            or (payload.reporter_email.strip().lower() if payload.reporter_email else None)
        )

        conn = await get_connection(app.state.db_path)
        try:
            ticket_id = await next_ticket_id(conn)
            timeline = [
                {
                    "stage": "Reported",
                    "timestamp": now_iso,
                    "actor": payload.reporter_name,
                    "note": f"AI Triage ({triage.triage_mode}) classified as {triage.service_sector.upper()} / {triage.category}.",
                },
                {
                    "stage": "Contact Resolved",
                    "timestamp": now_iso,
                    "actor": "Places & Contact Resolver",
                    "note": f"Resolved contact: {official_email or 'N/A'} ({official_phone or 'N/A'}) via {contact_source}.",
                },
            ]
            ai_analysis = {
                "confidence": triage.confidence,
                "safety_risk": triage.safety_risk,
                "triage_mode": triage.triage_mode,
                "bounding_boxes": [b.model_dump() for b in triage.bounding_boxes],
            }

            initial_status = "Contact Resolved" if (official_email or official_phone) else "Reported"
            rec = {
                "ticket_id": ticket_id,
                "service_sector": triage.service_sector,
                "venue_type": triage.venue_type,
                "title": triage.title,
                "description": payload.description or triage.summary,
                "category": triage.category,
                "assigned_authority": triage.assigned_authority,
                "priority": triage.priority,
                "priority_score": triage.priority_score,
                "status": initial_status,
                "place_id": r_place_id,
                "venue_name": r_venue,
                "formatted_address": r_addr,
                "lat": r_lat,
                "lng": r_lng,
                "official_phone": official_phone,
                "additional_phones_json": additional_phones_json,
                "official_email": official_email,
                "website_uri": website_uri,
                "contact_source": contact_source,
                "ward_name": ward_name,
                "email_dispatched": 0,
                "dispatch_timestamp": None,
                "escalation_portal": esc["escalation_portal"],
                "escalation_url": esc["escalation_url"],
                "escalation_helpline": esc["helpline"],
                "mailto_link": None,
                "tel_link": build_tel_link(official_phone),
                "dispatch_count": 0,
                "is_merged": 0,
                "merged_report_count": 1,
                "master_ticket_id": ticket_id,
                "resource_type": triage.resource_type,
                "estimated_waste_per_hour": triage.estimated_waste_per_hour,
                "eco_unit": triage.eco_unit,
                "total_saved_estimate": 0.0,
                "deadline_iso": deadline_iso,
                "is_breached": 0,
                "escalation_level": 0,
                "photo_url": payload.photo_url,
                "proof_photo_url": None,
                "voice_transcript": triage.voice_transcript,
                "reporter_email": resolved_reporter_email,
                "ai_analysis_json": json.dumps(ai_analysis),
                "timeline_json": json.dumps(timeline),
                "created_at": now_iso,
                "updated_at": now_iso,
                "resolved_at": None,
            }
            await insert_ticket_row(conn, rec)
            await insert_report_row(
                conn,
                master_ticket_id=ticket_id,
                reporter_name=payload.reporter_name,
                description=payload.description or triage.summary,
                place_id=r_place_id,
                lat=r_lat,
                lng=r_lng,
                photo_url=payload.photo_url,
                voice_transcript=triage.voice_transcript,
                created_at=now_iso,
            )
            await create_notification(
                conn,
                ticket_id=ticket_id,
                service_sector=triage.service_sector,
                notif_type="triage",
                title=f"New {triage.service_sector.upper()} Ticket {ticket_id}",
                message=f"{triage.priority} {triage.category} logged at {r_venue}.",
                created_at=now_iso,
            )
            await conn.commit()
        finally:
            await conn.close()

        if payload.auto_dispatch:
            await dispatch_ticket_complaint(
                ticket_id=ticket_id,
                channel="email",
                attach_photo=True,
                sender_session=sender_session,
                sender_name_override=payload.reporter_name if not sender_session else None,
                upload_dir=app.state.upload_dir,
                db_path=app.state.db_path,
            )

        created_ticket = await fetch_ticket_by_id(ticket_id, db_path=app.state.db_path)
        assert created_ticket is not None
        subject, body = format_complaint_email(created_ticket)
        if not created_ticket.dispatch.mailto_link:
            created_ticket.dispatch.mailto_link = build_mailto_link(
                created_ticket.venue_contact.official_email, subject, body
            )

        return IssueCreateResponse(
            ticket=created_ticket,
            is_duplicate_merged=False,
            merge_reason=None,
            ai_triage=triage,
            dispatch_links=build_dispatch_links(created_ticket),
        )

    @app.get("/api/tickets", response_model=TicketListResponse)
    async def list_tickets_endpoint(
        sector: str = Query(default="all"),
        status: Optional[str] = Query(default=None),
        category: Optional[str] = Query(default=None),
        priority: Optional[str] = Query(default=None),
        search: Optional[str] = Query(default=None),
        reporter_email: Optional[str] = Query(default=None),
        mine: bool = Query(default=False),
        authorization: Optional[str] = Header(default=None),
        x_ecoresolve_token: Optional[str] = Header(default=None),
    ):
        if sector not in {"all", "public", "private"}:
            raise HTTPException(status_code=400, detail="sector must be all, public, or private.")
        filter_email = reporter_email
        if mine and not filter_email:
            session = await get_session_by_token(
                authorization or x_ecoresolve_token, db_path=app.state.db_path
            )
            if session:
                filter_email = session["email"]
        await evaluate_sla_breaches(app.state.db_path)
        tickets = await fetch_tickets(
            db_path=app.state.db_path,
            sector=sector,
            status=status,
            category=category,
            priority=priority,
            search=search,
            reporter_email=filter_email,
        )
        return TicketListResponse(tickets=tickets, total=len(tickets), sector=sector)

    @app.get("/api/tickets/{ticket_id}", response_model=TicketDetailResponse)
    async def get_ticket_detail_endpoint(ticket_id: str):
        await evaluate_sla_breaches(app.state.db_path)
        ticket = await fetch_ticket_by_id(ticket_id, db_path=app.state.db_path)
        if not ticket:
            raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found.")
        dispatches = await fetch_dispatches_for_ticket(ticket_id, db_path=app.state.db_path)
        reports = await fetch_reports_for_ticket(ticket_id, db_path=app.state.db_path)
        return TicketDetailResponse(ticket=ticket, dispatches=dispatches, reports=reports)

    @app.post("/api/tickets/{ticket_id}/attach-photo", response_model=TicketResponse)
    async def attach_ticket_photo_endpoint(ticket_id: str, request: Request):
        ticket = await fetch_ticket_by_id(ticket_id, db_path=app.state.db_path)
        if not ticket:
            raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found.")
        form = await request.form()
        photo_file = form.get("photo")
        if photo_file is None or not hasattr(photo_file, "read"):
            raise HTTPException(status_code=400, detail="Provide a photo file in 'photo'.")
        raw = await photo_file.read()
        if not raw:
            raise HTTPException(status_code=400, detail="Uploaded photo is empty.")
        photo_url, _ = await upload_evidence_bytes(
            raw,
            prefix=f"evidence_{ticket_id.lower()}",
            filename_hint=getattr(photo_file, "filename", "complaint_photo.jpg"),
            content_type=getattr(photo_file, "content_type", None) or "image/jpeg",
            upload_dir=app.state.upload_dir,
        )
        conn = await get_connection(app.state.db_path)
        try:
            now_iso = now_ist_iso()
            await conn.execute(
                "UPDATE tickets SET photo_url = ?, updated_at = ? WHERE ticket_id = ?",
                (photo_url, now_iso, ticket_id),
            )
            await conn.commit()
        finally:
            await conn.close()
        updated = await fetch_ticket_by_id(ticket_id, db_path=app.state.db_path)
        assert updated is not None
        return updated

    @app.post("/api/tickets/{ticket_id}/draft-email", response_model=EmailDraftResponse)
    async def draft_ticket_email_endpoint(
        ticket_id: str,
        payload: Optional[EmailDraftRequest] = None,
        authorization: Optional[str] = Header(default=None),
        x_ecoresolve_token: Optional[str] = Header(default=None),
    ):
        ticket = await fetch_ticket_by_id(ticket_id, db_path=app.state.db_path)
        if not ticket:
            raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found.")
        req = payload or EmailDraftRequest()
        session = await get_session_by_token(
            authorization or x_ecoresolve_token, db_path=app.state.db_path
        )
        return await draft_complaint_email_with_ai(
            ticket=ticket,
            tone=req.tone,
            custom_note=req.custom_note,
            attach_photo=req.attach_photo,
            sender_email=session["email"] if session else None,
            sender_name=session["name"] if session else None,
            upload_dir=app.state.upload_dir,
        )

    @app.post("/api/tickets/{ticket_id}/dispatch", response_model=DispatchRecordResponse)
    async def dispatch_ticket_endpoint(
        ticket_id: str,
        payload: Optional[DispatchActionRequest] = None,
        authorization: Optional[str] = Header(default=None),
        x_ecoresolve_token: Optional[str] = Header(default=None),
    ):
        req = payload or DispatchActionRequest()
        session = await get_session_by_token(
            authorization or x_ecoresolve_token, db_path=app.state.db_path
        )
        result = await dispatch_ticket_complaint(
            ticket_id=ticket_id,
            channel=req.channel,
            custom_message=req.custom_message,
            custom_subject=req.custom_subject,
            custom_body=req.custom_body,
            recipient_email_override=req.recipient_email,
            recipient_phone_override=req.recipient_phone,
            attach_photo=req.attach_photo,
            attach_pdf=req.attach_pdf,
            sender_session=session,
            sender_email_override=req.sender_email,
            sender_name_override=req.sender_name,
            upload_dir=app.state.upload_dir,
            db_path=app.state.db_path,
        )
        if not result:
            raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found.")
        return result

    @app.get("/api/tickets/{ticket_id}/evidence-pack.pdf")
    async def export_ticket_evidence_pack_pdf_endpoint(ticket_id: str):
        ticket = await fetch_ticket_by_id(ticket_id, db_path=app.state.db_path)
        if not ticket:
            raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found.")
        dispatches = await fetch_dispatches_for_ticket(ticket_id, db_path=app.state.db_path)
        img_bytes, _, _ = await resolve_ticket_attachment_async(
            ticket.photo_url, upload_dir=app.state.upload_dir
        )
        pdf_bytes = build_ticket_evidence_pack_pdf(
            ticket=ticket,
            dispatches=dispatches,
            photo_bytes=img_bytes,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{ticket_id.lower()}-evidence-pack.pdf"'
            },
        )

    @app.get("/api/pgs", response_model=PgListResponse)
    async def list_pgs_endpoint(q: Optional[str] = Query(default=None)):
        return await list_pgs(q=q, db_path=app.state.db_path)

    @app.post("/api/pgs", response_model=PgDirectoryEntry, status_code=201)
    async def create_pg_endpoint(
        payload: PgDirectoryCreateRequest,
        authorization: Optional[str] = Header(default=None),
        x_ecoresolve_token: Optional[str] = Header(default=None),
    ):
        if not payload.pg_name.strip():
            raise HTTPException(status_code=400, detail="pg_name is required.")
        if not payload.address.strip():
            raise HTTPException(status_code=400, detail="address is required.")
        session = await get_session_by_token(
            authorization or x_ecoresolve_token, db_path=app.state.db_path
        )
        return await create_pg_entry(
            payload=payload,
            created_by=session["email"] if session else None,
            db_path=app.state.db_path,
        )

    @app.post("/api/pgs/extract-contact", response_model=ExtractContactResponse)
    async def extract_pg_contact_endpoint(payload: ExtractContactRequest):
        if not payload.url.strip():
            raise HTTPException(status_code=400, detail="url is required.")
        return await extract_contacts_from_url(payload.url)

    @app.post("/api/auth/profile", response_model=UserProfileResponse)
    async def sync_user_profile_endpoint(
        request: Request,
        authorization: Optional[str] = Header(default=None),
        x_ecoresolve_token: Optional[str] = Header(default=None),
    ):
        body = await request.json()
        session = await get_session_by_token(
            authorization or x_ecoresolve_token, db_path=app.state.db_path
        )
        email = str(body.get("email") or (session["email"] if session else "")).strip()
        if not email:
            raise HTTPException(status_code=400, detail="email or active token is required.")
        user_id = str(body.get("id") or (session.get("id") if session else "") or uuid.uuid4().hex)
        return await upsert_user_profile(
            user_id=user_id,
            email=email,
            full_name=str(body.get("full_name") or (session["name"] if session else "")),
            role=str(body.get("role") or (session["role"] if session else "Citizen / Student")),
            phone=str(body.get("phone") or ""),
            db_path=app.state.db_path,
        )

    @app.patch("/api/tickets/{ticket_id}/status", response_model=TicketResponse)
    async def update_ticket_status_endpoint(ticket_id: str, request: Request):
        content_type = request.headers.get("content-type", "").lower()
        if "multipart/form-data" in content_type:
            form = await request.form()
            proof_url = str(form.get("proof_photo_url")) if form.get("proof_photo_url") else None
            proof_file = form.get("proof_photo")
            if proof_file is not None and hasattr(proof_file, "read"):
                raw = await proof_file.read()
                if raw:
                    proof_url, _ = await upload_evidence_bytes(
                        raw,
                        prefix=f"proof_{ticket_id.lower()}",
                        filename_hint=getattr(proof_file, "filename", "proof.jpg"),
                        content_type=getattr(proof_file, "content_type", None) or "image/jpeg",
                        upload_dir=app.state.upload_dir,
                    )
            payload = TicketStatusUpdateRequest(
                status=str(form.get("status")),
                note=str(form.get("note")) if form.get("note") else None,
                actor=str(form.get("actor") or "Maintenance Operations"),
                proof_photo_url=proof_url,
            )
        else:
            body = await request.json()
            payload = TicketStatusUpdateRequest.model_validate(body)

        updated = await update_ticket_status(ticket_id, payload, db_path=app.state.db_path)
        if not updated:
            raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found.")
        return updated

    @app.get("/api/venues/shield", response_model=VenueShieldResponse)
    async def get_venue_shield_endpoint():
        await evaluate_sla_breaches(app.state.db_path)
        return await get_venue_shield_overview(db_path=app.state.db_path)

    @app.post("/api/venues/claim", response_model=ClaimedVenueInfo, status_code=201)
    async def claim_venue_endpoint(payload: ClaimVenueRequest):
        if not payload.venue_name.strip():
            raise HTTPException(status_code=400, detail="venue_name is required.")
        if not payload.owner_email.strip():
            raise HTTPException(status_code=400, detail="owner_email is required.")
        return await claim_private_venue(payload, db_path=app.state.db_path)

    @app.get("/api/reports/naac-green-audit.pdf")
    async def export_naac_green_audit_pdf_endpoint(sector: str = Query(default="all")):
        if sector not in {"all", "public", "private"}:
            raise HTTPException(status_code=400, detail="sector must be all, public, or private.")
        await evaluate_sla_breaches(app.state.db_path)
        analytics = await get_analytics(sector=sector, db_path=app.state.db_path)
        tickets = await fetch_tickets(db_path=app.state.db_path, sector=sector)
        shield = await get_venue_shield_overview(db_path=app.state.db_path)
        pdf_bytes = build_naac_green_audit_pdf(
            analytics=analytics,
            tickets=tickets,
            protected_venues_count=shield.total_protected_venues,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": 'attachment; filename="ecoresolve-naac-green-audit.pdf"'
            },
        )

    @app.get("/api/analytics", response_model=AnalyticsResponse)
    async def analytics_endpoint(sector: str = Query(default="all")):
        if sector not in {"all", "public", "private"}:
            raise HTTPException(status_code=400, detail="sector must be all, public, or private.")
        await evaluate_sla_breaches(app.state.db_path)
        return await get_analytics(sector=sector, db_path=app.state.db_path)

    @app.get("/api/notifications", response_model=NotificationListResponse)
    async def notifications_endpoint(unread_only: bool = Query(default=False)):
        items = await fetch_notifications(db_path=app.state.db_path, unread_only=unread_only)
        unread_count = sum(1 for item in items if not item.is_read)
        if unread_only:
            all_items = await fetch_notifications(db_path=app.state.db_path, unread_only=False)
            unread_count = sum(1 for item in all_items if not item.is_read)
        return NotificationListResponse(notifications=items, unread_count=unread_count)

    @app.patch("/api/notifications/{notif_id}/read")
    async def mark_notification_read_endpoint(notif_id: str):
        conn = await get_connection(app.state.db_path)
        try:
            await conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notif_id,))
            await conn.commit()
            return {"status": "ok", "id": notif_id}
        finally:
            await conn.close()

    @app.post("/api/notifications/read-all")
    async def mark_all_notifications_read_endpoint():
        conn = await get_connection(app.state.db_path)
        try:
            await conn.execute("UPDATE notifications SET is_read = 1")
            await conn.commit()
            return {"status": "ok"}
        finally:
            await conn.close()

    return app


app = create_app()
