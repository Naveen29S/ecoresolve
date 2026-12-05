"""SLA tracking, automatic escalation, and status/eco-savings updates."""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional

from config import IST, SLA_HOURS_BY_PRIORITY
from db.database import create_notification, get_connection, now_ist_iso, row_to_ticket
from schemas import TicketResponse, TicketStatusUpdateRequest


def compute_sla_deadline(created_at_iso: str, priority: str) -> str:
    dt = datetime.fromisoformat(created_at_iso)
    hours = SLA_HOURS_BY_PRIORITY.get(priority, 24)
    return (dt + timedelta(hours=hours)).replace(microsecond=0).isoformat()


async def evaluate_sla_breaches(db_path: Optional[Path] = None) -> int:
    """Flag open tickets past their SLA deadline and trigger escalation notifications."""
    conn = await get_connection(db_path)
    escalated_count = 0
    try:
        now = datetime.now(IST)
        now_iso = now.replace(microsecond=0).isoformat()
        cur = await conn.execute(
            "SELECT * FROM tickets WHERE status NOT IN ('Resolved', 'Verified', 'Escalated')"
        )
        rows = await cur.fetchall()
        for row in rows:
            deadline = datetime.fromisoformat(row["deadline_iso"])
            if now > deadline and not row["is_breached"]:
                timeline = json.loads(row["timeline_json"] or "[]")
                timeline.append(
                    {
                        "stage": "Escalated",
                        "timestamp": now_iso,
                        "actor": "EcoResolve SLA Engine",
                        "note": f"SLA deadline breached; escalated to {row['escalation_portal']}.",
                    }
                )
                await conn.execute(
                    """
                    UPDATE tickets
                    SET is_breached = 1,
                        escalation_level = escalation_level + 1,
                        status = 'Escalated',
                        timeline_json = ?,
                        updated_at = ?
                    WHERE ticket_id = ?
                    """,
                    (json.dumps(timeline), now_iso, row["ticket_id"]),
                )
                await create_notification(
                    conn,
                    ticket_id=row["ticket_id"],
                    service_sector=row["service_sector"],
                    notif_type="sla_breach",
                    title=f"SLA Breached — {row['ticket_id']}",
                    message=f"Ticket at {row['venue_name']} breached SLA and escalated to {row['escalation_portal']}.",
                    created_at=now_iso,
                )
                escalated_count += 1
        if escalated_count:
            await conn.commit()
        return escalated_count
    finally:
        await conn.close()


async def update_ticket_status(
    ticket_id: str,
    payload: TicketStatusUpdateRequest,
    db_path: Optional[Path] = None,
) -> Optional[TicketResponse]:
    """Transition ticket status, update timeline, and credit environmental savings on resolution."""
    conn = await get_connection(db_path)
    try:
        cur = await conn.execute("SELECT * FROM tickets WHERE ticket_id = ?", (ticket_id,))
        row = await cur.fetchone()
        if not row:
            return None

        now_iso = now_ist_iso()
        timeline = json.loads(row["timeline_json"] or "[]")
        note_text = payload.note or f"Status updated from {row['status']} to {payload.status}."

        timeline.append(
            {
                "stage": payload.status,
                "timestamp": now_iso,
                "actor": payload.actor,
                "note": note_text,
            }
        )

        resolved_at = row["resolved_at"]
        total_saved = float(row["total_saved_estimate"] or 0.0)
        waste_rate = float(row["estimated_waste_per_hour"] or 0.0)

        if payload.status in ("Resolved", "Verified"):
            if not resolved_at:
                resolved_at = now_iso
            # Credit prevented waste for the active post-fix horizon (8h benchmark) when resolved
            if waste_rate > 0 and row["status"] not in ("Resolved", "Verified"):
                total_saved = round(total_saved + (waste_rate * 8.0), 2)

        proof_photo_url = payload.proof_photo_url or row["proof_photo_url"]

        await conn.execute(
            """
            UPDATE tickets
            SET status = ?,
                proof_photo_url = ?,
                total_saved_estimate = ?,
                timeline_json = ?,
                updated_at = ?,
                resolved_at = ?
            WHERE ticket_id = ?
            """,
            (
                payload.status,
                proof_photo_url,
                total_saved,
                json.dumps(timeline),
                now_iso,
                resolved_at,
                ticket_id,
            ),
        )

        notif_type = "resolved" if payload.status in ("Resolved", "Verified") else "status_update"
        eco_suffix = (
            f" Saved {total_saved} {row['eco_unit']}."
            if payload.status in ("Resolved", "Verified") and total_saved > 0
            else ""
        )
        await create_notification(
            conn,
            ticket_id=ticket_id,
            service_sector=row["service_sector"],
            notif_type=notif_type,
            title=f"{ticket_id} Marked {payload.status}",
            message=f"{row['venue_name']}: {note_text}{eco_suffix}",
            created_at=now_iso,
        )

        await conn.commit()
        cur2 = await conn.execute("SELECT * FROM tickets WHERE ticket_id = ?", (ticket_id,))
        updated = await cur2.fetchone()
        return row_to_ticket(updated)
    finally:
        await conn.close()
