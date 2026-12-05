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


def test_health_empty_startup_and_real_dual_sector_flow(client: TestClient):
    health = client.get("/api/health")
    assert health.status_code == 200
    h_json = health.json()
    assert h_json["total_tickets"] == 0
    assert h_json["demo_mode"] is False

    all_res = client.get("/api/tickets?sector=all")
    assert all_res.status_code == 200
    assert all_res.json()["total"] == 0

    analytics_empty = client.get("/api/analytics?sector=all")
    assert analytics_empty.status_code == 200
    assert analytics_empty.json()["kpis"]["total_tickets"] == 0
    assert len(analytics_empty.json()["sector_breakdown"]) == 2

    # Register a real private PG contact and submit one real public + one real private complaint
    pg_res = client.post(
        "/api/pgs",
        json={
            "pg_name": "Vengamambam PG & Hostel",
            "address": "V22, 3rd Floor, OMR, Chennai 600119",
            "area": "Sholinganallur",
            "owner_name": "Ramesh",
            "primary_phone": "+91 63808 10309",
            "owner_email": "owner@vengamambampg.in",
        },
    )
    assert pg_res.status_code == 201

    pub_create = client.post(
        "/api/issues",
        json={
            "description": "Burst water pipe near Anna University Guindy Campus Block C",
            "query": "Anna University Guindy Campus - Block C",
            "reporter_name": "Arjun K",
            "auto_dispatch": False,
        },
    )
    assert pub_create.status_code == 201
    pub_ticket = pub_create.json()["ticket"]
    assert pub_ticket["ticket_id"] == "ECO-1001"
    assert pub_ticket["service_sector"] == "public"

    priv_create = client.post(
        "/api/issues",
        json={
            "description": "Overhead drinking water tank overflowing on 3rd floor",
            "query": "Vengamambam PG & Hostel",
            "reporter_name": "Naveen S",
            "auto_dispatch": False,
        },
    )
    assert priv_create.status_code == 201
    priv_ticket = priv_create.json()["ticket"]
    assert priv_ticket["ticket_id"] == "ECO-1002"
    assert priv_ticket["service_sector"] == "private"
    assert priv_ticket["venue_contact"]["official_email"] == "owner@vengamambampg.in"
    assert priv_ticket["eco_impact"]["unit"] == "liters"
    assert priv_ticket["dispatch"]["escalation_portal"] == "National Consumer Helpline (1915)"

    pub_res = client.get("/api/tickets?sector=public")
    priv_res = client.get("/api/tickets?sector=private")
    assert pub_res.json()["total"] == 1
    assert priv_res.json()["total"] == 1


def test_places_resolve_real_pg_public_civic_and_no_fake_fabrication(client: TestClient):
    # Register a real PG in pg_directory and resolve it
    client.post(
        "/api/pgs",
        json={
            "pg_name": "Adhiya Elite Mens PG",
            "address": "OMR Main Rd, Sholinganallur, Chennai 600119",
            "area": "Sholinganallur",
            "owner_name": "Ramesh",
            "primary_phone": "+91 63808 10309",
            "owner_email": "contact@adhiyaelitepg.in",
        },
    )

    r_priv = client.get("/api/places/resolve", params={"query": "Adhiya Elite Mens PG"})
    assert r_priv.status_code == 200
    priv = r_priv.json()
    assert priv["service_sector"] == "private"
    assert priv["venue_contact"]["official_phone"] == "+91 63808 10309"
    assert priv["venue_contact"]["official_email"] == "contact@adhiyaelitepg.in"
    assert priv["venue_contact"]["contact_source"] == "pg_directory"
    assert "consumerhelpline.gov.in" in priv["escalation_url"]

    # Unlisted private venue must NOT fabricate fake phone/email
    r_unknown = client.get("/api/places/resolve", params={"query": "Unlisted Corner Bakery"})
    assert r_unknown.status_code == 200
    unknown = r_unknown.json()
    assert unknown["service_sector"] == "private"
    assert unknown["venue_contact"]["official_phone"] is None
    assert unknown["venue_contact"]["official_email"] is None
    assert unknown["venue_contact"]["contact_source"] == "not_found_manual_entry_required"

    # Real public civic lookup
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
    # Register real PG directory entry first
    client.post(
        "/api/pgs",
        json={
            "pg_name": "GreenView Ladies Hostel",
            "address": "7 Gandhi Mandapam Rd, Kotturpuram, Chennai 600085",
            "area": "Kotturpuram",
            "owner_name": "Meenakshi",
            "primary_phone": "+91 44 2447 3310",
            "owner_email": "warden@greenviewhostel.org",
        },
    )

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
    assert dsp_data["recipient_email"] == "warden@greenviewhostel.org"
    assert dsp_data["mailto_link"].startswith("mailto:warden@greenviewhostel.org?subject=")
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

    # Confirm total ticket count only grew by 1 (0 -> 1)
    list_res = client.get("/api/tickets?sector=all")
    assert list_res.json()["total"] == 1


