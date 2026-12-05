"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Award, BarChart3, TrendingUp } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import type { AnalyticsResponse } from "@/lib/api";

interface AnalyticsChartsProps {
  analytics: AnalyticsResponse;
}

export default function AnalyticsCharts({ analytics }: AnalyticsChartsProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const gridStroke = isDark ? "rgba(51, 65, 85, 0.45)" : "rgba(203, 213, 225, 0.7)";
  const tickColor = isDark ? "#94a3b8" : "#475569";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    borderColor: isDark ? "#334155" : "#e2e8f0",
    borderRadius: "0.75rem",
    fontSize: "12px",
    color: isDark ? "#f8fafc" : "#0f172a",
    boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1)",
  };

  const faultData = analytics.recurring_faults.map((item) => ({
    name: item.category.replace(" / ", "/"),
    "Public Places": item.public_count,
    "Private Venues": item.private_count,
  }));

  const sectorPerfData = analytics.sector_breakdown.map((s) => ({
    sector: s.sector === "public" ? "Public Places" : "Private Venues",
    "Solved On Time (%)": s.sla_on_time_percent,
  }));

  return (
    <section aria-label="Insights and performance" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* 1. Most Common Problems */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 lg:col-span-6 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Most Common Problems
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Comparing repeated issues across public places and private venues
            </p>
          </div>
        </div>

        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={faultData} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis
                dataKey="name"
                tick={{ fill: tickColor, fontSize: 10 }}
                angle={-15}
                textAnchor="end"
                interval={0}
                height={48}
              />
              <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "6px" }} />
              <Bar dataKey="Public Places" stackId="a" fill="#2563eb" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Private Venues" stackId="a" fill="#10b981" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. On-Time Speed + 7-Day Savings */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 lg:col-span-6 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Fix Speed &amp; Weekly Resource Savings
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Percentage fixed before deadline and 7-day water &amp; energy saved
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="h-[250px] w-full">
            <p className="mb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Solved On Time (%)
            </p>
            <ResponsiveContainer width="100%" height="90%">
              <BarChart data={sectorPerfData} margin={{ top: 8, right: 8, left: -16, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="sector" tick={{ fill: tickColor, fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fill: tickColor, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="Solved On Time (%)" fill="#0ea5e9" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="h-[250px] w-full">
            <p className="mb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              7-Day Water (L) &amp; Power (kWh) Saved
            </p>
            <ResponsiveContainer width="100%" height="90%">
              <AreaChart
                data={analytics.eco_timeline}
                margin={{ top: 8, right: 8, left: -16, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v: string) => v.slice(5)}
                  tick={{ fill: tickColor, fontSize: 10 }}
                />
                <YAxis tick={{ fill: tickColor, fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="water_saved_liters"
                  name="Water (L)"
                  stroke="#0891b2"
                  fill="#06b6d4"
                  fillOpacity={0.22}
                />
                <Area
                  type="monotone"
                  dataKey="power_saved_kwh"
                  name="Power (kWh)"
                  stroke="#d97706"
                  fill="#f59e0b"
                  fillOpacity={0.22}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 3. Team & Venue Performance Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm shadow-slate-200/60 lg:col-span-12 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Department &amp; Venue Response Scorecard
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Ranked by on-time fixes and completed repairs
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800/80 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-5 py-2.5">Responsible Team / Venue</th>
                <th className="px-4 py-2.5">Place Type</th>
                <th className="px-4 py-2.5 text-right">Issues</th>
                <th className="px-4 py-2.5 text-right">Fixed</th>
                <th className="px-4 py-2.5 text-right">Solved On Time</th>
                <th className="px-5 py-2.5 text-right">Avg. Fix Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {analytics.department_scorecard.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    No department or venue scorecards yet — data populates automatically as real complaints arrive and get resolved.
                  </td>
                </tr>
              ) : (
                analytics.department_scorecard.slice(0, 8).map((row) => (
                <tr
                  key={`${row.authority}-${row.service_sector}`}
                  className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
                >
                  <td className="px-5 py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                    {row.authority}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                        row.service_sector === "public"
                          ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                      }`}
                    >
                      {row.service_sector === "public" ? "Public Place" : "Private Venue"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
                    {row.total_tickets}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-300">
                    {row.resolved_tickets}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold">
                    <span
                      className={
                        row.sla_on_time_percent >= 80
                          ? "text-emerald-600 dark:text-emerald-300"
                          : "text-rose-600 dark:text-rose-300"
                      }
                    >
                      {row.sla_on_time_percent}%
                    </span>
                  </td>
                  <td className="px-5 py-2.5 text-right font-mono text-slate-500 dark:text-slate-400">
                    {row.avg_resolution_hours > 0
                      ? `${row.avg_resolution_hours} hrs`
                      : "In progress"}
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
