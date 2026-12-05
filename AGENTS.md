# KAIROS 2027 Winning Hackathon Blueprint — PS15: EcoResolve (Dual-Sector Public & Private Issue Reporting and Resolution Platform)

> **Antigravity-Ready Master Specification (`AGENTS.md` / Project Blueprint)**
> Drop this file into the root of your project folder as `AGENTS.md` inside [Google Antigravity](https://antigravity.google/docs/rules/) to architect, build, test, and verify the complete full-stack **PS15 (Track 05 · Open Innovation)** prototype.

## 1. Project Identity & Winning Strategy

**Project Name:** **EcoResolve**
**Track & Problem Statement:** KAIROS 2027 · Track 05 (Open Innovation) · **PS15 — Smart Campus Issue Reporting and Resolution Management Platform**
**Core Architecture:** **One Unified Platform divided internally into Two Service Sectors — Public Sector (Government & Civic) and Private Sector (Campuses, Commercial & Hospitality)** — powered by automatic official contact lookup via [Google Maps Places API (New)](https://developers.google.com/maps/documentation/places/web-service/place-details).

### How EcoResolve Beats Every Existing Platform

Existing solutions split into two flawed camps: paid internal maintenance software like [MaintainX](https://www.getmaintainx.com/) and [UpKeep](https://upkeep.com/) (closed to open student/citizen reporting) or manual complaint portals like [FixMyStreet](https://fixmystreet.org/), [Swachh City Portal](https://www.swachh.city/), [CPGRAMS](https://pgportal.gov.in/), and [Atlas CMMS](https://github.com/Grashjs) (requiring manual category dropdowns, flooding staff with duplicate reports, and never covering private commercial venues or environmental waste).

**EcoResolve beats all of them with 5 breakthrough differentiators:**

1. **Dual-Sector Service Router (Public + Private Inside One App):** Seamlessly handles **Public Sector** issues (government schools/universities, streets, roads, subways, government houses/buildings/hospitals) AND **Private Sector** issues (private campuses, hostels & PGs, malls, supermarkets, restaurants, food shops, dress shops, party halls).

2. **Google Maps Official Contact & Auto-Complaint Dispatcher:** Automatically pulls the exact venue's verified phone number and website from [Google Maps Places API (New)](https://developers.google.com/maps/documentation/places/web-service/data-fields), extracts the official `support@` / `info@` email (or maps to the municipal ward directory), and dispatches a formal photo-backed complaint directly to their official email/phone—plus automatic escalation to [CPGRAMS](https://pgportal.gov.in/), [FSSAI Food Safety Connect](https://fssai.gov.in/food-safety-connect), or [National Consumer Helpline (1915)](https://consumerhelpline.gov.in/).

3. **Zero-Form Photo + Voice Auto-Triage:** Reporters snap a photo (and optionally record a 5-second voice note) — AI automatically detects the fault, severity, sector, and responsible department.

4. **Spatial & Semantic Duplicate-Report Merging:** Merges multiple reports of the same pipe leak, pothole, or broken AC into **1 Master Ticket**, boosting urgency without spamming staff.

5. **Live Environmental Waste-Saved Counter:** Tracks real-time estimated **liters of water** or **kWh of electricity** saved by fixing active leaks and electrical faults fast.

## 2. Dual-Sector Classification Matrix (Public vs. Private Service Sectors)

| Service Sector | Venues & Locations Covered | Common Issues | Primary Contact Lookup | Official Escalation Channel (If SLA Breached) | 
| ----- | ----- | ----- | ----- | ----- | 
| **Public Sector (Government & Civic)** | **Education:** Government schools, state/central universities & public hostels  **Roads & Transit:** Streets, main roads, pedestrian subways/underpasses, streetlights, bus stands  **Civic Facilities:** Government houses/quarters, government buildings/offices, government hospitals, public parks, public toilets, municipal water/drainage lines | Water pipe bursts, road potholes, flooded subways, broken streetlights, open manholes, garbage dumps, hospital sanitation | [Google Maps Places API (New)](https://developers.google.com/maps/documentation/places/web-service/place-details) (`displayName`, `nationalPhoneNumber`, `websiteUri`) + Built-in Municipal Ward Directory (by PIN code & GPS) | Local Municipal Corporation Helpline, [Swachh City Portal](https://www.swachh.city/), and [CPGRAMS](https://pgportal.gov.in/) | 
| **Private Sector (Campus, Commercial & Hospitality)** | **Education & Living:** Private school campuses, private universities, private hostels & PGs, gated apartments  **Food & Retail:** Restaurants, food shops/cafes, supermarkets, shopping malls, dress/clothing shops, party/marriage halls  **Services:** Private hospitals/clinics, cinemas, gyms, fuel stations, private offices | Food hygiene/safety issues, broken AC/lifts, dirty washrooms, fire-exit blockages, PG water/Wi-Fi/power outages, party hall noise/parking | [Google Maps Places API (New)](https://developers.google.com/maps/documentation/places/web-service/place-details) fetches verified phone & `websiteUri` → Backend contact-page parser extracts official `support@` / `info@` email | **Food/Restaurants:** [FSSAI Food Safety Connect](https://fssai.gov.in/food-safety-connect) (`1800112100`)  **Retail/Malls/Halls/PGs:** [National Consumer Helpline](https://consumerhelpline.gov.in/) (`1915`, WhatsApp `8800001915`, [Consumer Affairs NCH](https://consumeraffairs.gov.in/pages/nch)) | 

## 3. Required AI, Maps & Backend Model Stack

| Layer | Model / API / Tool | Role in EcoResolve | Fallback / Offline Mode | 
| ----- | ----- | ----- | ----- | 
| **Multimodal Photo + Voice Triage** | [Gemini API](https://aistudio.google.com/docs) (`google-genai` SDK with Structured JSON Output) | Analyzes photo + text/voice to return sector (`public`/`private`), category, severity, bounding boxes, and hourly water/power waste estimate | Deterministic `demo_mode` classifier for zero-key offline testing | 
| **Place & Official Contact Resolver** | [Google Maps Places API (New)](https://developers.google.com/maps/documentation/places/web-service/place-details) (`searchNearby` / `searchText` + `Place Details`) | Fetches verified `displayName`, `formattedAddress`, `primaryType` (auto-classifies Public vs. Private), `nationalPhoneNumber`, and `websiteUri` | Curated local `official_directory.json` with realistic sample campus, civic, and private venues | 
| **Official Email Extractor & Dispatcher** | Python `httpx` + `BeautifulSoup` regex extractor + SMTP / `mailto:` generator | Parses the venue's `websiteUri` (`/contact`, `/about`) for official `support@` / `info@` / `grievance@` emails and dispatches formal photo-attached complaint emails (with `tel:` click-to-call & escalation links) | Logs full formatted complaint payload in SQLite `dispatches` table when SMTP is disabled | 
| **Optional Local Vision & Voice** | [Ultralytics YOLO11](https://docs.ultralytics.com/models/yolo11) + [Faster-Whisper](https://github.com/SYSTRAN/faster-whisper) | Optional local bounding-box detection (`ENABLE_LOCAL_YOLO=true`) and regional-language voice transcription (`ENABLE_LOCAL_WHISPER=true`) | Gemini native 2D bounding boxes & audio understanding | 
| **Duplicate Merging & SLA Engine** | FastAPI + SQLite (`aiosqlite`) | Clusters duplicate reports by `place_id`/zone + category within 24h, tracks SLA countdowns, and triggers escalations | Pre-seeded dual-sector demo dataset | 

## 4. 100% Alignment to All 7 PS15 Official Requirements

| Official PS15 Expected Solution Item | Concrete Implementation in EcoResolve | 
| ----- | ----- | 
| **1. Accept descriptions and photographs** | Zero-Form Reporter accepting camera/photo upload, optional voice note, text description, and GPS/Google Maps place picker | 
| **2. Categorize complaints** | AI auto-classifies both **Service Sector (`Public` vs. `Private`)** and **Category** (`Plumbing / Water`, `Electrical`, `Sanitation / Waste`, `Food Safety / Hygiene`, `Internet / IT`, `Classroom / Facility`, `Roads / Infrastructure`) | 
| **3. Assign responsible departments** | Auto-routes to internal Campus Departments, Municipal Ward Authorities (Public), or Venue Management via resolved official Email & Phone (Private) | 
| **4. Track status and timelines** | Full lifecycle timeline (`Reported → Contact Resolved → Dispatched → Assigned → In Progress → Resolved → Verified`) with proof-of-fix photo and SLA timer | 
| **5. Prioritize issues** | Dynamic Priority Score combining AI hazard severity, safety risk, environmental waste rate, and merged duplicate count | 
| **6. Provide notifications and updates** | Real-time notification feed + automated email dispatch logs + SLA breach escalation alerts to regulators ([CPGRAMS](https://pgportal.gov.in/), [FSSAI](https://fssai.gov.in/food-safety-connect), [NCH 1915](https://consumerhelpline.gov.in/)) | 
| **7. Analyze recurring problems and department performance** | Command Center with Dual-Sector Filter (`All / Public / Private`), Interactive Hotspot Map, Recurring Faults Chart, Department/Venue Response Scorecard, and Live Water/Power Saved Counter | 

## 5. System Architecture & Repository Structure

### Tech Stack

* **Frontend:** Next.js 15 (App Router, TypeScript) + Tailwind CSS + Lucide Icons + Recharts + HTML5 Canvas

* **Backend:** FastAPI (Python 3.11+) + Pydantic v2 + `google-genai` + `httpx` + `beautifulsoup4` + SQLite (`aiosqlite`) + optional `ultralytics` & `faster-whisper`

* **Verification:** `pytest` (intake, dual-sector classification, Places contact resolution, duplicate merging, SLA escalation, analytics) + `npm run build`

### Target Folder Structure

```
ecoresolve/
├── AGENTS.md                         # Save this file here for Google Antigravity
├── .env.example                      # GEMINI_API_KEY, GOOGLE_MAPS_API_KEY, SMTP_HOST, DEMO_MODE=true
├── backend/
│   ├── main.py                       # FastAPI entry point, CORS, uploads, routers
│   ├── config.py                     # Sector mappings, SLA thresholds, env settings
│   ├── schemas.py                    # Pydantic v2 models including Sector, VenueContact, DispatchRecord
│   ├── db/
│   │   ├── database.py               # SQLite tables: tickets, reports, dispatches, notifications
│   │   ├── official_directory.json   # Verified Indian civic helplines, municipal wards & sample private venues
│   │   └── seed_data.py              # Realistic pre-loaded Public & Private demo tickets
│   ├── services/
│   │   ├── ai_triage.py              # Gemini multimodal sector + category + priority + eco-waste engine
│   │   ├── places_contact_resolver.py# Google Maps Places API (New) + website email extractor + directory fallback
│   │   ├── complaint_dispatcher.py   # Generates & sends official email / tel: call / regulatory escalation payload
│   │   ├── duplicate_merger.py       # Place/zone + category + semantic similarity duplicate clustering
│   │   ├── sla_engine.py             # SLA countdown, auto-escalation & notification generator
│   │   └── analytics_service.py      # Dual-sector recurring faults, hotspot map, MTTR & eco-savings
│   ├── tests/
│   │   └── test_ecoresolve.py        # Full pytest suite verifying Public/Private routing & contact dispatch
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── app/
    │   │   ├── page.tsx              # Operations Command Center (All / Public / Private Sector Switcher)
    │   │   ├── report/page.tsx       # Zero-Form Reporter + Google Maps Place & Official Contact Lookup
    │   │   └── tickets/[id]/page.tsx # Live Timeline, Dispatched Email/Phone Card, Escalation & Proof-of-Fix
    │   ├── components/
    │   │   ├── Navbar.tsx            # Dual-Sector Filter (All / Public / Private) + Notification Bell
    │   │   ├── KpiStrip.tsx          # Duplicates Merged, Water/Power Saved, Official Dispatches, SLA %
    │   │   ├── CampusHotspotMap.tsx  # Interactive SVG Map with Public (Blue) & Private (Emerald) pins
    │   │   ├── TicketQueue.tsx       # Filterable priority queue with Sector, Venue Contact & SLA badges
    │   │   ├── ContactDispatchCard.tsx # Shows resolved Official Phone, Email, Website & 1-Click Send/Call/Escalate
    │   │   ├── AnalyticsCharts.tsx   # Recurring Faults & Public vs. Private Resolution Performance
    │   │   └── PhotoTriageForm.tsx   # Photo + voice upload, venue search, AI triage & merge preview
    │   └── lib/
    │       └── api.ts                # Typed REST client
    └── package.json

```

### Core Ticket & Official Contact JSON Contract (`backend/schemas.py`)

```
{
  "ticket_id": "ECO-2048",
  "service_sector": "private",
  "venue_type": "private_hostel_pg",
  "title": "Continuous Overhead Water Tank Overflow at Sunrise Men's PG",
  "category": "Plumbing / Water",
  "assigned_authority": "Sunrise Men's PG Management",
  "priority": "Urgent",
  "priority_score": 92,
  "status": "Dispatched",
  "location": {
    "place_id": "ChIJ_sample_sunrise_pg",
    "venue_name": "Sunrise Men's PG & Hostel",
    "formatted_address": "14 Anna Salai, Guindy, Chennai, Tamil Nadu 600032",
    "lat": 13.0067,
    "lng": 80.2206
  },
  "venue_contact": {
    "official_phone": "+91 44 2234 5678",
    "official_email": "support@sunrisepg-demo.in",
    "website_uri": "https://sunrisepg-demo.in",
    "contact_source": "google_places_and_website_parser"
  },
  "dispatch": {
    "email_dispatched": true,
    "dispatch_timestamp": "2026-12-04T11:20:00+05:30",
    "escalation_portal": "National Consumer Helpline (1915)",
    "escalation_url": "https://consumerhelpline.gov.in/"
  },
  "duplicate_cluster": {
    "is_merged": true,
    "merged_report_count": 7,
    "master_ticket_id": "ECO-2048"
  },
  "eco_impact": {
    "resource_type": "water",
    "estimated_waste_per_hour": 45.0,
    "unit": "liters",
    "total_saved_estimate": 315.0
  },
  "sla": {
    "deadline_iso": "2026-12-04T15:20:00+05:30",
    "is_breached": false,
    "escalation_level": 0
  }
}

```

## 6. Step-by-Step Google Antigravity Build Prompts

Follow [Google Antigravity's Explore → Plan → Execute workflow](https://antigravity.google/docs/cli/best-practices/):

### Setup (Run Once in Antigravity)

1. Create an empty folder `ecoresolve/` and save this file in the root as **`AGENTS.md`** ([Antigravity Rules Docs](https://antigravity.google/docs/rules/)).

2. Install the Gemini API plugin ([Gemini API Docs](https://aistudio.google.com/docs)):

   ```
   agy plugin install https://github.com/google-gemini/gemini-skills
   
   ```

3. Set `GEMINI_API_KEY` and `GOOGLE_MAPS_API_KEY` in `.env` (or keep `DEMO_MODE=true` for zero-key offline testing).

### Prompt 1 — Backend Core, Dual-Sector Contact Resolver & Complaint Dispatcher

> Read `@AGENTS.md`. Write a concise implementation plan first, then build the complete `backend/` FastAPI application (`main.py`, `config.py`, `schemas.py`, `db/database.py`, `db/official_directory.json`, `db/seed_data.py`, `services/ai_triage.py`, `services/places_contact_resolver.py`, `services/complaint_dispatcher.py`, `services/duplicate_merger.py`, `services/sla_engine.py`, `services/analytics_service.py`, `requirements.txt`). Implement `GET /api/places/resolve?query=...&lat=...&lng=...` using Google Maps Places API (New) (`places.id,places.displayName,places.formattedAddress,places.primaryType,places.nationalPhoneNumber,places.websiteUri`) with an automatic website contact-email parser and `official_directory.json` fallback so it works offline too. Implement `POST /api/issues`, `POST /api/tickets/{id}/dispatch` (sends/logs official email & returns `mailto:` / `tel:` / escalation links), `GET /api/tickets?sector=all|public|private`, `PATCH /api/tickets/{id}/status`, `GET /api/analytics`, and `GET /api/notifications`. Seed 12 realistic Public (streets, subways, govt hospital, govt university) and Private (private campus, hostel/PG, mall, restaurant, party hall, supermarket) tickets. Write `backend/tests/test_ecoresolve.py` and run `pytest` to verify every endpoint passes.

### Prompt 2 — Dual-Sector Command Center Dashboard (Frontend Part 1)

> Scaffold the `frontend/` Next.js (TypeScript + Tailwind CSS) app matching `@AGENTS.md`. Build a dark-mode slate + cobalt/emerald Operations Command Center (`src/app/page.tsx`) with: (1) Top Navbar with a live **Sector Filter (`All Sectors | Public Sector | Private Sector`)** and Notification Bell, (2) KPI Strip showing **Duplicates Merged**, **Water & Power Saved**, **Official Emails/Calls Dispatched**, and **SLA On-Time %**, (3) Interactive SVG **City & Campus Hotspot Map** color-coding Public (blue) vs. Private (emerald) issue pins, (4) Filterable **Priority Ticket Queue** showing sector tags, resolved venue phone/email status, and SLA timers, and (5) **Analytics Charts** comparing Recurring Faults and Public vs. Private resolution performance.

### Prompt 3 — Zero-Form Reporter, Live Google Maps Contact Lookup & Dispatch View (Frontend Part 2)

> Build `src/app/report/page.tsx` with photo upload, voice recorder, a **Place Search / GPS Picker** that calls `/api/places/resolve` and immediately displays the resolved **Sector (`Public` or `Private`), Official Phone Number, Official Email, and Escalation Authority** in `ContactDispatchCard.tsx`, plus 4 one-click Demo Presets (`Public: Flooded Subway Underpass`, `Public: Campus Block C Pipe Leak`, `Private: PG Overhead Tank Overflow`, `Private: Restaurant Hygiene Issue`). Build `src/app/tickets/[id]/page.tsx` showing the full lifecycle timeline, one-click **Send Official Email**, **Call Official Helpline**, **Escalate to CPGRAMS / FSSAI / NCH 1915**, and Technician **Mark Resolved + Proof Photo**. Run `npm run build` to verify zero TypeScript or build errors.

### Prompt 4 — Full Integration & End-to-End Verification

> Connect the frontend to FastAPI (`http://localhost:8000`), add a clear root `README.md` with setup and run commands, and run an end-to-end check verifying: (1) Public vs. Private auto-classification, (2) Place contact resolution returning phone/email, (3) Duplicate report merging, and (4) Official complaint dispatch + eco-savings update on resolution.

## 7. Winning 3-Minute Hackathon Demo Script (Upgraded for Dual-Sector Impact)

1. **Minute 1 — Campus & Public Sector Demo:** Snap a leaking pipe photo in a college block or flooded subway → EcoResolve auto-tags **Public Sector**, pulls the official municipal/campus helpline & email, merges duplicate reports into 1 Master Ticket, and starts the live **Water Wasted** counter.

2. **Minute 2 — Private Sector + Google Maps Auto-Dispatch:** Switch to a **Private Hostel/PG** or **Restaurant/Mall** issue → show EcoResolve calling Google Maps Places API to fetch the venue's **official phone number and email**, drafting the formal photo-backed complaint in 1 click, and linking automatic escalation to [**FSSAI**](https://fssai.gov.in/food-safety-connect) or [**National Consumer Helpline 1915**](https://consumerhelpline.gov.in/) if ignored.

3. **Minute 3 — Unified Dual-Sector Analytics:** Open the Command Center Dashboard, flip between **Public Sector** and **Private Sector** views, and highlight recurring-fault heatmaps, department/venue response scorecards, and total water/power saved.

## 8. Full Business Model, Market Economics & Go-To-Market Strategy (Beating Every Existing PS15 Idea)

Most hackathon teams treat PS15 as a free student-project ticketing app with no real buyer. **EcoResolve** wins on business viability by turning issue reporting into **three self-funding revenue engines** grounded in verified Indian institutional and commercial economics.

### A. Why Existing Business Models Fail vs. EcoResolve's Winning Model

| Existing Model | How They Monetize | Why It Fails for Campuses & Local Communities | How EcoResolve Beats It | 
| ----- | ----- | ----- | ----- | 
| Enterprise CMMS ([MaintainX](https://www.getmaintainx.com/), [UpKeep](https://upkeep.com/)) | Expensive per-seat SaaS (e.g., UpKeep Premium at \$55/user/month) | Too costly for Indian colleges, hostels, or municipalities; closed to public/student reporters | **Flat campus/venue tier pricing** with **unlimited free student & citizen reporters** | 
| Government Portals ([CPGRAMS](https://pgportal.gov.in/), [Swachh City](https://www.swachh.city/)) | Tax-funded public portals | Zero private-sector coverage, manual categorization, no duplicate merging, no utility-waste ROI | **Dual-Sector (Public + Private)** front-end that exports/escalates cleanly into official portals | 
| Open-Source Civic Tools ([FixMyStreet](https://fixmystreet.org/), [Atlas CMMS](https://github.com/Grashjs)) | Hosting/consulting fees for councils | No built-in AI triage, no automated NAAC/ESG green-audit export, no private venue monetization | **Automated NAAC Green Audit + Reputation Shield SaaS** creating immediate financial ROI | 

### B. Three Core Revenue Streams (B2B, B2G & Private-Venue SaaS)

| Revenue Stream | Target Paying Customer | Concrete Financial ROI (Why They Pay) | Proposed Pricing Model (India) | 
| ----- | ----- | ----- | ----- | 
| **1. Campus & NAAC Green-Audit SaaS (B2B Edu)** | Private & government colleges, universities, and school chains (over **4,200 Indian HEIs** pursuing NAAC accreditation per [Elion NAAC Green Audit Guide](https://elion.co.in/taking-action-for-the-environment-a-guide-to-conducting-a-successful-naac-green-audit/)) | A mid-sized Indian engineering college spends **₹18–22 lakh/year on electricity** and **₹6–8 lakh/year on water**, with **30–40% preventable waste** ([Elion](https://elion.co.in/taking-action-for-the-environment-a-guide-to-conducting-a-successful-naac-green-audit/)). Fast leak/fault resolution saves **₹8–12 lakh/year** AND auto-generates **NAAC Criterion VII (Metric 7.1.6)** Green Audit evidence ([TagMyTree NAAC Guide](https://www.tagmytree.com/blogs/green-audit-for-colleges-tree-inventory-green-campus-and-naac)), helping protect central funding worth ₹50 lakh–₹5 crore/year | **₹15,000 – ₹35,000 / month** per campus (or ₹1.5L–₹3.5L/year annual license) — pays for itself 3x–8x in utility savings | 
| **2. Private Venue "Reputation Shield" SaaS (B2B Local)** | Malls, restaurants, supermarkets, private hostels & PGs, party halls, dress shops, and private hospitals | Venues claim their EcoResolve dashboard to receive customer complaints **privately first** during a 4–24 hour SLA window—fixing hygiene, AC, or water faults quietly before complaints hurt Google Maps ratings or escalate to [FSSAI Food Safety Connect](https://fssai.gov.in/food-safety-connect) or [National Consumer Helpline (1915)](https://consumerhelpline.gov.in/) | **Freemium → ₹999 – ₹4,999 / month** per venue + **"EcoResolve Verified" Hygiene & Fast-Fix Badge** | 
| **3. Municipal & Smart City Licensing (B2G)** | Municipal corporations, town panchayats, and Smart City SPVs | Eliminates duplicate citizen complaints, tracks contractor SLA breaches, and provides ward-level water/power/sanitation heatmaps | **Annual Per-Ward License** + paid REST API integration with existing municipal & [CPGRAMS](https://pgportal.gov.in/) workflows | 

### C. Unit Economics & Cost Control (Judge-Ready Numbers)

* **Marginal Cost per Ticket:** Using [Gemini API](https://aistudio.google.com/docs) Flash-tier multimodal inference + cached [Google Maps Places API (New)](https://developers.google.com/maps/documentation/places/web-service/data-fields) venue lookups (each venue's `place_id`, phone, and email are cached in SQLite/PostgreSQL after the first lookup, cutting repeat Places API charges to near-zero), variable inference + hosting cost stays under **₹1–₹2 per ticket**.

* **Gross Margin Target:** **80%+ SaaS gross margin** at scale because duplicate-report merging suppresses redundant AI/dispatch calls and venue contact caching prevents repeated Maps API billing.

### D. Phased Go-To-Market (GTM) Flywheel

1. **Phase 1 — Campus Wedge (Months 1–3):** Deploy free on 2–3 partner college campuses (starting with your own college). Capture 60 days of real proof metrics: average resolution time cut, duplicates merged, liters of water saved, and an exported **NAAC Criterion 7.1.6 Green Audit PDF**.

2. **Phase 2 — Neighborhood Private-Sector Expansion (Months 4–9):** Activate the **Private Sector** module around student hubs (PGs, hostels, restaurants, supermarkets, party halls). As students report local issues via Google Maps lookup, venues receive automatic official complaint emails with a 1-click link to **"Claim Your Reputation Shield Dashboard"**—creating zero-CAC inbound B2B sales.

3. **Phase 3 — Municipal & Government Scale (Months 10–18):** Pitch local municipal corporations and state higher-education councils using combined campus + neighborhood hotspot data, offering EcoResolve as an AI front-end triage and SLA layer over existing civic helplines.