"""Dual-sector analytics, recurring faults, department scorecards, and eco-savings aggregation."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional

from config import IST
from db.database import fetch_tickets, get_connection
from schemas import (
    AnalyticsKpis,
    AnalyticsResponse,
    DepartmentScorecardItem,
    EcoTimelinePoint,
    HotspotPin,
    RecurringFaultItem,
    SectorMetrics,
    ServiceSector,
    TicketResponse,
)


def _resolution_hours(t: TicketResponse) -> Optional[float]:
    if not t.resolved_at:
        return None
    try:
        start = datetime.fromisoformat(t.created_at)
        end = datetime.fromisoformat(t.resolved_at)
        return max(0.2, round((end - start).total_seconds() / 3600.0, 2))
    except Exception:
        return None


def _compute_sector_metrics(sector: ServiceSector, tickets: List[TicketResponse]) -> SectorMetrics:
    sub = [t for t in tickets if t.service_sector == sector]
    total = len(sub)
    resolved = [t for t in sub if t.status in ("Resolved", "Verified")]
    open_cnt = total - len(resolved)
    on_time = sum(1 for t in sub if not t.sla.is_breached)
    sla_pct = round((on_time / total) * 100.0, 1) if total else 100.0
    durations = [h for h in (_resolution_hours(t) for t in resolved) if h is not None]
    avg_hrs = round(sum(durations) / len(durations), 2) if durations else 0.0
    water = round(sum(t.eco_impact.total_saved_estimate for t in sub if t.eco_impact.resource_type == "water"), 1)
    power = round(sum(t.eco_impact.total_saved_estimate for t in sub if t.eco_impact.resource_type == "electricity"), 1)
    return SectorMetrics(
        sector=sector,
        total_tickets=total,
        open_tickets=open_cnt,
        resolved_tickets=len(resolved),
        sla_on_time_percent=sla_pct,
        avg_resolution_hours=avg_hrs,
        water_saved_liters=water,
        power_saved_kwh=power,
    )


async def get_analytics(
    sector: str = "all",
    db_path: Optional[Path] = None,
) -> AnalyticsResponse:
    """Compute dual-sector analytics, recurring faults, hotspot map pins, and eco-savings."""
    all_tickets = await fetch_tickets(db_path=db_path, sector="all")
    filtered = (
        [t for t in all_tickets if t.service_sector == sector]
        if sector in ("public", "private")
        else all_tickets
    )

    conn = await get_connection(db_path)
    try:
        if sector in ("public", "private"):
            cur = await conn.execute(
                """
                SELECT COUNT(*) AS cnt FROM dispatches d
                JOIN tickets t ON d.ticket_id = t.ticket_id
                WHERE t.service_sector = ?
                """,
                (sector,),
            )
        else:
            cur = await conn.execute("SELECT COUNT(*) AS cnt FROM dispatches")
        row = await cur.fetchone()
        dispatch_count = int(row["cnt"]) if row else 0
    finally:
        await conn.close()

    total_tickets = len(filtered)
    resolved_list = [t for t in filtered if t.status in ("Resolved", "Verified")]
    resolved_count = len(resolved_list)
    open_count = total_tickets - resolved_count
    total_reports = sum(t.duplicate_cluster.merged_report_count for t in filtered)
    duplicates_merged = sum(max(0, t.duplicate_cluster.merged_report_count - 1) for t in filtered)

    water_saved = round(
        sum(t.eco_impact.total_saved_estimate for t in filtered if t.eco_impact.resource_type == "water"),
        1,
    )
    power_saved = round(
        sum(t.eco_impact.total_saved_estimate for t in filtered if t.eco_impact.resource_type == "electricity"),
        1,
    )
    active_water_hr = round(
        sum(
            t.eco_impact.estimated_waste_per_hour
            for t in filtered
            if t.status not in ("Resolved", "Verified") and t.eco_impact.resource_type == "water"
        ),
        1,
    )
    active_power_hr = round(
        sum(
            t.eco_impact.estimated_waste_per_hour
            for t in filtered
            if t.status not in ("Resolved", "Verified") and t.eco_impact.resource_type == "electricity"
        ),
        1,
    )
    on_time = sum(1 for t in filtered if not t.sla.is_breached)
    sla_pct = round((on_time / total_tickets) * 100.0, 1) if total_tickets else 100.0
    durations = [h for h in (_resolution_hours(t) for t in resolved_list) if h is not None]
    avg_res_hrs = round(sum(durations) / len(durations), 2) if durations else 0.0

    kpis = AnalyticsKpis(
        total_tickets=total_tickets,
        open_tickets=open_count,
        resolved_tickets=resolved_count,
        duplicates_merged=duplicates_merged,
        total_reports_received=total_reports,
        water_saved_liters=water_saved,
        power_saved_kwh=power_saved,
        active_waste_water_per_hour=active_water_hr,
        active_waste_power_per_hour=active_power_hr,
        official_dispatches_count=max(dispatch_count, sum(1 for t in filtered if t.dispatch.email_dispatched)),
        sla_on_time_percent=sla_pct,
        avg_resolution_hours=avg_res_hrs,
    )

    sector_breakdown = [
        _compute_sector_metrics("public", all_tickets),
        _compute_sector_metrics("private", all_tickets),
    ]

    # Recurring faults by category
    cat_map: Dict[str, List[TicketResponse]] = defaultdict(list)
    for t in filtered:
        cat_map[t.category].append(t)

    recurring_faults = sorted(
        [
            RecurringFaultItem(
                category=cat,
                count=len(items),
                public_count=sum(1 for i in items if i.service_sector == "public"),
                private_count=sum(1 for i in items if i.service_sector == "private"),
                avg_priority_score=round(sum(i.priority_score for i in items) / len(items), 1),
            )
            for cat, items in cat_map.items()
        ],
        key=lambda x: x.count,
        reverse=True,
    )

    # Department / Venue response scorecard
    auth_map: Dict[tuple[str, ServiceSector], List[TicketResponse]] = defaultdict(list)
    for t in filtered:
        auth_map[(t.assigned_authority, t.service_sector)].append(t)

    department_scorecard = sorted(
        [
            DepartmentScorecardItem(
                authority=auth,
                service_sector=sec,
                total_tickets=len(items),
                resolved_tickets=sum(1 for i in items if i.status in ("Resolved", "Verified")),
                sla_on_time_percent=round(
                    (sum(1 for i in items if not i.sla.is_breached) / len(items)) * 100.0, 1
                ),
                avg_resolution_hours=(
                    round(
                        sum(h for h in (_resolution_hours(i) for i in items) if h is not None)
                        / max(1, sum(1 for i in items if _resolution_hours(i) is not None)),
                        2,
                    )
                    if any(_resolution_hours(i) is not None for i in items)
                    else 0.0
                ),
            )
            for (auth, sec), items in auth_map.items()
        ],
        key=lambda x: (x.sla_on_time_percent, x.resolved_tickets),
        reverse=True,
    )

    hotspots = [
        HotspotPin(
            ticket_id=t.ticket_id,
            title=t.title,
            venue_name=t.location.venue_name,
            service_sector=t.service_sector,
            category=t.category,
            priority=t.priority,
            priority_score=t.priority_score,
            status=t.status,
            lat=t.location.lat,
            lng=t.location.lng,
            merged_report_count=t.duplicate_cluster.merged_report_count,
        )
        for t in filtered
    ]

    # 7-day eco savings trend anchored to current savings
    today = datetime.now(IST).date()
    weights = [0.08, 0.11, 0.12, 0.14, 0.16, 0.18, 0.21]
    eco_timeline = [
        EcoTimelinePoint(
            date=(today - timedelta(days=6 - idx)).isoformat(),
            water_saved_liters=round(water_saved * w, 1),
            power_saved_kwh=round(power_saved * w, 1),
        )
        for idx, w in enumerate(weights)
    ]

    return AnalyticsResponse(
        sector_filter=sector,
        kpis=kpis,
        sector_breakdown=sector_breakdown,
        recurring_faults=recurring_faults,
        department_scorecard=department_scorecard,
        hotspots=hotspots,
        eco_timeline=eco_timeline,
    )
