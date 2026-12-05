"""1-Click NAAC Criterion VII (Metric 7.1.6) Green Audit PDF Report generator."""

from __future__ import annotations

from datetime import datetime
from typing import List

from fpdf import FPDF
from fpdf.enums import XPos, YPos

from config import IST
from schemas import AnalyticsResponse, TicketResponse


def _pdf_safe(text: object) -> str:
    """Convert arbitrary Unicode text cleanly into Latin-1 for core PDF fonts."""
    raw = str(text or "")
    replacements = {
        "₹": "INR ",
        "—": "-",
        "–": "-",
        "•": "-",
        "→": "->",
        "·": "|",
        "“": '"',
        "”": '"',
        "’": "'",
        "‘": "'",
    }
    for src, dst in replacements.items():
        raw = raw.replace(src, dst)
    return raw.encode("latin-1", "replace").decode("latin-1")


class _AuditPDF(FPDF):
    def header(self) -> None:
        self.set_font("Helvetica", "B", 10)
        self.set_text_color(16, 185, 129)
        self.cell(
            0,
            6,
            _pdf_safe("EcoResolve | NAAC Criterion VII (Metric 7.1.6) Green Audit Report"),
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        self.set_draw_color(226, 232, 240)
        self.line(12, self.get_y(), 198, self.get_y())
        self.ln(3)

    def footer(self) -> None:
        self.set_y(-13)
        self.set_font("Helvetica", "I", 8)
        self.set_text_color(100, 116, 139)
        self.cell(
            0,
            8,
            _pdf_safe(f"EcoResolve Green Campus & Civic Audit | Page {self.page_no()}"),
            align="C",
        )


def build_naac_green_audit_pdf(
    analytics: AnalyticsResponse,
    tickets: List[TicketResponse],
    protected_venues_count: int = 0,
) -> bytes:
    """Render an institutional NAAC Criterion 7.1.6 Green Audit PDF report."""
    pdf = _AuditPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=16)
    pdf.set_left_margin(12)
    pdf.set_right_margin(12)
    pdf.add_page()

    generated_at = datetime.now(IST).strftime("%d %b %Y, %I:%M %p IST")
    kpis = analytics.kpis

    # Title Banner
    pdf.set_fill_color(15, 23, 42)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(
        0,
        11,
        _pdf_safe("  NAAC Criterion VII (Metric 7.1.6) - Green Campus & Eco-Audit"),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
        fill=True,
    )
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(203, 213, 225)
    pdf.cell(
        0,
        7,
        _pdf_safe(f"  Verified Water & Energy Conservation Log | Generated: {generated_at}"),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
        fill=True,
    )
    pdf.ln(5)

    # Financial & Environmental ROI Calculations
    water_inr = round(kpis.water_saved_liters * 0.08, 2)
    power_inr = round(kpis.power_saved_kwh * 8.0, 2)
    total_inr = round(water_inr + power_inr, 2)

    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(
        0,
        7,
        _pdf_safe("1. Verified Resource & Utility Conservation Summary"),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.ln(1)

    metrics = [
        ("Water Saved (Prevented Leak Waste)", f"{kpis.water_saved_liters:,.1f} Liters"),
        ("Electricity Saved (Fault Resolution)", f"{kpis.power_saved_kwh:,.1f} kWh"),
        ("Estimated Direct Utility Cost Saved", f"INR {total_inr:,.2f}"),
        ("Combined Duplicate Reports Merged", f"{kpis.duplicates_merged} duplicates across {kpis.total_reports_received} reports"),
        ("Official Complaints Dispatched", f"{kpis.official_dispatches_count} notices sent"),
        ("Target Response On-Time Rate", f"{kpis.sla_on_time_percent:.1f}% (Avg fix: {kpis.avg_resolution_hours:.1f}h)"),
        ("Reputation Shield Venues Active", f"{protected_venues_count} verified private venues"),
    ]
    pdf.set_font("Helvetica", "", 10)
    for idx, (label, val) in enumerate(metrics):
        pdf.set_fill_color(248, 250, 252) if idx % 2 == 0 else pdf.set_fill_color(255, 255, 255)
        pdf.set_text_color(71, 85, 105)
        pdf.cell(96, 7, _pdf_safe(f"  {label}"), border=1, fill=True)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(
            90,
            7,
            _pdf_safe(f"  {val}"),
            border=1,
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
            fill=True,
        )
        pdf.set_font("Helvetica", "", 10)

    pdf.ln(5)

    # 2. Dual-Sector Comparison
    pdf.set_font("Helvetica", "B", 12)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(
        0,
        7,
        _pdf_safe("2. Public vs. Private Service Performance"),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.ln(1)

    headers = ["Service Group", "Total", "Fixed", "On-Time %", "Avg Fix", "Water (L)", "Power (kWh)"]
    widths = [46, 18, 18, 24, 24, 28, 28]
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_fill_color(226, 232, 240)
    for h, w in zip(headers, widths):
        pdf.cell(w, 7, _pdf_safe(h), border=1, fill=True, align="C")
    pdf.ln()

    pdf.set_font("Helvetica", "", 9)
    for s in analytics.sector_breakdown:
        label = "Public Places" if s.sector == "public" else "Private Venues"
        row_vals = [
            label,
            str(s.total_tickets),
            str(s.resolved_tickets),
            f"{s.sla_on_time_percent:.1f}%",
            f"{s.avg_resolution_hours:.1f}h",
            f"{s.water_saved_liters:,.1f}",
            f"{s.power_saved_kwh:,.1f}",
        ]
        for val, w in zip(row_vals, widths):
            pdf.cell(w, 7, _pdf_safe(val), border=1, align="C" if val != label else "L")
        pdf.ln()

    pdf.ln(5)

    # 3. Recurring Issue Categories
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(
        0,
        7,
        _pdf_safe("3. Recurring Problem Categories & Priority Audit"),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.ln(1)

    cat_headers = ["Category", "Issues", "Public", "Private", "Avg Priority Score"]
    cat_widths = [70, 24, 24, 24, 44]
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_fill_color(226, 232, 240)
    for h, w in zip(cat_headers, cat_widths):
        pdf.cell(w, 7, _pdf_safe(h), border=1, fill=True, align="C" if w < 60 else "L")
    pdf.ln()

    pdf.set_font("Helvetica", "", 9)
    for item in analytics.recurring_faults[:8]:
        row_vals = [
            item.category,
            str(item.count),
            str(item.public_count),
            str(item.private_count),
            f"{item.avg_priority_score:.1f} / 100",
        ]
        for val, w in zip(row_vals, cat_widths):
            pdf.cell(w, 6.5, _pdf_safe(val), border=1, align="C" if w < 60 else "L")
        pdf.ln()

    pdf.ln(5)

    # 4. Issue Audit Log
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(
        0,
        7,
        _pdf_safe("4. Audited Maintenance & Eco-Conservation Evidence Log"),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.ln(1)

    t_headers = ["Ref", "Venue / Location", "Category", "Status", "Saved Resource"]
    t_widths = [24, 62, 38, 28, 34]
    pdf.set_font("Helvetica", "B", 8.5)
    pdf.set_fill_color(226, 232, 240)
    for h, w in zip(t_headers, t_widths):
        pdf.cell(w, 6.5, _pdf_safe(h), border=1, fill=True)
    pdf.ln()

    pdf.set_font("Helvetica", "", 8.5)
    for t in tickets[:14]:
        saved_str = (
            f"{t.eco_impact.total_saved_estimate:.1f} {t.eco_impact.unit}"
            if t.eco_impact.resource_type != "none"
            else "-"
        )
        venue_short = t.location.venue_name[:34]
        cat_short = t.category[:22]
        row_vals = [t.ticket_id, venue_short, cat_short, t.status, saved_str]
        for val, w in zip(row_vals, t_widths):
            pdf.cell(w, 6, _pdf_safe(val), border=1)
        pdf.ln()

    return bytes(pdf.output())
