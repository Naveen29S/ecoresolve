"use client";

import React, { useState } from "react";
import { Download, Droplets, FileDown, FileSpreadsheet, Loader2, Printer, X, Zap } from "lucide-react";
import { downloadNaacAuditPdf, type AnalyticsResponse, type Ticket } from "@/lib/api";
import { formatStatusLabel } from "@/lib/format";

interface EcoReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  analytics: AnalyticsResponse;
  tickets: Ticket[];
}

export default function EcoReportModal({
  isOpen,
  onClose,
  analytics,
  tickets,
}: EcoReportModalProps) {
  const [pdfLoading, setPdfLoading] = useState(false);
  if (!isOpen) return null;

  const handleDownloadNaacPdf = async () => {
    setPdfLoading(true);
    try {
      await downloadNaacAuditPdf("all");
    } catch {
      window.print();
    } finally {
      setPdfLoading(false);
    }
  };

  const waterCostSavedInr = Math.round(analytics.kpis.water_saved_liters * 0.15);
  const powerCostSavedInr = Math.round(analytics.kpis.power_saved_kwh * 9);
  const totalEstimatedSavingsInr = waterCostSavedInr + powerCostSavedInr;

  const handleDownloadCsv = () => {
    const header = [
      "Ticket ID",
      "Place Type",
      "Place Name",
      "Problem Type",
      "Status",
      "Reports Combined",
      "Waste Rate",
      "Total Saved",
      "Unit",
      "Official Email",
      "Official Phone",
    ];
    const rows = tickets.map((t) => [
      t.ticket_id,
      t.service_sector === "public" ? "Public Place" : "Private Venue",
      `"${t.location.venue_name.replace(/"/g, '""')}"`,
      `"${t.category}"`,
      formatStatusLabel(t.status),
      String(t.duplicate_cluster.merged_report_count),
      String(t.eco_impact.estimated_waste_per_hour),
      String(t.eco_impact.total_saved_estimate),
      t.eco_impact.unit,
      t.venue_contact.official_email || "",
      t.venue_contact.official_phone || "",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ecoresolve_impact_report_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Water and Power Impact Report"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Water, Energy &amp; Green Audit Summary
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-cyan-200 bg-cyan-50/70 p-3.5 dark:border-cyan-500/30 dark:bg-cyan-950/25">
              <p className="flex items-center gap-1 font-semibold text-cyan-800 dark:text-cyan-300">
                <Droplets className="h-3.5 w-3.5" />
                Water Saved
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                {analytics.kpis.water_saved_liters.toLocaleString()} L
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-500/30 dark:bg-amber-950/25">
              <p className="flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
                <Zap className="h-3.5 w-3.5" />
                Power Saved
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                {analytics.kpis.power_saved_kwh.toLocaleString()} kWh
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-500/30 dark:bg-emerald-950/25">
              <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                Est. Utility Savings
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                ₹{totalEstimatedSavingsInr.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/70">
            <p className="font-bold text-slate-800 dark:text-slate-200">
              Summary for Campus / Civic Audit
            </p>
            <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-400">
              <li>
                • Total citizen &amp; student reports processed:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {analytics.kpis.total_reports_received}
                </strong>{" "}
                ({analytics.kpis.duplicates_merged} duplicates combined)
              </li>
              <li>
                • Issues fixed on time:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {analytics.kpis.sla_on_time_percent}%
                </strong>{" "}
                (average fix time {analytics.kpis.avg_resolution_hours} hours)
              </li>
              <li>
                • Authorities &amp; venue teams notified:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {analytics.kpis.official_dispatches_count}
                </strong>
              </li>
            </ul>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              disabled={pdfLoading}
              onClick={() => void handleDownloadNaacPdf()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {pdfLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDown className="h-3.5 w-3.5" />
              )}
              <span>Export NAAC Green Audit PDF</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download CSV Report</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
