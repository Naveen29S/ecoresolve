"""End-to-end pytest suite for EcoResolve FastAPI backend."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import Settings  # noqa: E402
from main import create_app  # noqa: E402
from services.ai_triage import analyze_issue_multimodal  # noqa: E402
from services.places_contact_resolver import resolve_place  # noqa: E402


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_ecoresolve.db"
    upload_dir = tmp_path / "uploads"
    test_app = create_app(db_path=db_file, upload_dir=upload_dir)
    with TestClient(test_app) as test_client:
        yield test_client


def test_health_and_seeded_dual_sector_tickets(client: TestClient):
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["total_tickets"] == 12

    all_res = client.get("/api/tickets?sector=all")
    assert all_res.status_code == 200
    all_data = all_res.json()
    assert all_data["total"] == 12

    pub_res = client.get("/api/tickets?sector=public")
    priv_res = client.get("/api/tickets?sector=private")
    assert pub_res.status_code == 200
    assert priv_res.status_code == 200
    assert pub_res.json()["total"] == 6
    assert priv_res.json()["total"] == 6

    pub_types = {t["venue_type"] for t in pub_res.json()["tickets"]}
    priv_types = {t["venue_type"] for t in priv_res.json()["tickets"]}
    assert {"public_university", "public_subway", "public_road", "public_hospital"}.issubset(pub_types)
    assert {"private_campus", "private_hostel_pg", "shopping_mall", "restaurant", "party_hall", "supermarket"}.issubset(priv_types)

    # Verify ECO-2048 contract fields
    eco_2048 = next(t for t in priv_res.json()["tickets"] if t["ticket_id"] == "ECO-2048")
    assert eco_2048["venue_contact"]["official_email"] == "support@sunrisepg-demo.in"
    assert eco_2048["duplicate_cluster"]["merged_report_count"] == 7
    assert eco_2048["eco_impact"]["unit"] == "liters"
    assert eco_2048["dispatch"]["escalation_portal"] == "National Consumer Helpline (1915)"


def test_places_resolve_offline_public_and_private(client: TestClient):
    # Private PG lookup
    r_priv = client.get("/api/places/resolve", params={"query": "Sunrise Men's PG"})
    assert r_priv.status_code == 200
    priv = r_priv.json()
    assert priv["service_sector"] == "private"
    assert priv["venue_contact"]["official_phone"] == "+91 44 2234 5678"
    assert priv["venue_contact"]["official_email"] == "support@sunrisepg-demo.in"
    assert "consumerhelpline.gov.in" in priv["escalation_url"]

    # Public subway lookup
    r_pub = client.get("/api/places/resolve", params={"query": "Kathipara Subway"})
    assert r_pub.status_code == 200
    pub = r_pub.json()
    assert pub["service_sector"] == "public"
    assert pub["venue_contact"]["official_phone"] == "1913"
    assert "pgportal.gov.in" in pub["escalation_url"]

    # Nearby lookup via lat/lng only
    r_gps = client.get("/api/places/resolve", params={"lat": 13.0109, "lng": 80.2354})
    assert r_gps.status_code == 200
    assert r_gps.json()["service_sector"] == "public"

    # Missing parameters should return 400
    r_bad = client.get("/api/places/resolve")
    assert r_bad.status_code == 400


@pytest.mark.asyncio
async def test_places_api_new_and_website_email_parser(tmp_path: Path):
    db_file = tmp_path / "places_live.db"
    from db.database import init_db

    await init_db(db_file)
    captured_headers = {}

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "places.googleapis.com":
            captured_headers.update(dict(request.headers))
            return httpx.Response(
                200,
                json={
                    "places": [
                        {
                            "id": "ChIJ_live_coastal_cafe",
                            "displayName": {"text": "Coastal Spice Cafe"},
                            "formattedAddress": "18 Besant Nagar Beach Rd, Chennai 600090",
                            "primaryType": "restaurant",
                            "nationalPhoneNumber": "+91 44 2491 9988",
                            "websiteUri": "https://coastalcafe.example.org",
                            "location": {"latitude": 13.0002, "longitude": 80.2668},
                        }
                    ]
                },
            )
        if request.url.host == "coastalcafe.example.org":
            html = """
            <html><body>
              <h1>Contact Coastal Spice Cafe</h1>
              <a href="mailto:grievance@coastalcafe.example.org">Report Issue</a>
              <p>General desk: info@coastalcafe.example.org</p>
            </body></html>
            """
            return httpx.Response(200, text=html, headers={"content-type": "text/html"})
        return httpx.Response(404)

    transport = httpx.MockTransport(handler)
    cfg = Settings(
        demo_mode=False,
        google_maps_api_key="fake-maps-key",
        database_path=db_file,
    )
    async with httpx.AsyncClient(transport=transport) as mock_http:
        res = await resolve_place(
            query="Coastal Spice Cafe",
            db_path=db_file,
            settings=cfg,
            http_client=mock_http,
        )

    assert captured_headers.get("x-goog-api-key") == "fake-maps-key"
    field_mask = captured_headers.get("x-goog-fieldmask", "")
    for required_field in (
        "places.id",
        "places.displayName",
        "places.formattedAddress",
        "places.primaryType",
        "places.nationalPhoneNumber",
        "places.websiteUri",
    ):
        assert required_field in field_mask

    assert res.service_sector == "private"
    assert res.venue_type == "restaurant"
    assert res.venue_contact.official_phone == "+91 44 2491 9988"
    assert res.venue_contact.official_email == "grievance@coastalcafe.example.org"
    assert res.venue_contact.contact_source == "google_places_and_website_parser"
    assert "fssai.gov.in" in res.escalation_url

    # Second call should come from SQLite cache
    cached = await resolve_place(query="Coastal Spice Cafe", db_path=db_file, settings=cfg)
    assert cached.from_cache is True
    assert cached.venue_contact.official_email == "grievance@coastalcafe.example.org"


def test_create_issue_multipart_photo_duplicate_merge_and_dispatch(client: TestClient):
    # 1. Create new Private Hostel issue with uploaded photo
    fake_jpeg = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
    resp1 = client.post(
        "/api/issues",
        data={
            "description": "Leaking water pipe near GreenView Hostel floor 2 corridor",
            "query": "GreenView Ladies Hostel",
            "reporter_name": "Priya S",
            "auto_dispatch": "false",
        },
        files={"photo": ("pipe_leak.jpg", fake_jpeg, "image/jpeg")},
    )
    assert resp1.status_code == 201
    created = resp1.json()
    assert created["is_duplicate_merged"] is False
    ticket_id = created["ticket"]["ticket_id"]
    assert created["ticket"]["service_sector"] == "private"
    assert created["ticket"]["category"] == "Plumbing / Water"
    assert created["ticket"]["eco_impact"]["resource_type"] == "water"
    assert created["ticket"]["eco_impact"]["estimated_waste_per_hour"] > 0
    assert created["ticket"]["photo_url"].startswith("/uploads/")
    assert created["ticket"]["status"] == "Contact Resolved"

    # Verify uploaded photo is served via StaticFiles
    img_res = client.get(created["ticket"]["photo_url"])
    assert img_res.status_code == 200

    # 2. Dispatch complaint manually & inspect mailto/tel/escalation links
    dsp = client.post(
        f"/api/tickets/{ticket_id}/dispatch",
        json={"channel": "email", "custom_message": "Urgent student floor leak."},
    )
    assert dsp.status_code == 200
    dsp_data = dsp.json()
    assert dsp_data["recipient_email"] == "warden@greenviewpg-demo.in"
    assert dsp_data["mailto_link"].startswith("mailto:warden@greenviewpg-demo.in?subject=")
    assert dsp_data["tel_link"].startswith("tel:+914424473310")
    assert dsp_data["escalation_url"] == "https://consumerhelpline.gov.in/"
    assert dsp_data["delivery_status"] == "logged_offline"

    # 3. Submit duplicate report at the same venue & category -> should merge!
    resp2 = client.post(
        "/api/issues",
        json={
            "description": "Corridor water pipe leakage getting worse at GreenView Hostel",
            "query": "GreenView Ladies Hostel",
            "reporter_name": "Ananya R",
        },
    )
    assert resp2.status_code == 201
    merged = resp2.json()
    assert merged["is_duplicate_merged"] is True
    assert merged["ticket"]["ticket_id"] == ticket_id
    assert merged["ticket"]["duplicate_cluster"]["merged_report_count"] == 2
    assert merged["ticket"]["priority_score"] >= created["ticket"]["priority_score"]

    # Confirm total ticket count only grew by 1 (12 -> 13)
    list_res = client.get("/api/tickets?sector=all")
    assert list_res.json()["total"] == 13


def test_status_update_eco_savings_and_analytics_and_notifications(client: TestClient):
    # Resolve ECO-2048 (active 45L/hr leak, saved=315L) with proof photo upload
    before_analytics = client.get("/api/analytics?sector=all").json()
    before_water = before_analytics["kpis"]["water_saved_liters"]

    fake_proof = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
    patch_res = client.patch(
        "/api/tickets/ECO-2048/status",
        data={
            "status": "Resolved",
            "note": "Replaced float valve and sealed tank overflow pipe.",
            "actor": "Plumbing Technician Ravi",
        },
        files={"proof_photo": ("fixed_valve.jpg", fake_proof, "image/jpeg")},
    )
    assert patch_res.status_code == 200
    resolved = patch_res.json()
    assert resolved["status"] == "Resolved"
    assert resolved["proof_photo_url"].startswith("/uploads/")
    assert resolved["eco_impact"]["total_saved_estimate"] > 315.0

    # Verify ticket detail includes timeline, dispatches, and reports
    detail = client.get("/api/tickets/ECO-2048")
    assert detail.status_code == 200
    d_json = detail.json()
    assert len(d_json["reports"]) == 7
    assert len(d_json["dispatches"]) >= 1
    assert any(ev["stage"] == "Resolved" for ev in d_json["ticket"]["timeline"])

    # Analytics should reflect increased water savings
    after_analytics = client.get("/api/analytics?sector=all").json()
    assert after_analytics["kpis"]["water_saved_liters"] > before_water
    assert len(after_analytics["sector_breakdown"]) == 2
    assert len(after_analytics["recurring_faults"]) > 0
    assert len(after_analytics["department_scorecard"]) > 0
    assert len(after_analytics["hotspots"]) == 12
    assert len(after_analytics["eco_timeline"]) == 7

    # Sector-filtered analytics
    pub_analytics = client.get("/api/analytics?sector=public").json()
    assert pub_analytics["kpis"]["total_tickets"] == 6

    # Notifications endpoint + mark read
    notif_res = client.get("/api/notifications")
    assert notif_res.status_code == 200
    n_data = notif_res.json()
    assert n_data["unread_count"] >= 4
    first_id = n_data["notifications"][0]["id"]
    mark = client.patch(f"/api/notifications/{first_id}/read")
    assert mark.status_code == 200


@pytest.mark.asyncio
async def test_gemini_interactions_api_triage_mock():
    mock_payload = {
        "service_sector": "public",
        "venue_type": "public_subway",
        "category": "Roads / Infrastructure",
        "title": "Waterlogged Pedestrian Subway at Guindy",
        "summary": "Standing water blocking commuter subway stairs.",
        "priority": "Critical",
        "priority_score": 95,
        "safety_risk": "Electrocution & slip hazard",
        "resource_type": "water",
        "estimated_waste_per_hour": 110.0,
        "eco_unit": "liters",
        "voice_transcript": "Subway is flooded completely.",
        "bounding_boxes": [{"box_2d": [200, 150, 800, 850], "label": "Flooded walkway", "confidence": 0.96}],
    }

    captured_kwargs = {}

    class FakeInteractions:
        def create(self, **kwargs):
            captured_kwargs.update(kwargs)
            return SimpleNamespace(output_text=json.dumps(mock_payload))

    class FakeGenAIClient:
        def __init__(self, api_key=None):
            self.api_key = api_key
            self.interactions = FakeInteractions()

    cfg = Settings(demo_mode=False, gemini_api_key="fake-gemini-key", gemini_model="gemini-4-hydrogen")
    with patch("google.genai.Client", FakeGenAIClient):
        result = await analyze_issue_multimodal(
            description="Subway flooded near Guindy",
            image_bytes=b"fake-img",
            image_mime_type="image/jpeg",
            settings=cfg,
        )

    assert captured_kwargs["model"] == "gemini-4-hydrogen"
    assert captured_kwargs["response_format"]["mime_type"] == "application/json"
    assert any(item.get("type") == "image" for item in captured_kwargs["input"])
    assert result.triage_mode == "gemini:gemini-4-hydrogen"
    assert result.category == "Roads / Infrastructure"
    assert result.priority_score == 95


def test_escalation_dispatch_and_public_issue_intake(client: TestClient):
    # Create a public street pothole report (auto_dispatch=True)
    pub_issue = client.post(
        "/api/issues",
        json={
            "description": "Large pothole at Semmozhi Poonga entrance road",
            "query": "Semmozhi Poonga Public Park",
            "reporter_name": "Karthik M",
            "auto_dispatch": True,
        },
    )
    assert pub_issue.status_code == 201
    data = pub_issue.json()
    tid = data["ticket"]["ticket_id"]
    assert data["ticket"]["service_sector"] == "public"
    assert data["ticket"]["dispatch"]["email_dispatched"] is True
    assert "pgportal.gov.in" in data["dispatch_links"]["escalation_url"]

    # Escalate ticket explicitly
    esc_res = client.post(
        f"/api/tickets/{tid}/dispatch",
        json={"channel": "escalate", "custom_message": "Immediate road safety risk."},
    )
    assert esc_res.status_code == 200
    assert esc_res.json()["delivery_status"] == "escalated"

    detail = client.get(f"/api/tickets/{tid}").json()
    assert detail["ticket"]["status"] == "Escalated"
    assert detail["ticket"]["sla"]["is_breached"] is True
    assert detail["ticket"]["sla"]["escalation_level"] == 1

    # Filter tickets by status & mark all notifications read
    esc_list = client.get("/api/tickets?sector=public&status=Escalated").json()
    assert any(t["ticket_id"] == tid for t in esc_list["tickets"])

    read_all = client.post("/api/notifications/read-all")
    assert read_all.status_code == 200
    assert client.get("/api/notifications").json()["unread_count"] == 0


@pytest.mark.asyncio
async def test_places_nearby_search_live_mock(tmp_path: Path):
    db_file = tmp_path / "nearby_live.db"
    from db.database import init_db

    await init_db(db_file)
    seen_url = ""

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal seen_url
        if request.url.host == "places.googleapis.com":
            seen_url = str(request.url)
            return httpx.Response(
                200,
                json={
                    "places": [
                        {
                            "id": "ChIJ_nearby_subway",
                            "displayName": {"text": "Teynampet Metro Subway"},
                            "formattedAddress": "Anna Salai, Chennai 600018",
                            "primaryType": "subway_station",
                            "nationalPhoneNumber": "1913",
                            "websiteUri": None,
                            "location": {"latitude": 13.045, "longitude": 80.251},
                        }
                    ]
                },
            )
        return httpx.Response(404)

    cfg = Settings(demo_mode=False, google_maps_api_key="fake-maps-key", database_path=db_file)
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as mock_http:
        res = await resolve_place(lat=13.045, lng=80.251, db_path=db_file, settings=cfg, http_client=mock_http)

    assert seen_url.endswith(":searchNearby")
    assert res.service_sector == "public"
    assert res.venue_type == "public_subway"
    assert res.venue_contact.official_email is not None


def test_auth_login_ai_email_draft_and_smtp_photo_attachment(client: TestClient):
    # 1. Login with user email and SMTP App Password (auto-infers smtp.gmail.com)
    login_res = client.post(
        "/api/auth/login",
        json={
            "email": "naveen.reporter@gmail.com",
            "name": "Naveen Kumar",
            "role": "Resident / Student",
            "smtp_password": "app-password-demo",
        },
    )
    assert login_res.status_code == 200
    session = login_res.json()
    token = session["token"]
    assert session["email"] == "naveen.reporter@gmail.com"
    assert session["smtp_host"] == "smtp.gmail.com"
    assert session["has_smtp_credentials"] is True
    assert "smtp_password" not in session

    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "naveen.reporter@gmail.com"

    # 2. Attach complaint photo to seeded ticket ECO-2048 and draft email with AI
    fake_jpg = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
    att_res = client.post(
        "/api/tickets/ECO-2048/attach-photo",
        files={"photo": ("tank_overflow.jpg", fake_jpg, "image/jpeg")},
    )
    assert att_res.status_code == 200
    assert att_res.json()["photo_url"].startswith("/uploads/")

    draft_res = client.post(
        "/api/tickets/ECO-2048/draft-email",
        headers={"Authorization": f"Bearer {token}"},
        json={"tone": "urgent", "custom_note": "Please send a plumber today.", "attach_photo": True},
    )
    assert draft_res.status_code == 200
    draft = draft_res.json()
    assert draft["has_attachment"] is True
    assert draft["sender_email"] == "naveen.reporter@gmail.com"
    assert draft["recipient_email"] == "support@sunrisepg-demo.in"
    assert "URGENT" in draft["subject"]
    assert "Please send a plumber today." in draft["body_text"]

    # 3. Dispatch email with photo attachment using mocked SMTP server
    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=10):
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def starttls(self):
            pass

        def login(self, user, password):
            self.logged_in = (user, password)

        def send_message(self, msg):
            sent_messages.append(msg)

    with patch("smtplib.SMTP", FakeSMTP):
        dsp_res = client.post(
            "/api/tickets/ECO-2048/dispatch",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "channel": "email",
                "custom_subject": draft["subject"],
                "custom_body": draft["body_text"],
                "attach_photo": True,
            },
        )

    assert dsp_res.status_code == 200
    dsp = dsp_res.json()
    assert dsp["delivery_status"] == "sent_smtp"
    assert dsp["sender_email"] == "naveen.reporter@gmail.com"
    assert dsp["has_attachment"] is True
    assert dsp["attachment_name"] is not None
    assert len(sent_messages) == 1
    msg = sent_messages[0]
    assert "naveen.reporter@gmail.com" in msg["From"]
    assert msg["To"] == "support@sunrisepg-demo.in"
    attachments = list(msg.iter_attachments())
    assert len(attachments) == 2
    ctypes = [a.get_content_type() for a in attachments]
    assert any(ct.startswith("image/") for ct in ctypes)
    assert any(ct == "application/pdf" for ct in ctypes)

    # 4. Logout deletes session
    out_res = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
    assert out_res.status_code == 200
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


@pytest.mark.asyncio
async def test_postgres_sql_translator_and_supabase_storage_fallback(tmp_path, monkeypatch):
    from db.database import PostgresConnection, _translate_sql_to_postgres
    from services.storage_service import upload_evidence_bytes

    # Verify positional `?` and named `:param` translation preserves string literals
    sql, args = _translate_sql_to_postgres(
        "SELECT * FROM tickets WHERE service_sector = ? AND title != 'why?' AND status = ?",
        ("private", "Reported"),
    )
    assert sql == "SELECT * FROM tickets WHERE service_sector = $1 AND title != 'why?' AND status = $2"
    assert args == ["private", "Reported"]

    nsql, nargs = _translate_sql_to_postgres(
        "INSERT INTO t (a, b) VALUES (:a, :b)", {"a": "x", "b": 42}
    )
    assert nsql == "INSERT INTO t (a, b) VALUES ($1, $2)"
    assert nargs == ["x", 42]

    # Verify PostgresConnection fetches SELECT cleanly & releases pool
    class _FakePgRaw:
        def __init__(self):
            self.executed = []

        async def fetch(self, query, *fargs):
            self.executed.append((query, fargs))
            return [{"ticket_id": "ECO-PG1"}]

        async def execute(self, query, *eargs):
            self.executed.append((query, eargs))

    raw_pg = _FakePgRaw()
    pg_conn = PostgresConnection(raw_pg)
    cur = await pg_conn.execute("SELECT ticket_id FROM tickets WHERE status = ?", ("Reported",))
    row = await cur.fetchone()
    assert row is not None and row["ticket_id"] == "ECO-PG1"

    # Supabase Storage REST upload when configured
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_KEY", "sb-secret-key")
    monkeypatch.setenv("SUPABASE_STORAGE_BUCKET", "ecoresolve-evidence")

    seen_upload = {}

    def sb_handler(request: httpx.Request) -> httpx.Response:
        seen_upload["url"] = str(request.url)
        seen_upload["auth"] = request.headers.get("authorization")
        return httpx.Response(200, json={"Key": "ok"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(sb_handler)) as mock_http:
        url, fname = await upload_evidence_bytes(
            b"fake-png-bytes",
            prefix="issue",
            filename_hint="pipe.png",
            content_type="image/png",
            upload_dir=tmp_path,
            http_client=mock_http,
        )
    assert url.startswith("https://proj.supabase.co/storage/v1/object/public/ecoresolve-evidence/")
    assert fname.endswith(".png")
    assert seen_upload["auth"] == "Bearer sb-secret-key"

    # Local /uploads fallback when Supabase vars are unset
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_KEY", raising=False)
    local_url, local_name = await upload_evidence_bytes(
        b"local-jpg-bytes",
        prefix="proof",
        filename_hint="fix.jpg",
        upload_dir=tmp_path,
    )
    assert local_url == f"/uploads/{local_name}"
    assert (tmp_path / local_name).read_bytes() == b"local-jpg-bytes"


@pytest.mark.asyncio
async def test_resend_sdk_email_dispatch_with_photo_attachment(tmp_path):
    from db.seed_data import seed_database
    from services.complaint_dispatcher import dispatch_ticket_complaint

    db_file = tmp_path / "resend_test.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    await seed_database(db_file)

    fake_img = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
    (upload_dir / "leak.jpg").write_bytes(fake_img)
    from db.database import get_connection

    conn = await get_connection(db_file)
    try:
        await conn.execute(
            "UPDATE tickets SET photo_url = ? WHERE ticket_id = ?",
            ("/uploads/leak.jpg", "ECO-2048"),
        )
        await conn.commit()
    finally:
        await conn.close()

    sent_payloads = []

    def fake_resend_send(params):
        sent_payloads.append(params)
        return {"id": "re_test_12345"}

    cfg = Settings(
        demo_mode=True,
        resend_api_key="re_live_mock_key",
        resend_from_email="EcoResolve Alerts <alerts@ecoresolve.in>",
        public_api_base_url="https://api.ecoresolve.example",
        upload_dir=upload_dir,
        database_path=db_file,
    )

    with patch("resend.Emails.send", side_effect=fake_resend_send):
        dsp = await dispatch_ticket_complaint(
            ticket_id="ECO-2048",
            channel="email",
            attach_photo=True,
            upload_dir=upload_dir,
            db_path=db_file,
            settings=cfg,
        )

    assert dsp is not None
    assert dsp.delivery_status == "sent_resend"
    assert dsp.has_attachment is True
    assert dsp.attachment_name == "leak.jpg"
    assert len(sent_payloads) == 1
    p = sent_payloads[0]
    assert p["from"] == "EcoResolve Alerts <alerts@ecoresolve.in>"
    assert p["to"] == ["support@sunrisepg-demo.in"]
    assert "https://api.ecoresolve.example/uploads/leak.jpg" in p["html"]
    assert len(p["attachments"]) == 2
    assert p["attachments"][0]["filename"] == "leak.jpg"
    assert p["attachments"][0]["content"] == list(fake_img)
    assert p["attachments"][1]["filename"] == "ECO-2048-evidence-pack.pdf"
    assert p["attachments"][1]["content_type"] == "application/pdf"
    assert bytes(p["attachments"][1]["content"]).startswith(b"%PDF-")


def test_role_login_venue_shield_and_naac_pdf_export(client: TestClient, monkeypatch):
    # 1. Exact 3 SaaS roles supported cleanly
    for role in ("Citizen", "Campus Admin", "Venue Owner"):
        r = client.post(
            "/api/auth/login",
            json={"email": f"{role.lower().replace(' ', '')}@ecoresolve.in", "role": role},
        )
        assert r.status_code == 200
        assert r.json()["role"] == role

    # 2. Reputation Shield initial list + Claim Venue
    shield_before = client.get("/api/venues/shield")
    assert shield_before.status_code == 200
    assert shield_before.json()["total_protected_venues"] == 0
    assert len(shield_before.json()["unclaimed_private_tickets"]) >= 1

    claim_res = client.post(
        "/api/venues/claim",
        json={
            "place_id": "ChIJ_sunrise_pg_guindy",
            "venue_name": "Sunrise Men's PG & Hostel",
            "venue_type": "private_hostel_pg",
            "formatted_address": "14 Anna Salai, Guindy, Chennai",
            "owner_name": "Karthik Sundaram",
            "owner_email": "owner@sunrisepg-demo.in",
            "owner_phone": "+91 44 2234 5678",
            "private_window_hours": 12,
        },
    )
    assert claim_res.status_code == 201
    claimed = claim_res.json()
    assert claimed["verified_badge"] is True
    assert claimed["private_window_hours"] == 12
    assert any(t["ticket_id"] == "ECO-2048" for t in claimed["shield_tickets"])

    shield_after = client.get("/api/venues/shield")
    assert shield_after.status_code == 200
    assert shield_after.json()["total_protected_venues"] == 1

    # 3. 1-Click NAAC Green Audit PDF download
    pdf_res = client.get("/api/reports/naac-green-audit.pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"].startswith("application/pdf")
    assert pdf_res.content.startswith(b"%PDF-")
    assert len(pdf_res.content) > 1000

    # 4. FRONTEND_URL CORS merge check
    monkeypatch.setenv("FRONTEND_URL", "https://ecoresolve.vercel.app/")
    s = Settings()
    assert "https://ecoresolve.vercel.app" in s.cors_origins


@pytest.mark.asyncio
async def test_supabase_bearer_token_verification_and_my_complaints(client: TestClient, tmp_path):
    from db.database import get_connection
    from services.auth_service import get_session_by_token

    db_file = tmp_path / "supa_auth.db"
    from db.database import init_db

    await init_db(db_file)

    def supa_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/auth/v1/user" and request.headers.get("authorization") == "Bearer supa_jwt_123":
            return httpx.Response(
                200,
                json={
                    "id": "supa-uuid-999",
                    "email": "priya.pg@gmail.com",
                    "user_metadata": {
                        "full_name": "Priya Natarajan",
                        "role": "PG / Shop Owner",
                        "phone": "+91 98400 77889",
                    },
                    "created_at": "2026-12-05T10:00:00Z",
                },
            )
        return httpx.Response(401, json={"error": "invalid"})

    cfg = Settings(
        supabase_url="https://demo.supabase.co",
        supabase_service_key="service-role-key",
        database_path=db_file,
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(supa_handler)) as mock_http:
        sess = await get_session_by_token(
            "Bearer supa_jwt_123", db_path=db_file, settings=cfg, http_client=mock_http
        )
    assert sess is not None
    assert sess["email"] == "priya.pg@gmail.com"
    assert sess["role"] == "PG / Shop Owner"
    assert sess["auth_provider"] == "supabase"

    conn = await get_connection(db_file)
    try:
        cur = await conn.execute("SELECT * FROM user_profiles WHERE id = ?", ("supa-uuid-999",))
        prof = await cur.fetchone()
        assert prof is not None
        assert prof["email"] == "priya.pg@gmail.com"
        assert prof["role"] == "PG / Shop Owner"
    finally:
        await conn.close()

    # Submit complaint via TestClient with reporter_email and verify My Complaints filter
    create_res = client.post(
        "/api/issues",
        json={
            "description": "No drinking water purifier filter change in Hostel B.",
            "query": "Aadhya Elite PG",
            "reporter_name": "Priya Natarajan",
            "reporter_email": "priya.pg@gmail.com",
            "auto_dispatch": False,
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()["ticket"]
    assert created["reporter_email"] == "priya.pg@gmail.com"

    mine_res = client.get("/api/tickets?reporter_email=priya.pg@gmail.com")
    assert mine_res.status_code == 200
    assert mine_res.json()["total"] == 1
    assert mine_res.json()["tickets"][0]["ticket_id"] == created["ticket_id"]


@pytest.mark.asyncio
async def test_pg_directory_extract_contact_whatsapp_call_and_evidence_pack_pdf(client: TestClient):
    # 1. Seeded Aadhya Elite PG in pg_directory
    pgs_res = client.get("/api/pgs?q=Aadhya")
    assert pgs_res.status_code == 200
    pgs_data = pgs_res.json()
    assert pgs_data["total"] >= 1
    aadhya = pgs_data["pgs"][0]
    assert aadhya["pg_name"] == "Aadhya Elite PG"
    assert "74060" in (aadhya["primary_phone"] or "")
    assert len(aadhya["additional_phones"]) >= 2

    # 2. Extract multiple numbers, email, and WhatsApp links from pasted blogspot URL
    from services.pg_directory_service import extract_contacts_from_url

    blog_html = """
    <html>
      <head><title>Sri Lakshmi Men's Hostel - Sholinganallur</title></head>
      <body>
        <h1>Sri Lakshmi Men's Hostel</h1>
        <p>Owner: +91 98405 11223 | Warden: 074060 63344 | Reception: +91 44 2450 9988</p>
        <p>Email: contact@srilakshmipg.in</p>
        <a href="https://wa.me/919840511223">WhatsApp Owner</a>
      </body>
    </html>
    """

    def blog_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text=blog_html)

    async with httpx.AsyncClient(transport=httpx.MockTransport(blog_handler)) as mock_http:
        extracted = await extract_contacts_from_url(
            "https://srilakshmipg.blogspot.com", http_client=mock_http
        )
    assert "contact@srilakshmipg.in" in extracted.emails
    assert len(extracted.phones) >= 3
    assert any("wa.me/919840511223" in w for w in extracted.whatsapp_links)

    # 3. Create manual PG via POST /api/pgs and verify /api/places/resolve returns additional_phones
    new_pg_res = client.post(
        "/api/pgs",
        json={
            "pg_name": "Sri Lakshmi Men's Hostel",
            "address": "25 OMR Road, Sholinganallur, Chennai 600119",
            "area": "Sholinganallur",
            "owner_name": "Murugan",
            "primary_phone": "+91 98405 11223",
            "additional_phones": [{"label": "Warden", "number": "074060 63344"}],
            "owner_email": "contact@srilakshmipg.in",
            "website_or_blog_url": "https://srilakshmipg.blogspot.com",
        },
    )
    assert new_pg_res.status_code == 201

    resolved = client.get("/api/places/resolve?query=Sri%20Lakshmi%20Men%27s%20Hostel")
    assert resolved.status_code == 200
    vc = resolved.json()["venue_contact"]
    assert vc["official_email"] == "contact@srilakshmipg.in"
    assert vc["contact_source"] == "pg_directory"
    assert len(vc["additional_phones"]) == 1

    # 4. Multi-channel dispatch: WhatsApp link + Call Dispute + Evidence Pack PDF
    wa_res = client.post(
        "/api/tickets/ECO-2048/dispatch",
        json={"channel": "whatsapp", "recipient_phone": "+91 74060 63344"},
    )
    assert wa_res.status_code == 200
    wa_data = wa_res.json()
    assert wa_data["delivery_status"] == "whatsapp_link_ready"
    assert wa_data["whatsapp_link"].startswith("https://wa.me/917406063344?text=")
    assert "evidence-pack.pdf" in wa_data["whatsapp_link"]

    call_res = client.post(
        "/api/tickets/ECO-2048/dispatch",
        json={"channel": "call", "recipient_phone": "+91 74060 63344", "custom_message": "Owner did not pick up"},
    )
    assert call_res.status_code == 200
    assert call_res.json()["delivery_status"] == "call_dispute_logged"

    pdf_res = client.get("/api/tickets/ECO-2048/evidence-pack.pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"].startswith("application/pdf")
    assert pdf_res.content.startswith(b"%PDF-")




