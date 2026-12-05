"""Private Venue Reputation Shield business logic (claim venue & pre-escalation fix workflow)."""

from __future__ import annotations

from pathlib import Path
from typing import Dict, List, Optional

from db.database import (
    create_notification,
    fetch_claimed_venues,
    fetch_tickets,
    get_connection,
    now_ist_iso,
    upsert_claimed_venue,
)
from schemas import (
    ClaimVenueRequest,
    ClaimedVenueInfo,
    TicketResponse,
    VenueShieldResponse,
)


def _matches_venue(ticket: TicketResponse, claimed_row: Dict[str, object]) -> bool:
    if ticket.location.place_id and claimed_row.get("place_id"):
        if ticket.location.place_id == str(claimed_row["place_id"]):
            return True
    v_name = str(claimed_row.get("venue_name") or "").strip().lower()
    t_name = ticket.location.venue_name.strip().lower()
    if not v_name or not t_name:
        return False
    return v_name in t_name or t_name in v_name


def _build_claimed_venue_info(
    row: Dict[str, object],
    private_tickets: List[TicketResponse],
) -> ClaimedVenueInfo:
    matched = [t for t in private_tickets if _matches_venue(t, row)]
    open_cnt = sum(1 for t in matched if t.status not in ("Resolved", "Verified"))
    prevented_cnt = sum(
        1
        for t in matched
        if t.status in ("Resolved", "Verified") and not t.sla.is_breached
    )
    return ClaimedVenueInfo(
        place_id=str(row["place_id"]),
        venue_name=str(row["venue_name"]),
        venue_type=str(row["venue_type"]),
        formatted_address=str(row.get("formatted_address") or ""),
        owner_name=str(row["owner_name"]),
        owner_email=str(row["owner_email"]),
        owner_phone=str(row.get("owner_phone") or ""),
        private_window_hours=int(row.get("private_window_hours") or 12),
        verified_badge=bool(row.get("verified_badge", 1)),
        claimed_at=str(row["claimed_at"]),
        open_private_tickets=open_cnt,
        resolved_before_escalation=prevented_cnt,
        shield_tickets=matched,
    )


async def get_venue_shield_overview(
    db_path: Optional[Path] = None,
) -> VenueShieldResponse:
    """Return all Reputation Shield claimed venues and unmatched private-sector complaints."""
    claimed_rows = await fetch_claimed_venues(db_path=db_path)
    private_tickets = await fetch_tickets(db_path=db_path, sector="private")

    claimed_infos = [
        _build_claimed_venue_info(row, private_tickets) for row in claimed_rows
    ]
    matched_ids = {
        t.ticket_id for venue in claimed_infos for t in venue.shield_tickets
    }
    unclaimed_tickets = [
        t for t in private_tickets if t.ticket_id not in matched_ids
    ]
    prevented_total = sum(v.resolved_before_escalation for v in claimed_infos)

    return VenueShieldResponse(
        claimed_venues=claimed_infos,
        unclaimed_private_tickets=unclaimed_tickets,
        total_protected_venues=len(claimed_infos),
        total_prevented_escalations=prevented_total,
    )


async def claim_private_venue(
    payload: ClaimVenueRequest,
    db_path: Optional[Path] = None,
) -> ClaimedVenueInfo:
    """Claim a private venue dashboard so owners get a private fix window prior to escalation."""
    saved = await upsert_claimed_venue(payload, db_path=db_path)
    private_tickets = await fetch_tickets(db_path=db_path, sector="private")
    info = _build_claimed_venue_info(saved, private_tickets)

    conn = await get_connection(db_path)
    try:
        ref_ticket_id = info.shield_tickets[0].ticket_id if info.shield_tickets else "SHIELD"
        await create_notification(
            conn,
            ticket_id=ref_ticket_id,
            service_sector="private",
            notif_type="shield_claimed",
            title=f"Reputation Shield Activated: {info.venue_name}",
            message=(
                f"{info.owner_name} ({info.owner_email}) claimed {info.private_window_hours}h "
                f"private fix protection for {info.venue_name}."
            ),
            created_at=now_ist_iso(),
        )
        await conn.commit()
    finally:
        await conn.close()

    return info
