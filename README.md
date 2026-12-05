# EcoResolve — Dual-Sector Public & Private Issue Resolution Platform

**KAIROS 2027 · Track 05 (Open Innovation) · PS15 — Smart Campus & Civic Issue Reporting and Resolution Management Platform**

EcoResolve unifies **Public Sector** (government campuses, streets, subways, municipal facilities, government hospitals) and **Private Sector** (private campuses, hostels & PGs, malls, restaurants, supermarkets, party halls) issue reporting inside a single AI-powered Command Center.

---

## Key Capabilities

1. **Zero-Form Multimodal Intake (`/report`)**: Upload or snap a live camera photo (and optional voice note) to auto-classify service sector (`public` vs. `private`), issue category, severity score, 2D bounding boxes, and estimated hourly water (`L/hr`) or electricity (`kWh/hr`) waste using Gemini (`gemini-4-hydrogen` via `google-genai`) with deterministic `DEMO_MODE=true` offline fallback.
2. **Google Maps Official Contact & Escalation Resolver (`GET /api/places/resolve`)**: Queries Google Maps Places API (New) (`places.id,places.displayName,places.formattedAddress,places.primaryType,places.nationalPhoneNumber,places.websiteUri,places.location`), parses venue websites for `support@`/`grievance@`/`info@` emails, caches lookups, and falls back to `backend/db/official_directory.json`.
3. **Production Cloud Persistence & Storage (`DATABASE_URL` + Supabase Storage)**: Uses PostgreSQL via `asyncpg` when `DATABASE_URL` is configured (falling back cleanly to local SQLite) and persists uploaded complaint & proof photos to Supabase Storage (falling back to `/uploads` locally).
4. **Live Official Email Dispatch via Resend SDK + AI Drafting (`POST /api/tickets/{id}/dispatch`)**: Sends real HTML photo-backed complaint emails using `RESEND_API_KEY` (or user SMTP credentials / safe offline log fallback), plus 1-click `mailto:` / `tel:` links and escalation routing to **CPGRAMS / Swachh City**, **FSSAI `1800112100`**, or **National Consumer Helpline `1915`**.
5. **SaaS Business Features**:
   - **Role Sign-In (`/login`)**: Choose **Citizen**, **Campus Admin**, or **Venue Owner** and sign in with an email address used for complaint dispatch.
   - **Claim Venue — Reputation Shield (`/venue-shield`)**: Private businesses (malls, PGs, restaurants, party halls) claim their venue to resolve customer issues privately within a 4–24 hour window before public escalation.
   - **1-Click NAAC Green Audit PDF (`GET /api/reports/naac-green-audit.pdf`)**: Download a formatted NAAC Criterion VII (Metric 7.1.6) Green Campus & Eco-Audit PDF right from the dashboard.

---

## Project Structure

```text
ecoresolve/
├── .env.example                 # Root backend & cloud SaaS environment template
├── render.yaml                  # Render FastAPI blueprint
├── README.md
├── backend/
│   ├── main.py                  # FastAPI entrypoint (http://localhost:8000)
│   ├── config.py                # Dual-sector mappings, cloud keys, CORS settings
│   ├── schemas.py               # Pydantic v2 contracts
│   ├── db/
│   │   ├── database.py          # Dual Async PostgreSQL (asyncpg) + SQLite adapter
│   │   ├── official_directory.json
│   │   └── seed_data.py         # 12 seeded Public & Private demo tickets
│   ├── services/
│   │   ├── ai_triage.py
│   │   ├── auth_service.py      # Citizen / Campus Admin / Venue Owner sessions
│   │   ├── places_contact_resolver.py
│   │   ├── complaint_dispatcher.py # Resend HTML SDK + SMTP + AI drafter
│   │   ├── storage_service.py   # Supabase Storage + local /uploads fallback
│   │   ├── venue_shield_service.py # Reputation Shield venue claim & lookup
│   │   ├── pdf_report_service.py# 1-click NAAC Green Audit PDF generator
│   │   ├── duplicate_merger.py
│   │   ├── sla_engine.py
│   │   └── analytics_service.py
│   ├── tests/test_ecoresolve.py # Pytest suite
│   └── requirements.txt
└── frontend/
    ├── vercel.json              # Vercel Next.js deploy config
    ├── .env.local               # NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
    ├── src/app/
    │   ├── page.tsx             # Command Center + NAAC PDF Export
    │   ├── report/page.tsx      # Zero-Form Reporter + Camera + 4 Demo Presets
    │   ├── login/page.tsx       # Role Login (Citizen / Campus Admin / Venue Owner)
    │   ├── venue-shield/page.tsx# Claim Venue (Reputation Shield) dashboard
    │   └── tickets/[id]/page.tsx# Timeline, AI Email, Call, Escalate & Proof-of-Fix
    ├── src/components/
    └── src/lib/api.ts           # Typed FastAPI client
```

