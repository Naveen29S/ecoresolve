"""Seeds 12 realistic Public and Private sector tickets for EcoResolve."""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import quote

from config import IST, SLA_HOURS_BY_PRIORITY, resolve_escalation_channel
from db.database import create_notification, get_connection, init_db, insert_report_row, insert_ticket_row
from services.pg_directory_service import ensure_pg_seed


def _iso(dt: datetime) -> str:
    return dt.replace(microsecond=0).isoformat()


def _mailto(email: Optional[str], subject: str, body: str) -> str:
    target = email or ""
    return f"mailto:{target}?subject={quote(subject)}&body={quote(body)}"


def _tel(phone: Optional[str]) -> Optional[str]:
    if not phone:
        return None
    cleaned = "".join(ch for ch in phone if ch.isdigit() or ch == "+")
    return f"tel:{cleaned}" if cleaned else None


def _build_seed_tickets(now: datetime) -> List[Dict[str, Any]]:
    """Return 12 curated dual-sector tickets (6 Public, 6 Private)."""
    specs = [
        # --- 6 PUBLIC SECTOR TICKETS ---
        {
            "ticket_id": "ECO-2041",
            "service_sector": "public",
            "venue_type": "public_university",
            "title": "Main Water Supply Pipe Burst at Anna University Block C",
            "description": "Pressurized 4-inch riser pipe leaking continuously near Civil Engineering Block C corridor.",
            "category": "Plumbing / Water",
            "assigned_authority": "Anna University Estate & Plumbing Dept",
            "priority": "Urgent",
            "priority_score": 91,
            "status": "In Progress",
            "place_id": "ChIJ_public_anna_univ_block_c",
            "venue_name": "Anna University Guindy Campus - Block C",
            "formatted_address": "12 Sardar Patel Rd, Guindy, Chennai, Tamil Nadu 600025",
            "lat": 13.0109,
            "lng": 80.2354,
            "official_phone": "+91 44 2235 7004",
            "official_email": "estates.maintenance@annauniv.edu",
            "website_uri": "https://www.annauniv.edu",
            "contact_source": "official_directory",
            "ward_name": "Zone 13 · Ward 170 (Guindy & Adyar)",
            "email_dispatched": 1,
            "merged_report_count": 5,
            "resource_type": "water",
            "estimated_waste_per_hour": 60.0,
            "eco_unit": "liters",
            "total_saved_estimate": 240.0,
            "created_offset_hours": -2.5,
            "resolved_offset_hours": None,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "High - Slippery walkway & structural dampness",
        },
        {
            "ticket_id": "ECO-2042",
            "service_sector": "public",
            "venue_type": "public_subway",
            "title": "Flooded Pedestrian Subway & Failing Drainage Pump at Kathipara",
            "description": "Knee-deep stormwater pooling inside pedestrian underpass with exposed electrical pump junction.",
            "category": "Roads / Infrastructure",
            "assigned_authority": "GCC Stormwater & Highways Engineering Wing",
            "priority": "Critical",
            "priority_score": 96,
            "status": "Dispatched",
            "place_id": "ChIJ_public_kathipara_subway",
            "venue_name": "Guindy Kathipara Pedestrian Subway",
            "formatted_address": "Kathipara Junction Underpass, Guindy, Chennai, Tamil Nadu 600032",
            "lat": 13.0074,
            "lng": 80.2038,
            "official_phone": "1913",
            "official_email": "stormwater.zone13@chennaicorporation.gov.in",
            "website_uri": "https://chennaicorporation.gov.in",
            "contact_source": "official_directory",
            "ward_name": "Zone 13 · Ward 170 (Guindy & Adyar)",
            "email_dispatched": 1,
            "merged_report_count": 9,
            "resource_type": "water",
            "estimated_waste_per_hour": 120.0,
            "eco_unit": "liters",
            "total_saved_estimate": 180.0,
            "created_offset_hours": -1.2,
            "resolved_offset_hours": None,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "Critical - Electrocution & commuter fall hazard",
        },
        {
            "ticket_id": "ECO-2043",
            "service_sector": "public",
            "venue_type": "public_road",
            "title": "Deep Road Pothole & Faulty LED Streetlight Array on Anna Salai",
            "description": "Wide carriageway pothole causing traffic bottleneck plus 3 daytime-stuck streetlights.",
            "category": "Roads / Infrastructure",
            "assigned_authority": "Municipal Roads & Streetlight Division",
            "priority": "High",
            "priority_score": 78,
            "status": "Assigned",
            "place_id": "ChIJ_public_anna_salai_road",
            "venue_name": "Anna Salai Arterial Road Segment 4",
            "formatted_address": "Anna Salai near Little Mount Signal, Chennai, Tamil Nadu 600015",
            "lat": 13.0148,
            "lng": 80.2244,
            "official_phone": "1913",
            "official_email": "roads.zone13@chennaicorporation.gov.in",
            "website_uri": "https://chennaicorporation.gov.in",
            "contact_source": "official_directory",
            "ward_name": "Zone 13 · Ward 170 (Guindy & Adyar)",
            "email_dispatched": 1,
            "merged_report_count": 4,
            "resource_type": "electricity",
            "estimated_waste_per_hour": 0.8,
            "eco_unit": "kWh",
            "total_saved_estimate": 6.4,
            "created_offset_hours": -4.0,
            "resolved_offset_hours": None,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "High - Two-wheeler skidding risk",
        },
        {
            "ticket_id": "ECO-2044",
            "service_sector": "public",
            "venue_type": "public_hospital",
            "title": "Outpatient Ward Washroom Drainage Overflow at Govt General Hospital",
            "description": "Blocked floor drain and running flush valve causing unhygienic stagnation near OPD waiting hall.",
            "category": "Sanitation / Waste",
            "assigned_authority": "Govt Hospital Sanitation & PWD Engineering Cell",
            "priority": "Urgent",
            "priority_score": 89,
            "status": "Dispatched",
            "place_id": "ChIJ_public_rgggh_hospital",
            "venue_name": "Rajiv Gandhi Government General Hospital",
            "formatted_address": "EVR Periyar Salai, Park Town, Chennai, Tamil Nadu 600003",
            "lat": 13.0812,
            "lng": 80.2764,
            "official_phone": "+91 44 2530 5000",
            "official_email": "rmo.grievance@rgggh.tn.gov.in",
            "website_uri": "https://www.mmc.ac.in",
            "contact_source": "official_directory",
            "ward_name": "Zone 5 · Ward 58 (Park Town & Central)",
            "email_dispatched": 1,
            "merged_report_count": 6,
            "resource_type": "water",
            "estimated_waste_per_hour": 25.0,
            "eco_unit": "liters",
            "total_saved_estimate": 75.0,
            "created_offset_hours": -2.0,
            "resolved_offset_hours": None,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "High - Patient infection & sanitation risk",
        },
        {
            "ticket_id": "ECO-2045",
            "service_sector": "public",
            "venue_type": "public_school",
            "title": "Classroom Switchboard Short-Circuit at Saidapet Govt High School",
            "description": "Damaged main isolator keeping 12 classroom tube lights and fans stuck on overnight.",
            "category": "Electrical",
            "assigned_authority": "PWD School Electrical & Infrastructure Wing",
            "priority": "High",
            "priority_score": 74,
            "status": "Resolved",
            "place_id": "ChIJ_public_govt_school_saidapet",
            "venue_name": "Government Higher Secondary School, Saidapet",
            "formatted_address": "38 Anna Salai, Saidapet, Chennai, Tamil Nadu 600015",
            "lat": 13.0213,
            "lng": 80.2231,
            "official_phone": "+91 44 2435 1180",
            "official_email": "hm.ghss.saidapet@tnschools.gov.in",
            "website_uri": "https://tnschools.gov.in",
            "contact_source": "official_directory",
            "ward_name": "Zone 13 · Ward 170 (Guindy & Adyar)",
            "email_dispatched": 1,
            "merged_report_count": 3,
            "resource_type": "electricity",
            "estimated_waste_per_hour": 2.4,
            "eco_unit": "kWh",
            "total_saved_estimate": 57.6,
            "created_offset_hours": -18.0,
            "resolved_offset_hours": -14.0,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "Moderate - Fire hazard mitigated",
        },
        {
            "ticket_id": "ECO-2046",
            "service_sector": "public",
            "venue_type": "public_building",
            "title": "Overflowing Public Compactor Bin Outside Guindy Taluk Office",
            "description": "Uncollected mixed municipal waste blocking pedestrian entrance at Guindy Taluk Office.",
            "category": "Sanitation / Waste",
            "assigned_authority": "GCC Solid Waste & Civic Facility Unit",
            "priority": "Medium",
            "priority_score": 58,
            "status": "Reported",
            "place_id": "ChIJ_public_guindy_taluk_office",
            "venue_name": "Guindy Taluk Government Office",
            "formatted_address": "GST Road, Guindy Industrial Estate, Chennai, Tamil Nadu 600032",
            "lat": 13.0089,
            "lng": 80.2121,
            "official_phone": "+91 44 2250 1402",
            "official_email": "tahsildar.guindy@tn.gov.in",
            "website_uri": "https://chennai.nic.in",
            "contact_source": "official_directory",
            "ward_name": "Zone 13 · Ward 170 (Guindy & Adyar)",
            "email_dispatched": 0,
            "merged_report_count": 2,
            "resource_type": "none",
            "estimated_waste_per_hour": 0.0,
            "eco_unit": "none",
            "total_saved_estimate": 0.0,
            "created_offset_hours": -3.0,
            "resolved_offset_hours": None,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "Moderate - Vector breeding & odor",
        },
        # --- 6 PRIVATE SECTOR TICKETS ---
        {
            "ticket_id": "ECO-2048",
            "service_sector": "private",
            "venue_type": "private_hostel_pg",
            "title": "Continuous Overhead Water Tank Overflow at Sunrise Men's PG",
            "description": "Broken float valve causing 45L/hour rooftop water spillage down external stairwell.",
            "category": "Plumbing / Water",
            "assigned_authority": "Sunrise Men's PG Management",
            "priority": "Urgent",
            "priority_score": 92,
            "status": "Dispatched",
            "place_id": "ChIJ_sample_sunrise_pg",
            "venue_name": "Sunrise Men's PG & Hostel",
            "formatted_address": "14 Anna Salai, Guindy, Chennai, Tamil Nadu 600032",
            "lat": 13.0067,
            "lng": 80.2206,
            "official_phone": "+91 44 2234 5678",
            "official_email": "support@sunrisepg-demo.in",
            "website_uri": "https://sunrisepg-demo.in",
            "contact_source": "google_places_and_website_parser",
            "ward_name": None,
            "email_dispatched": 1,
            "merged_report_count": 7,
            "resource_type": "water",
            "estimated_waste_per_hour": 45.0,
            "eco_unit": "liters",
            "total_saved_estimate": 315.0,
            "created_offset_hours": -1.5,
            "resolved_offset_hours": None,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "High - Structural seepage & wasted drinking water",
        },
        {
            "ticket_id": "ECO-2049",
            "service_sector": "private",
            "venue_type": "private_campus",
            "title": "Tech Park Lab Wing HVAC Chiller Short-Cycling & Power Surge",
            "description": "Faulty rooftop HVAC thermostat wasting 6.5 kWh/hr and overheating computer lab racks.",
            "category": "Electrical",
            "assigned_authority": "SRM Campus Facilities & Energy Team",
            "priority": "High",
            "priority_score": 81,
            "status": "In Progress",
            "place_id": "ChIJ_private_srm_campus",
            "venue_name": "SRM Institute Private Campus - Tech Park",
            "formatted_address": "SRM Nagar, Potheri, Kattankulathur, Tamil Nadu 603203",
            "lat": 12.8230,
            "lng": 80.0444,
            "official_phone": "+91 44 2741 7000",
            "official_email": "facility.helpdesk@srmist-demo.edu.in",
            "website_uri": "https://www.srmist.edu.in",
            "contact_source": "google_places_and_website_parser",
            "ward_name": None,
            "email_dispatched": 1,
            "merged_report_count": 4,
            "resource_type": "electricity",
            "estimated_waste_per_hour": 6.5,
            "eco_unit": "kWh",
            "total_saved_estimate": 39.0,
            "created_offset_hours": -3.5,
            "resolved_offset_hours": None,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "High - Lab equipment thermal stress",
        },
        {
            "ticket_id": "ECO-2050",
            "service_sector": "private",
            "venue_type": "shopping_mall",
            "title": "West Atrium Escalator Fault & Blocked Fire-Exit Corridor",
            "description": "Stalled escalator motor drawing idle current while storage crates obstruct emergency exit B2.",
            "category": "Classroom / Facility",
            "assigned_authority": "Phoenix Mall Operations & Fire Safety Desk",
            "priority": "High",
            "priority_score": 84,
            "status": "Dispatched",
            "place_id": "ChIJ_private_phoenix_mall",
            "venue_name": "Phoenix Marketcity Mall",
            "formatted_address": "142 Velachery Main Rd, Indira Gandhi Nagar, Chennai, Tamil Nadu 600042",
            "lat": 12.9916,
            "lng": 80.2167,
            "official_phone": "+91 44 6651 3007",
            "official_email": "guestcare@phoenixmarketcity-demo.in",
            "website_uri": "https://www.phoenixmarketcity.com",
            "contact_source": "google_places_and_website_parser",
            "ward_name": None,
            "email_dispatched": 1,
            "merged_report_count": 3,
            "resource_type": "electricity",
            "estimated_waste_per_hour": 3.5,
            "eco_unit": "kWh",
            "total_saved_estimate": 14.0,
            "created_offset_hours": -2.2,
            "resolved_offset_hours": None,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "High - Fire exit obstruction",
        },
        {
            "ticket_id": "ECO-2051",
            "service_sector": "private",
            "venue_type": "restaurant",
            "title": "Kitchen Grease-Trap Backflow & Pest Hygiene Violation at Spice Garden",
            "description": "Uncovered kitchen drain overflowing near food-prep counter; ignored initial 2h warning.",
            "category": "Food Safety / Hygiene",
            "assigned_authority": "Spice Garden Restaurant Management",
            "priority": "Critical",
            "priority_score": 95,
            "status": "Escalated",
            "place_id": "ChIJ_private_spice_garden",
            "venue_name": "Spice Garden Family Restaurant",
            "formatted_address": "48 Velachery Bypass Rd, Guindy, Chennai, Tamil Nadu 600042",
            "lat": 12.9985,
            "lng": 80.2194,
            "official_phone": "+91 44 2245 8899",
            "official_email": "feedback@spicegarden-demo.in",
            "website_uri": "https://spicegarden-demo.in",
            "contact_source": "google_places_and_website_parser",
            "ward_name": None,
            "email_dispatched": 1,
            "merged_report_count": 5,
            "resource_type": "water",
            "estimated_waste_per_hour": 18.0,
            "eco_unit": "liters",
            "total_saved_estimate": 0.0,
            "created_offset_hours": -5.0,
            "resolved_offset_hours": None,
            "is_breached": 1,
            "escalation_level": 1,
            "safety_risk": "Critical - Public food safety & FSSAI compliance breach",
        },
        {
            "ticket_id": "ECO-2052",
            "service_sector": "private",
            "venue_type": "party_hall",
            "title": "Banquet Hall Split AC Condenser Leakage & Generator Load Fault",
            "description": "Heavy AC condensation dripping onto foyer lighting panel; repaired after 3h dispatch.",
            "category": "Electrical",
            "assigned_authority": "Royal Orchid Venue Engineering & Management",
            "priority": "High",
            "priority_score": 76,
            "status": "Resolved",
            "place_id": "ChIJ_private_royal_orchid_hall",
            "venue_name": "Royal Orchid Party & Marriage Hall",
            "formatted_address": "89 North Usman Rd, T. Nagar, Chennai, Tamil Nadu 600017",
            "lat": 13.0446,
            "lng": 80.2339,
            "official_phone": "+91 44 2815 4422",
            "official_email": "bookings@royalorchidhall-demo.in",
            "website_uri": "https://royalorchidhall-demo.in",
            "contact_source": "google_places_and_website_parser",
            "ward_name": None,
            "email_dispatched": 1,
            "merged_report_count": 2,
            "resource_type": "electricity",
            "estimated_waste_per_hour": 4.2,
            "eco_unit": "kWh",
            "total_saved_estimate": 67.2,
            "created_offset_hours": -12.0,
            "resolved_offset_hours": -8.5,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "Moderate - Wet electrical panel resolved",
        },
        {
            "ticket_id": "ECO-2053",
            "service_sector": "private",
            "venue_type": "supermarket",
            "title": "Dairy Chiller Aisle 4 Compressor Failure & Spoiled Stock Leakage",
            "description": "Refrigerated dairy display running warm at 14°C with gasket frost melt spilling into aisle.",
            "category": "Food Safety / Hygiene",
            "assigned_authority": "FreshMart Store Cold-Chain & Quality Team",
            "priority": "Urgent",
            "priority_score": 87,
            "status": "Assigned",
            "place_id": "ChIJ_private_freshmart_supermarket",
            "venue_name": "FreshMart Express Supermarket",
            "formatted_address": "22 LB Road, Adyar, Chennai, Tamil Nadu 600020",
            "lat": 13.0012,
            "lng": 80.2565,
            "official_phone": "+91 44 2441 7766",
            "official_email": "customercare@freshmart-demo.in",
            "website_uri": "https://freshmart-demo.in",
            "contact_source": "google_places_and_website_parser",
            "ward_name": None,
            "email_dispatched": 1,
            "merged_report_count": 3,
            "resource_type": "electricity",
            "estimated_waste_per_hour": 3.0,
            "eco_unit": "kWh",
            "total_saved_estimate": 12.0,
            "created_offset_hours": -1.8,
            "resolved_offset_hours": None,
            "is_breached": 0,
            "escalation_level": 0,
            "safety_risk": "High - Dairy spoilage & slip hazard",
        },
    ]

    records: List[Dict[str, Any]] = []
    for item in specs:
        created_dt = now + timedelta(hours=item["created_offset_hours"])
        sla_hours = SLA_HOURS_BY_PRIORITY[item["priority"]]
        deadline_dt = created_dt + timedelta(hours=sla_hours)
        resolved_dt = (
            now + timedelta(hours=item["resolved_offset_hours"])
            if item["resolved_offset_hours"] is not None
            else None
        )
        updated_dt = resolved_dt or (created_dt + timedelta(minutes=25))
        dispatch_dt = created_dt + timedelta(minutes=4) if item["email_dispatched"] else None

        escalation = resolve_escalation_channel(
            item["service_sector"], item["venue_type"], item["category"]
        )
        subject = f"[EcoResolve #{item['ticket_id']}] {item['priority']} {item['category']} Issue at {item['venue_name']}"
        body = (
            f"Official Complaint Notice ({item['ticket_id']})\n"
            f"Venue: {item['venue_name']} ({item['formatted_address']})\n"
            f"Issue: {item['title']}\n"
            f"Details: {item['description']}\n"
            f"Merged Citizen Reports: {item['merged_report_count']}\n"
            f"SLA Deadline: {_iso(deadline_dt)}"
        )

        timeline = [
            {
                "stage": "Reported",
                "timestamp": _iso(created_dt),
                "actor": "EcoResolve Zero-Form AI Triage",
                "note": f"Photo + geo report auto-classified as {item['service_sector'].upper()} / {item['category']}.",
            },
            {
                "stage": "Contact Resolved",
                "timestamp": _iso(created_dt + timedelta(seconds=15)),
                "actor": "Google Maps Places & Directory Resolver",
                "note": f"Resolved contact {item['official_email']} ({item['official_phone']}).",
            },
        ]
        if item["email_dispatched"]:
            timeline.append(
                {
                    "stage": "Dispatched",
                    "timestamp": _iso(dispatch_dt),
                    "actor": "EcoResolve Auto-Dispatcher",
                    "note": f"Formal complaint dispatched to {item['official_email']}.",
                }
            )
        if item["status"] in ("Assigned", "In Progress", "Resolved", "Verified"):
            timeline.append(
                {
                    "stage": "Assigned",
                    "timestamp": _iso(created_dt + timedelta(minutes=20)),
                    "actor": item["assigned_authority"],
                    "note": "Assigned to field maintenance crew.",
                }
            )
        if item["status"] in ("In Progress", "Resolved", "Verified"):
            timeline.append(
                {
                    "stage": "In Progress",
                    "timestamp": _iso(created_dt + timedelta(minutes=45)),
                    "actor": item["assigned_authority"],
                    "note": "Technician arrived on site and started repair.",
                }
            )
        if item["status"] == "Escalated":
            timeline.append(
                {
                    "stage": "Escalated",
                    "timestamp": _iso(deadline_dt + timedelta(minutes=5)),
                    "actor": "EcoResolve SLA Engine",
                    "note": f"SLA breached ({sla_hours}h window). Escalated to {escalation['escalation_portal']}.",
                }
            )
        if resolved_dt:
            timeline.append(
                {
                    "stage": "Resolved",
                    "timestamp": _iso(resolved_dt),
                    "actor": item["assigned_authority"],
                    "note": f"Fault repaired and verified. Estimated {item['total_saved_estimate']} {item['eco_unit']} saved.",
                }
            )

        ai_analysis = {
            "confidence": 0.94,
            "safety_risk": item["safety_risk"],
            "triage_mode": "seeded_gemini_triage",
            "bounding_boxes": [
                {"box_2d": [210, 180, 740, 810], "label": item["category"], "confidence": 0.92}
            ],
        }

        records.append(
            {
                "ticket_id": item["ticket_id"],
                "service_sector": item["service_sector"],
                "venue_type": item["venue_type"],
                "title": item["title"],
                "description": item["description"],
                "category": item["category"],
                "assigned_authority": item["assigned_authority"],
                "priority": item["priority"],
                "priority_score": item["priority_score"],
                "status": item["status"],
                "place_id": item["place_id"],
                "venue_name": item["venue_name"],
                "formatted_address": item["formatted_address"],
                "lat": item["lat"],
                "lng": item["lng"],
                "official_phone": item["official_phone"],
                "official_email": item["official_email"],
                "website_uri": item["website_uri"],
                "contact_source": item["contact_source"],
                "ward_name": item["ward_name"],
                "email_dispatched": item["email_dispatched"],
                "dispatch_timestamp": _iso(dispatch_dt) if dispatch_dt else None,
                "escalation_portal": escalation["escalation_portal"],
                "escalation_url": escalation["escalation_url"],
                "escalation_helpline": escalation["helpline"],
                "mailto_link": _mailto(item["official_email"], subject, body),
                "tel_link": _tel(item["official_phone"]),
                "dispatch_count": 1 if item["email_dispatched"] else 0,
                "is_merged": 1 if item["merged_report_count"] > 1 else 0,
                "merged_report_count": item["merged_report_count"],
                "master_ticket_id": item["ticket_id"],
                "resource_type": item["resource_type"],
                "estimated_waste_per_hour": item["estimated_waste_per_hour"],
                "eco_unit": item["eco_unit"],
                "total_saved_estimate": item["total_saved_estimate"],
                "deadline_iso": _iso(deadline_dt),
                "is_breached": item["is_breached"],
                "escalation_level": item["escalation_level"],
                "photo_url": None,
                "proof_photo_url": None,
                "voice_transcript": None,
                "ai_analysis_json": json.dumps(ai_analysis),
                "timeline_json": json.dumps(timeline),
                "created_at": _iso(created_dt),
                "updated_at": _iso(updated_dt),
                "resolved_at": _iso(resolved_dt) if resolved_dt else None,
            }
        )
    return records


