"use client";

import React from "react";
import {
  Building2,
  Clock,
  Droplets,
  GitMerge,
  Landmark,
  MailCheck,
  ShieldCheck,
  Zap,
} from "lucide-react";
import type { AnalyticsKpis, SectorMetrics } from "@/lib/api";

interface KpiStripProps {
  kpis: AnalyticsKpis;
  sectorBreakdown: SectorMetrics[];
}

export default function KpiStrip({ kpis, sectorBreakdown }: KpiStripProps) {
  const lessClutterPct =
    kpis.total_reports_received > 0
      ? Math.round((kpis.duplicates_merged / kpis.total_reports_received) * 100)
      : 0;

  const publicStats = sectorBreakdown.find((s) => s.sector === "public");
  const privateStats = sectorBreakdown.find((s) => s.sector === "private");

  return (
    <section aria-label="Summary metrics" className="grid grid-cols-1 gap-4 md:grid-cols-12">
      {/* Tile 1: Duplicate Reports Combined */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 transition hover:border-slate-300 md:col-span-6 xl:col-span-3 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25 dark:hover:border-slate-700">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Similar Reports Combined
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {kpis.duplicates_merged}
              </span>
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                {lessClutterPct}% less clutter
              </span>
            </div>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:border dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-400">
            <GitMerge className="h-5 w-5" />
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
          Grouped <strong className="text-slate-900 dark:text-slate-200">{kpis.total_reports_received}</strong>{" "}
          reports into <strong className="text-slate-900 dark:text-slate-200">{kpis.total_tickets}</strong>{" "}
          active issues
        </p>
      </div>

      {/* Tile 2: Water & Power Saved */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 transition hover:border-slate-300 md:col-span-6 xl:col-span-3 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25 dark:hover:border-slate-700">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Water &amp; Power Saved
            </p>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="flex items-center gap-1 font-mono text-2xl font-bold text-cyan-700 dark:text-cyan-300">
                <Droplets className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                {kpis.water_saved_liters.toLocaleString()} L
              </span>
              <span className="flex items-center gap-1 font-mono text-2xl font-bold text-amber-600 dark:text-amber-300">
                <Zap className="h-4 w-4 text-amber-500 dark:text-amber-400" />
                {kpis.power_saved_kwh.toLocaleString()} kWh
              </span>
            </div>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-600 dark:border dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400">
            <Droplets className="h-5 w-5" />
          </div>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-amber-500" />
          Current leak / loss:{" "}
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {kpis.active_waste_water_per_hour} L/hr
          </span>{" "}
          ·{" "}
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {kpis.active_waste_power_per_hour} kWh/hr
          </span>
        </p>
      </div>

      {/* Tile 3: Authorities Notified */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 transition hover:border-slate-300 md:col-span-6 xl:col-span-3 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25 dark:hover:border-slate-700">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Alerts Sent to Owners &amp; Officers
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {kpis.official_dispatches_count}
              </span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                Sent Automatically
              </span>
            </div>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:border dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400">
            <MailCheck className="h-5 w-5" />
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
          Direct emails &amp; helpline alerts sent to verified owners
        </p>
      </div>

      {/* Tile 4: Solved On Time */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 transition hover:border-slate-300 md:col-span-6 xl:col-span-3 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25 dark:hover:border-slate-700">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Fixed On Time
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                className={`font-mono text-3xl font-bold tracking-tight ${
                  kpis.sla_on_time_percent >= 85
                    ? "text-emerald-600 dark:text-emerald-300"
                    : "text-amber-600 dark:text-amber-300"
                }`}
              >
                {kpis.sla_on_time_percent}%
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Clock className="h-3 w-3 text-slate-500 dark:text-slate-400" />
                {kpis.avg_resolution_hours}h Avg Fix Time
              </span>
            </div>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:border dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
          <strong className="text-slate-900 dark:text-slate-200">{kpis.open_tickets}</strong> open
          now ·{" "}
          <strong className="text-emerald-700 dark:text-emerald-300">
            {kpis.resolved_tickets}
          </strong>{" "}
          fixed &amp; verified
        </p>
      </div>

      {/* Bento Row 2: Public vs Private Summary Cards */}
      {publicStats && privateStats && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/70 px-5 py-3 text-xs md:col-span-6 dark:border-blue-500/25 dark:bg-blue-950/20">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white dark:bg-blue-500/20 dark:text-blue-300">
                <Landmark className="h-4 w-4" />
              </div>
              <div>
                <span className="font-bold text-blue-950 dark:text-blue-200">
                  Public Places
                </span>
                <p className="text-[11px] text-blue-700/80 dark:text-slate-400">
                  {publicStats.open_tickets} open · {publicStats.resolved_tickets} fixed
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px] font-semibold">
              <span className="rounded-lg bg-white/90 px-2.5 py-1 text-blue-700 shadow-sm dark:bg-slate-900/70 dark:text-blue-300">
                {publicStats.sla_on_time_percent}% on time
              </span>
              <span className="text-cyan-700 dark:text-cyan-300">
                {publicStats.water_saved_liters} L
              </span>
              <span className="text-amber-700 dark:text-amber-300">
                {publicStats.power_saved_kwh} kWh
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-5 py-3 text-xs md:col-span-6 dark:border-emerald-500/25 dark:bg-emerald-950/20">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white dark:bg-emerald-500/20 dark:text-emerald-300">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <span className="font-bold text-emerald-950 dark:text-emerald-200">
                  Private Businesses &amp; Hostels
                </span>
                <p className="text-[11px] text-emerald-700/80 dark:text-slate-400">
                  {privateStats.open_tickets} open · {privateStats.resolved_tickets} fixed
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px] font-semibold">
              <span className="rounded-lg bg-white/90 px-2.5 py-1 text-emerald-700 shadow-sm dark:bg-slate-900/70 dark:text-emerald-300">
                {privateStats.sla_on_time_percent}% on time
              </span>
              <span className="text-cyan-700 dark:text-cyan-300">
                {privateStats.water_saved_liters} L
              </span>
              <span className="text-amber-700 dark:text-amber-300">
                {privateStats.power_saved_kwh} kWh
              </span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