---

## Prerequisites

- **Python** 3.11+ (tested on Python 3.12)
- **Node.js** 20+ and **npm** 10+

---

## Setup & Run Commands

### 1. Configure Environment (Optional for Offline Demo)

EcoResolve runs out-of-the-box with `DEMO_MODE=true` using deterministic AI triage and `backend/db/official_directory.json`. To enable live Gemini & Google Maps Places API calls:

```powershell
Copy-Item .env.example .env
# Edit .env: set DEMO_MODE=false, GEMINI_API_KEY=..., GOOGLE_MAPS_API_KEY=...
```

### 2. Start the FastAPI Backend (`http://localhost:8000`)

```powershell
cd d:\Ecoresolve\backend

# Create virtual environment and install dependencies (first time only)
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt

# Run backend API server
.\.venv\Scripts\uvicorn.exe main:app --reload --port 8000
```

FastAPI Swagger docs are available at `http://localhost:8000/docs`. On first startup, SQLite (`backend/db/ecoresolve.db`) initializes and seeds 12 Public and Private tickets (`ECO-2041`..`ECO-2053`).

### 3. Start the Next.js Frontend (`http://localhost:3000`)

In a second terminal:

```powershell
cd d:\Ecoresolve\frontend

# Install packages (first time only)
npm install

# Run development server (connects to NEXT_PUBLIC_API_BASE_URL=http://localhost:8000)
npm run dev
```

Or build and start the production bundle:

```powershell
npm run build
npm run start
```

Open `http://localhost:3000` in your browser. Confirm the top-right status indicator reads **Live API :8000**.

---

## Verification & Testing

### Backend Unit & Integration Tests (`pytest`)

```powershell
cd d:\Ecoresolve\backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Frontend Typecheck & Production Build

```powershell
cd d:\Ecoresolve\frontend
npx tsc --noEmit
npm run build
```

---

## Key REST Endpoints

| Method & Path | Description |
| --- | --- |
| `GET /api/health` | Health check and seeded ticket count |
| `GET /api/places/resolve?query=&lat=&lng=` | Resolves venue sector, phone, official email, website, and escalation portal |
| `POST /api/issues` | Multipart/JSON intake: photo + voice AI triage, duplicate merging, auto-dispatch |
| `GET /api/tickets?sector=all\|public\|private` | Lists priority-sorted tickets filtered by service sector |
| `GET /api/tickets/{id}` | Full ticket details, dispatch logs, merged reports, and timeline |
| `POST /api/tickets/{id}/dispatch` | Sends/logs email, call, or regulatory escalation and returns `mailto:` / `tel:` links |
| `PATCH /api/tickets/{id}/status` | Updates lifecycle status, attaches `proof_photo`, and credits eco-savings |
| `GET /api/analytics?sector=all\|public\|private` | KPIs, sector breakdown, recurring faults, scorecard, hotspot pins, and 7-day eco trend |
| `GET /api/notifications` | Real-time triage, merge, dispatch, SLA breach, and resolution alerts |
| `POST /api/auth/login` | Role login (`Citizen / Student`, `PG / Shop Owner`, `Campus / City Officer`) + Supabase JWT support |
| `POST /api/auth/profile` | Syncs Supabase Auth user metadata into `user_profiles` |
| `GET /api/pgs?q=` | Search saved PGs & Hostels (seeded with Chennai PGs including Aadhya Elite PG) |
| `POST /api/pgs` | Save a PG / Hostel with multiple phone numbers, owner email, and website/Maps link |
| `POST /api/pgs/extract-contact` | Crawls pasted PG website / blogsite URLs for emails, phone numbers, and WhatsApp links |
| `GET /api/tickets/{id}/evidence-pack.pdf` | Downloads Higher Authority Evidence Pack PDF with photo & outreach history |
| `GET /api/venues/shield` | Reputation Shield claimed venues and private complaints |
| `POST /api/venues/claim` | Claim a private venue for 4–24h private resolution protection |
| `GET /api/reports/naac-green-audit.pdf` | 1-click NAAC Criterion VII (Metric 7.1.6) Green Audit PDF download |

---

## Cloud Deployment (Render + Vercel + Supabase + Resend)

1. **Backend (Render)**: Connect this repo via root `render.yaml` (deploying `backend/`). Set `DATABASE_URL` (Supabase Postgres connection string), `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `FRONTEND_URL` (your Vercel domain), and `PUBLIC_API_BASE_URL` (your Render `.onrender.com` URL).
2. **Frontend (Vercel)**: Import the `frontend/` directory (`vercel.json` is preconfigured) and set `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
