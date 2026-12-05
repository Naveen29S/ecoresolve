# EcoResolve Phase 2 Upgrade — Plain-English UI, Real Supabase Login & Multi-Channel PG/Hostel Complaint Modals

> **Antigravity-Ready Upgrade Specification (`PHASE2_UPGRADE.md`)**
> Save this file inside `D:\Ecoresolve\PHASE2_UPGRADE.md` and paste the single prompt in Section 6 into Google Antigravity.

---

## 1. Plain-English Term Replacements (Remove All Jargon Including "Escalate")

**"Escalate"** simply means **sending a complaint to a higher officer or government authority when the first person ignores it or misses the deadline**. Replace every confusing term across the entire frontend:

| Old Technical Term | New Plain-English Label (Use Everywhere) |
| :--- | :--- |
| `Escalated` | `Sent to Higher Authority` |
| `Overdue · Escalated` / `SLA Breached` | `Late · Sent to Higher Authority` |
| `Escalate to FSSAI` / `Escalate to CPGRAMS` | `Report to Food Safety (FSSAI)` / `Report to Govt Helpline (CPGRAMS)` |
| `Official Escalation Authority` | `Higher Authority Backup` |
| `SLA On-Time %` / `MTTR` | `Fixed On Time` / `Avg Fix Time` |
| `Duplicates Merged` | `Similar Reports Combined` |
| `Official Emails / Calls Dispatched` | `Alerts Sent to Owners & Officers` |
| `PS15 · Dual-Sector` | `Public & Private` |
| `Live API :8000` / `Live Sync` | `System Online` |
| `Resolution Lifecycle Progress` | `Fix Progress` (`Reported → Contact Found → Alert Sent → Team Assigned → Fixing Now → Fixed → Verified`) |
| `Place ID` / `logged_offline` / `mailto:` / `tel:` | Hide internal IDs; use **`Send Email with Attachment`**, **`Send on WhatsApp`**, **`Call to Raise Dispute`** |

---

## 2. Real Supabase Authentication Connected to FastAPI Backend

### Frontend (`frontend/src/lib/supabase.ts` + `src/app/login/page.tsx`)
- Install `@supabase/supabase-js` and initialize with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Build a clean Light/Dark Bento **Sign In / Sign Up** page (`/login`) with Email + Password and a simple Role Picker:
  - `Citizen / Student`
  - `PG / Shop Owner`
  - `Campus / City Officer`
- Attach `Authorization: Bearer <supabase_access_token>` automatically on authenticated API calls (`POST /api/issues`, `POST /api/pgs`, `POST /api/tickets/{id}/dispatch`, `PATCH /api/tickets/{id}/status`).
- Add a **"My Complaints"** filter on the dashboard so logged-in users track their own reports easily.

### Backend (`backend/services/auth_service.py`)
- Verify `Authorization: Bearer <token>` against `{SUPABASE_URL}/auth/v1/user` using `httpx` and `SUPABASE_SERVICE_KEY` (already set on Render—zero extra secret needed).
- Create `user_profiles` table in PostgreSQL/SQLite (`id`, `email`, `full_name`, `role`, `phone`, `created_at`).

---

## 3. Research: How Attachment Complaints Work Across Email, Phone Numbers & Higher Authorities

Using real local PG listings from Google Maps (e.g., **Aadhya Elite PG**, Sholinganallur, Chennai — Phone `074060 63344`, Blogsite `aadhyaelitepg.blogspot.com`), EcoResolve handles every contact channel cleanly:

| Channel | How Attachment Complaints Work | Why It's Included |
| :--- | :--- | :--- |
| **1. Official Email with Photo & PDF Attachment (Best Primary Channel)** | Backend scans the PG/venue's **blogsite or website** (e.g., `aadhyaelitepg.blogspot.com`, `/contact`, `/about`, footer) + Google Maps / directory for official email(s). Dispatches a formal complaint email **with the issue photo & ticket PDF attached** via [Resend](https://resend.com/features/email-api) (`attachments` API). | Creates a permanent timestamped paper trail with full photo proof attached. |
| **2. Phone Number Attachment Complaint (WhatsApp + Call Dispute)** | **Attachment via Phone Number:** Standard phone calls can't carry photos, so EcoResolve pairs the collected phone number with **1-Click WhatsApp (`https://wa.me/91<number>?text=...`)** pre-filled with the formal complaint + a **direct clickable public Supabase photo & PDF evidence link** (and optional Meta WhatsApp Cloud API hook for automated media delivery). **Voice Dispute:** One-tap `tel:+91<number>` button to call and raise a dispute directly. | Most Indian PG owners and wardens respond fastest on WhatsApp and phone calls. |
| **3. Multiple Phone Numbers (`Show more`)** | Extracts and stores **all** phone numbers found across Google Maps, the PG's blogsite/website, and manual entries (`owner_phones: JSON array`, e.g., Owner, Warden, Reception). Displays the primary number prominently + a clean **`Show more numbers (+N)`** expandable list. | Prevents dead ends when one number is switched off or belongs only to reception. |
| **4. Manual PG / Hostel Entry** | Any resident can click **"+ Add PG / Hostel Manually"** to enter PG Name, Address, Website/Blogsite or Maps Link, Multiple Phone Numbers, and Owner Email → saved permanently to Supabase **`pg_directory`** for all future residents. | Covers small local PGs and hostels not listed with emails online. |
| **5. Next-Level Action ("Report to Higher Authority")** | If the PG/private accommodation does **not respond** to Email or Phone/WhatsApp past the fix deadline (default 24h), EcoResolve unlocks the **Higher Authority Modal** with a downloadable **Full Evidence Pack (PDF + Photos + Contact Attempt Log)** and 1-click handoff to: **[FSSAI Food Safety Connect](https://fssai.gov.in/food-safety-connect)** (`1800112100`, for food/kitchen hygiene), **[National Consumer Helpline (1915)](https://consumerhelpline.gov.in/)** (WhatsApp `8800001915`, for water/power/rent/amenity disputes), and **Local Municipal Corporation / [CPGRAMS](https://pgportal.gov.in/)** (e.g., Chennai `1913` for sanitation/safety). | Gives residents real leverage when private owners ignore complaints. |

---

## 4. Database Schema & Backend Endpoints for PG/Hostel Module

### New Table (`pg_directory` — PostgreSQL + SQLite fallback)

```sql
CREATE TABLE IF NOT EXISTS pg_directory (
    id TEXT PRIMARY KEY,
    pg_name TEXT NOT NULL,
    address TEXT NOT NULL,
    area TEXT,
    owner_name TEXT,
    primary_phone TEXT,
    additional_phones TEXT DEFAULT '[]',   -- JSON array of {label, number} for "Show more"
    owner_email TEXT,
    website_or_blog_url TEXT,
    google_maps_url TEXT,
    verified_by_owner BOOLEAN DEFAULT FALSE,
    created_by TEXT,
    created_at TEXT NOT NULL
);
```

### New Backend Endpoints
- `GET /api/pgs?q=...` — Search saved PGs/Hostels (seeded with sample Chennai PGs including `Aadhya Elite PG` Sholinganallur demo entry with `074060 63344` and `aadhyaelitepg.blogspot.com`).
- `POST /api/pgs` — Save a manually entered PG/Hostel (with multiple phone numbers, email, blogsite/Maps link) permanently into `pg_directory`.
- `POST /api/pgs/extract-contact` — Given a pasted **website/blogsite URL** (like `https://aadhyaelitepg.blogspot.com`) or Google Maps share link, fetches the page with `httpx` + `BeautifulSoup` to extract **all email addresses**, **all Indian phone numbers (`+91` / 10-digit)**, and **WhatsApp links (`wa.me`)**.
- `POST /api/tickets/{id}/dispatch` (upgraded) — Supports `channel="email"` (sends via [Resend](https://resend.com/fastapi) **with photo & PDF evidence attached**), `channel="whatsapp"` (returns `https://wa.me/91...` pre-filled with the public photo/PDF evidence URL), and `channel="call"` (logs call dispute attempt for the Higher Authority audit trail).
- `GET /api/tickets/{id}/evidence-pack.pdf` — Generates a downloadable **Full Evidence Pack PDF** (issue description, photo proof, timestamps, and proof of unanswered email/call attempts) ready to submit to FSSAI / NCH 1915 / Municipal Helpline.

---

## 5. Three Frontend Modals to Build (Light-Mode Bento + Dark Mode Support)

1. **`PgComplaintModal.tsx` (Send Complaint to PG Owner):**
   - Shows PG Name, Address, Website/Blogsite link, Primary Phone + expandable **`Show more numbers (+N)`** list, and Resolved Email.
   - 3 clear action buttons: **`Send Email with Photo Attachment`**, **`Send Photo Link on WhatsApp`**, and **`Call to Raise Dispute`**.
2. **`ManualPgModal.tsx` (Add PG / Hostel Manually + Auto-Scan):**
   - Inputs: PG/Hostel Name, Google Maps or Blogsite Link + inline **`Auto-Scan Contacts`** button, Multiple Phone Numbers (`+ Add another number`), Owner Email (optional), and Full Address.
   - Saves permanently to `pg_directory` in Supabase.
3. **`HigherAuthorityModal.tsx` (No Reply? Report to Higher Authority):**
   - Triggered when owner doesn't reply past deadline (or manually clicked if urgent).
   - Displays 3 clean cards (**Food Safety — FSSAI `1800-112-100`**, **Consumer Helpline — NCH `1915`**, **City Helpline — `1913` / CPGRAMS**) + **`Download Full Evidence Pack (PDF + Photos)`**.

---

## 6. Single Copy-Paste Prompt for Google Antigravity

Paste this single prompt into **Antigravity**:

```text
Read @PHASE2_UPGRADE.md and upgrade D:\Ecoresolve end-to-end (keeping Light-Mode Bento Grid + Dark Mode Toggle):
1. Plain-English UI Everywhere: Remove all remaining jargon across frontend/ ("Escalate/Escalated", "SLA", "MTTR", "PS15", raw ISO timestamps, "Place ID", "logged_offline", "mailto:", "tel:") using the exact plain-English table in @PHASE2_UPGRADE.md.
2. Real Supabase Login + Backend Sync: Add `@supabase/supabase-js` Email/Password login & role signup (`/login`), verify Bearer tokens in FastAPI (`backend/services/auth_service.py` via `SUPABASE_URL/auth/v1/user`), add `user_profiles` table, and add a "My Complaints" filter.
3. PG & Hostel Multi-Channel Complaint System:
   - Add `pg_directory` table (PostgreSQL + SQLite fallback) supporting `primary_phone` + `additional_phones` JSON array, `owner_email`, `website_or_blog_url`, and `google_maps_url`.
   - Implement `GET /api/pgs`, `POST /api/pgs`, `POST /api/pgs/extract-contact` (crawls pasted website/blogsite URLs like `blogspot.com` for emails, multiple phone numbers, and WhatsApp links), upgraded `POST /api/tickets/{id}/dispatch` (Resend email WITH photo/PDF attachment + `wa.me` WhatsApp evidence-link + call dispute logging), and `GET /api/tickets/{id}/evidence-pack.pdf`.
   - Build the 3 Light/Dark Bento modals: `PgComplaintModal.tsx` (with expandable "Show more numbers" + Email Attachment + WhatsApp Photo Link + Call Dispute), `ManualPgModal.tsx` (with "Auto-Scan Contacts" + "+ Add another number"), and `HigherAuthorityModal.tsx` (FSSAI / NCH 1915 / City Helpline + Download Evidence Pack PDF).
4. Verify & Push: Run `pytest` in backend/ and `npm run build` in frontend/, fix any errors, commit, and push to GitHub so Render and Vercel auto-deploy.
```