async def seed_database(db_path: Optional[Path] = None) -> int:
    """Initialize schema, ensure PG directory samples exist, and seed 12 dual-sector tickets if empty."""
    await init_db(db_path)
    conn = await get_connection(db_path)
    try:
        await ensure_pg_seed(conn)
        await conn.commit()

        cursor = await conn.execute("SELECT COUNT(*) AS cnt FROM tickets")
        row = await cursor.fetchone()
        if row and row["cnt"] > 0:
            return 0

        now = datetime.now(IST)
        seed_records = _build_seed_tickets(now)

        for rec in seed_records:
            await insert_ticket_row(conn, rec)

            # Seed individual citizen/student reports matching merged_report_count
            for idx in range(rec["merged_report_count"]):
                reporter = f"Citizen Reporter #{idx + 1}" if rec["service_sector"] == "public" else f"Campus/Customer Reporter #{idx + 1}"
                await insert_report_row(
                    conn,
                    master_ticket_id=rec["ticket_id"],
                    reporter_name=reporter,
                    description=rec["description"],
                    place_id=rec["place_id"],
                    lat=rec["lat"],
                    lng=rec["lng"],
                    created_at=rec["created_at"],
                )

            # Seed dispatch audit log if dispatched
            if rec["email_dispatched"]:
                await conn.execute(
                    """
                    INSERT INTO dispatches (
                        dispatch_id, ticket_id, channel, delivery_status,
                        recipient_email, recipient_phone, subject, body_text,
                        mailto_link, tel_link, escalation_portal, escalation_url,
                        escalation_helpline, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        f"DSP-{rec['ticket_id']}-1",
                        rec["ticket_id"],
                        "email",
                        "logged_offline",
                        rec["official_email"],
                        rec["official_phone"],
                        f"[EcoResolve #{rec['ticket_id']}] {rec['priority']} {rec['category']} Issue at {rec['venue_name']}",
                        rec["description"],
                        rec["mailto_link"],
                        rec["tel_link"],
                        rec["escalation_portal"],
                        rec["escalation_url"],
                        rec["escalation_helpline"] or "1915",
                        rec["dispatch_timestamp"],
                    ),
                )

        # Seed realistic notifications for the Command Center bell
        await create_notification(
            conn,
            ticket_id="ECO-2051",
            service_sector="private",
            notif_type="sla_breach",
            title="SLA Breached — Escalated to FSSAI",
            message="Spice Garden Family Restaurant (ECO-2051) breached its 2h Critical SLA and was escalated to FSSAI Food Safety Connect.",
            created_at=_iso(now - timedelta(minutes=12)),
        )
        await create_notification(
            conn,
            ticket_id="ECO-2042",
            service_sector="public",
            notif_type="merge",
            title="9 Reports Merged at Kathipara Subway",
            message="Duplicate flooding reports merged into master ticket ECO-2042 (Critical · Stormwater Wing dispatched).",
            created_at=_iso(now - timedelta(minutes=25)),
        )
        await create_notification(
            conn,
            ticket_id="ECO-2048",
            service_sector="private",
            notif_type="dispatch",
            title="Official Email Dispatched to Sunrise Men's PG",
            message="7 merged reports of 45L/hr tank overflow sent to support@sunrisepg-demo.in (+91 44 2234 5678).",
            created_at=_iso(now - timedelta(minutes=40)),
        )
        await create_notification(
            conn,
            ticket_id="ECO-2045",
            service_sector="public",
            notif_type="resolved",
            title="Fault Resolved · 57.6 kWh Saved",
            message="Saidapet Govt High School electrical fault fixed by PWD Wing.",
            created_at=_iso(now - timedelta(hours=2)),
        )

        await conn.commit()
        return len(seed_records)
    finally:
        await conn.close()