def test_status_update_eco_savings_and_analytics_and_notifications(client: TestClient):
    # Create a real water-leak issue first
    issue_res = client.post(
        "/api/issues",
        json={
            "description": "Main water supply pipe burst near Anna University Block C",
            "query": "Anna University Guindy Campus - Block C",
            "reporter_name": "Karthik",
            "auto_dispatch": True,
        },
    )
    assert issue_res.status_code == 201
    tid = issue_res.json()["ticket"]["ticket_id"]

    before_analytics = client.get("/api/analytics?sector=all").json()
    before_water = before_analytics["kpis"]["water_saved_liters"]

    fake_proof = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
    patch_res = client.patch(
        f"/api/tickets/{tid}/status",
        data={
            "status": "Resolved",
            "note": "Replaced float valve and sealed pipe leak.",
            "actor": "Plumbing Technician Ravi",
        },
        files={"proof_photo": ("fixed_valve.jpg", fake_proof, "image/jpeg")},
    )
    assert patch_res.status_code == 200
    resolved = patch_res.json()
    assert resolved["status"] == "Resolved"
    assert resolved["proof_photo_url"].startswith("/uploads/")
    assert resolved["eco_impact"]["total_saved_estimate"] > 0

    # Verify ticket detail includes timeline, dispatches, and reports
    detail = client.get(f"/api/tickets/{tid}")
    assert detail.status_code == 200
    d_json = detail.json()
    assert len(d_json["reports"]) == 1
    assert len(d_json["dispatches"]) >= 1
    assert any(ev["stage"] == "Resolved" for ev in d_json["ticket"]["timeline"])

    # Analytics should reflect increased water savings
    after_analytics = client.get("/api/analytics?sector=all").json()
    assert after_analytics["kpis"]["water_saved_liters"] > before_water
    assert len(after_analytics["sector_breakdown"]) == 2
    assert len(after_analytics["recurring_faults"]) == 1
    assert len(after_analytics["department_scorecard"]) == 1
    assert len(after_analytics["hotspots"]) == 1
    assert len(after_analytics["eco_timeline"]) == 7

    # Sector-filtered analytics
    pub_analytics = client.get("/api/analytics?sector=public").json()
    assert pub_analytics["kpis"]["total_tickets"] == 1

    # Notifications endpoint + mark read
    notif_res = client.get("/api/notifications")
    assert notif_res.status_code == 200
    n_data = notif_res.json()
    assert n_data["unread_count"] >= 2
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
    # Register a real PG entry and create a real complaint
    client.post(
        "/api/pgs",
        json={
            "pg_name": "Vengamambam Residency PG",
            "address": "V22, 3rd Floor, OMR, Chennai 600119",
            "area": "Sholinganallur",
            "owner_name": "Ramesh",
            "primary_phone": "+91 63808 10309",
            "owner_email": "owner@vengamambampg.in",
        },
    )
    created_res = client.post(
        "/api/issues",
        json={
            "description": "Overhead water tank overflowing continuously onto stairwell",
            "query": "Vengamambam Residency PG",
            "reporter_name": "Naveen Kumar",
            "auto_dispatch": False,
        },
    )
    assert created_res.status_code == 201
    tid = created_res.json()["ticket"]["ticket_id"]

    # 1. Login with user email and SMTP App Password (auto-infers smtp.gmail.com)
    login_res = client.post(
        "/api/auth/login",
        json={
            "email": "naveen.reporter@gmail.com",
            "name": "Naveen Kumar",
            "role": "Resident / Student",
            "smtp_password": "app-password-secret",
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

    # 2. Attach complaint photo to ticket and draft email
    fake_jpg = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
    att_res = client.post(
        f"/api/tickets/{tid}/attach-photo",
        files={"photo": ("tank_overflow.jpg", fake_jpg, "image/jpeg")},
    )
    assert att_res.status_code == 200
    assert att_res.json()["photo_url"].startswith("/uploads/")

    draft_res = client.post(
        f"/api/tickets/{tid}/draft-email",
        headers={"Authorization": f"Bearer {token}"},
        json={"tone": "urgent", "custom_note": "Please send a plumber today.", "attach_photo": True},
    )
    assert draft_res.status_code == 200
    draft = draft_res.json()
    assert draft["has_attachment"] is True
    assert draft["sender_email"] == "naveen.reporter@gmail.com"
    assert draft["recipient_email"] == "owner@vengamambampg.in"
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
            f"/api/tickets/{tid}/dispatch",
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
    assert msg["To"] == "owner@vengamambampg.in"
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
    from db.database import get_connection, init_db, insert_ticket_row
    from services.complaint_dispatcher import dispatch_ticket_complaint

    db_file = tmp_path / "resend_test.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    await init_db(db_file)

    fake_img = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
    (upload_dir / "leak.jpg").write_bytes(fake_img)

    conn = await get_connection(db_file)
    try:
        await insert_ticket_row(
            conn,
            {
                "ticket_id": "ECO-1001",
                "service_sector": "private",
                "venue_type": "private_hostel_pg",
                "title": "Water tank overflow at Vengamambam PG",
                "description": "Rooftop water tank overflowing onto staircase.",
                "category": "Plumbing / Water",
                "assigned_authority": "Vengamambam PG Management",
                "priority": "Urgent",
                "priority_score": 90,
                "status": "Contact Resolved",
                "place_id": "PG-CH-100",
                "venue_name": "Vengamambam PG",
                "formatted_address": "OMR, Chennai 600119",
                "lat": 12.9012,
                "lng": 80.2279,
                "official_phone": "+91 98400 12345",
                "additional_phones_json": "[]",
                "official_email": "owner@vengamambampg.in",
                "website_uri": "https://vengamambampg.in",
                "contact_source": "pg_directory",
                "ward_name": None,
                "email_dispatched": 0,
                "dispatch_timestamp": None,
                "escalation_portal": "National Consumer Helpline (1915)",
                "escalation_url": "https://consumerhelpline.gov.in/",
                "escalation_helpline": "1915",
                "mailto_link": "mailto:owner@vengamambampg.in",
                "tel_link": "tel:+919840012345",
                "dispatch_count": 0,
                "is_merged": 0,
                "merged_report_count": 1,
                "master_ticket_id": "ECO-1001",
                "resource_type": "water",
                "estimated_waste_per_hour": 45.0,
                "eco_unit": "liters",
                "total_saved_estimate": 0.0,
                "deadline_iso": "2026-12-06T12:00:00+05:30",
                "is_breached": 0,
                "escalation_level": 0,
                "photo_url": "/uploads/leak.jpg",
                "proof_photo_url": None,
                "voice_transcript": None,
                "reporter_email": "resident@gmail.com",
                "ai_analysis_json": json.dumps({"triage_mode": "heuristic_fallback"}),
                "timeline_json": "[]",
                "created_at": "2026-12-06T08:00:00+05:30",
                "updated_at": "2026-12-06T08:00:00+05:30",
                "resolved_at": None,
            },
        )
        await conn.commit()
    finally:
        await conn.close()

    sent_payloads = []

    def fake_resend_send(params):
        sent_payloads.append(params)
        return {"id": "re_test_12345"}

    cfg = Settings(
        demo_mode=False,
        resend_api_key="re_live_mock_key",
        resend_from_email="EcoResolve Alerts <alerts@ecoresolve.in>",
        public_api_base_url="https://api.ecoresolve.example",
        upload_dir=upload_dir,
        database_path=db_file,
    )

    with patch("resend.Emails.send", side_effect=fake_resend_send):
        dsp = await dispatch_ticket_complaint(
            ticket_id="ECO-1001",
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
    assert p["to"] == ["owner@vengamambampg.in"]
    assert "https://api.ecoresolve.example/uploads/leak.jpg" in p["html"]
    assert len(p["attachments"]) == 2
    assert p["attachments"][0]["filename"] == "leak.jpg"
    assert p["attachments"][0]["content"] == list(fake_img)
    assert p["attachments"][1]["filename"] == "ECO-1001-evidence-pack.pdf"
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

    # 2. Submit a real private complaint, then claim the venue via Reputation Shield
    priv_res = client.post(
        "/api/issues",
        json={
            "description": "AC duct leaking water onto dining tables",
            "venue_name": "Royal Spice Kitchen",
            "formatted_address": "14 Anna Salai, Guindy, Chennai",
            "service_sector": "private",
            "reporter_name": "Arun R",
            "auto_dispatch": False,
        },
    )
    assert priv_res.status_code == 201
    created_tid = priv_res.json()["ticket"]["ticket_id"]

    shield_before = client.get("/api/venues/shield")
    assert shield_before.status_code == 200
    assert shield_before.json()["total_protected_venues"] == 0
    assert len(shield_before.json()["unclaimed_private_tickets"]) == 1

    claim_res = client.post(
        "/api/venues/claim",
        json={
            "place_id": "LOC_royal_spice_kitchen",
            "venue_name": "Royal Spice Kitchen",
            "venue_type": "restaurant",
            "formatted_address": "14 Anna Salai, Guindy, Chennai",
            "owner_name": "Karthik Sundaram",
            "owner_email": "owner@royalspicekitchen.in",
            "owner_phone": "+91 44 2234 5678",
            "private_window_hours": 12,
        },
    )
    assert claim_res.status_code == 201
    claimed = claim_res.json()
    assert claimed["verified_badge"] is True
    assert claimed["private_window_hours"] == 12
    assert any(t["ticket_id"] == created_tid for t in claimed["shield_tickets"])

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
    # 1. Fresh DB starts with zero seeded PGs
    pgs_res = client.get("/api/pgs")
    assert pgs_res.status_code == 200
    assert pgs_res.json()["total"] == 0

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

    # Submit a real issue at the newly saved PG
    issue_res = client.post(
        "/api/issues",
        json={
            "description": "Bathroom water pipe broken on 2nd floor",
            "query": "Sri Lakshmi Men's Hostel",
            "reporter_name": "Karthik",
            "auto_dispatch": False,
        },
    )
    assert issue_res.status_code == 201
    tid = issue_res.json()["ticket"]["ticket_id"]

    # 4. Multi-channel dispatch: WhatsApp link + Call Dispute + Evidence Pack PDF
    wa_res = client.post(
        f"/api/tickets/{tid}/dispatch",
        json={"channel": "whatsapp", "recipient_phone": "+91 74060 63344"},
    )
    assert wa_res.status_code == 200
    wa_data = wa_res.json()
    assert wa_data["delivery_status"] == "whatsapp_link_ready"
    assert wa_data["whatsapp_link"].startswith("https://wa.me/917406063344?text=")
    assert "evidence-pack.pdf" in wa_data["whatsapp_link"]

    call_res = client.post(
        f"/api/tickets/{tid}/dispatch",
        json={"channel": "call", "recipient_phone": "+91 74060 63344", "custom_message": "Owner did not pick up"},
    )
    assert call_res.status_code == 200
    assert call_res.json()["delivery_status"] == "call_dispute_logged"

    pdf_res = client.get(f"/api/tickets/{tid}/evidence-pack.pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"].startswith("application/pdf")
    assert pdf_res.content.startswith(b"%PDF-")


@pytest.mark.asyncio
async def test_google_geocoding_fallback_and_geolocate_api_mock(tmp_path: Path):
    from db.database import init_db
    from services.places_contact_resolver import geolocate_current_device

    db_file = tmp_path / "geo_fallback.db"
    await init_db(db_file)

    def geo_handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "places.googleapis.com" and str(request.url).endswith(":searchNearby"):
            return httpx.Response(200, json={"places": []})
        if request.url.host == "maps.googleapis.com" and request.url.path == "/maps/api/geocode/json":
            return httpx.Response(
                200,
                json={
                    "status": "OK",
                    "results": [
                        {
                            "place_id": "ChIJ_geo_street_123",
                            "formatted_address": "14 Gandhi Rd, Guindy, Chennai, Tamil Nadu 600032",
                            "types": ["route"],
                            "address_components": [
                                {"long_name": "Gandhi Road", "types": ["route"]},
                                {"long_name": "Guindy", "types": ["sublocality_level_1"]},
                            ],
                        }
                    ],
                },
            )
        if request.url.host == "www.googleapis.com" and request.url.path == "/geolocation/v1/geolocate":
            return httpx.Response(
                200,
                json={"location": {"lat": 13.0085, "lng": 80.2211}, "accuracy": 140.0},
            )
        return httpx.Response(404)

    cfg = Settings(demo_mode=False, google_maps_api_key="fake-maps-key", database_path=db_file)
    async with httpx.AsyncClient(transport=httpx.MockTransport(geo_handler)) as mock_http:
        geo = await geolocate_current_device(settings=cfg, http_client=mock_http)
        assert geo["source"] == "google_geolocation_api"
        assert geo["lat"] == pytest.approx(13.0085)

        resolved = await resolve_place(
            lat=geo["lat"],
            lng=geo["lng"],
            db_path=db_file,
            settings=cfg,
            http_client=mock_http,
            bypass_cache=True,
        )

    assert resolved.maps_api_active is True
    assert resolved.venue_contact.contact_source == "google_geocoding_api"
    assert "Gandhi Road" in resolved.venue_name
    assert resolved.service_sector == "public"
    assert resolved.venue_contact.official_phone == "1913"





