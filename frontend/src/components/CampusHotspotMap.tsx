"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Landmark,
  MapPin,
  Users,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import type { HotspotPin } from "@/lib/api";

interface CampusHotspotMapProps {
  hotspots: HotspotPin[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string) => void;
}

interface ProjectedPin extends HotspotPin {
  x: number;
  y: number;
  isOuterCorridor: boolean;
}

function projectPins(pins: HotspotPin[]): ProjectedPin[] {
  const centerLat = 13.025;
  const centerLng = 80.228;
  const maxSpanLat = 0.068;
  const maxSpanLng = 0.068;

  const compress = (delta: number, maxSpan: number): { norm: number; clamped: boolean } => {
    if (Math.abs(delta) <= maxSpan) {
      return { norm: delta / maxSpan, clamped: false };
    }
    const sign = delta >= 0 ? 1 : -1;
    const excess = Math.min(1, (Math.abs(delta) - maxSpan) / 0.25);
    return { norm: sign * (0.88 + excess * 0.1), clamped: true };
  };

  const projected: ProjectedPin[] = pins.map((pin) => {
    const { norm: nx, clamped: cx } = compress(pin.lng - centerLng, maxSpanLng);
    const { norm: ny, clamped: cy } = compress(pin.lat - centerLat, maxSpanLat);
    const x = 400 + nx * 315;
    const y = 220 - ny * 168;
    return { ...pin, x, y, isOuterCorridor: cx || cy };
  });

  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < projected.length; i++) {
      for (let j = i + 1; j < projected.length; j++) {
        const dx = projected[j].x - projected[i].x;
        const dy = projected[j].y - projected[i].y;
        const dist = Math.hypot(dx, dy);
        const minDist = 30;
        if (dist > 0 && dist < minDist) {
          const push = (minDist - dist) / 2;
          const ux = dx / dist;
          const uy = dy / dist;
          projected[i].x = Math.max(46, Math.min(754, projected[i].x - ux * push));
          projected[i].y = Math.max(46, Math.min(394, projected[i].y - uy * push));
          projected[j].x = Math.max(46, Math.min(754, projected[j].x + ux * push));
          projected[j].y = Math.max(46, Math.min(394, projected[j].y + uy * push));
        }
      }
    }
  }

  return projected;
}

export default function CampusHotspotMap({
  hotspots,
  selectedTicketId,
  onSelectTicket,
}: CampusHotspotMapProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const projectedPins = useMemo(() => projectPins(hotspots), [hotspots]);
  const activePin = useMemo(() => {
    const targetId = hoveredId || selectedTicketId;
    return (
      projectedPins.find((p) => p.ticket_id === targetId) ||
      projectedPins[0] ||
      null
    );
  }, [projectedPins, hoveredId, selectedTicketId]);

  const publicTotal = hotspots.filter((h) => h.service_sector === "public").length;
  const privateTotal = hotspots.filter((h) => h.service_sector === "private").length;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              Neighborhood &amp; Campus Map
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Where issues are happening — click a pin to inspect details
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <span className="h-2 w-2 rounded-full bg-blue-600 dark:bg-blue-400" />
            Public ({publicTotal})
          </span>
          <span className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            Private ({privateTotal})
          </span>
          <span className="hidden items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-700 sm:flex dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            <span className="h-2 w-2 animate-ping rounded-full bg-rose-500" />
            Urgent / Overdue
          </span>
        </div>
      </div>

      {/* Interactive SVG Map Canvas */}
      <div className="relative flex-1 bg-slate-50/70 p-3 dark:bg-slate-950/70">
        <svg
          viewBox="0 0 800 440"
          className="h-[340px] w-full rounded-2xl border border-slate-200 bg-[#edf3fa] sm:h-[380px] dark:border-slate-800/80 dark:bg-[#050912]"
          role="img"
          aria-label="Neighborhood and Campus Issue Map"
        >
          <defs>
            <pattern id="mapGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke={isDark ? "rgba(51, 65, 85, 0.28)" : "rgba(148, 163, 184, 0.28)"}
                strokeWidth="0.8"
              />
            </pattern>
            <radialGradient id="mapVignette" cx="50%" cy="50%" r="60%">
              <stop
                offset="0%"
                stopColor={isDark ? "rgba(30, 58, 138, 0.14)" : "rgba(59, 130, 246, 0.05)"}
              />
              <stop
                offset="100%"
                stopColor={isDark ? "rgba(6, 10, 19, 0.65)" : "rgba(226, 232, 240, 0.45)"}
              />
            </radialGradient>
            <filter id="pinShadow" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodOpacity={isDark ? "0.45" : "0.22"} />
            </filter>
          </defs>

          <rect width="800" height="440" fill="url(#mapGrid)" />
          <rect width="800" height="440" fill="url(#mapVignette)" />

          {/* River & Coastline */}
          <path
            d="M 60 270 Q 260 250 385 280 T 720 265"
            fill="none"
            stroke={isDark ? "rgba(14, 165, 233, 0.24)" : "rgba(56, 189, 248, 0.35)"}
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M 745 0 Q 730 210 715 440"
            fill="none"
            stroke={isDark ? "rgba(56, 189, 248, 0.18)" : "rgba(125, 211, 252, 0.4)"}
            strokeWidth="22"
          />

          {/* Major Roads */}
          <path
            d="M 140 410 L 370 250 L 520 155 L 670 35"
            fill="none"
            stroke={isDark ? "rgba(148, 163, 184, 0.25)" : "rgba(100, 116, 139, 0.35)"}
            strokeWidth="2.5"
            strokeDasharray="6 4"
          />
          <path
            d="M 275 290 L 570 280"
            fill="none"
            stroke={isDark ? "rgba(148, 163, 184, 0.22)" : "rgba(100, 116, 139, 0.3)"}
            strokeWidth="2"
          />
          <path
            d="M 335 260 L 385 415"
            fill="none"
            stroke={isDark ? "rgba(148, 163, 184, 0.22)" : "rgba(100, 116, 139, 0.3)"}
            strokeWidth="2"
          />

          {/* Zone Rings & Labels */}
          <circle
            cx="370"
            cy="260"
            r="98"
            fill={isDark ? "rgba(59, 130, 246, 0.04)" : "rgba(59, 130, 246, 0.06)"}
            stroke={isDark ? "rgba(59, 130, 246, 0.18)" : "rgba(59, 130, 246, 0.28)"}
            strokeDasharray="4 4"
          />
          <text
            x="370"
            y="152"
            textAnchor="middle"
            fill={isDark ? "#64748b" : "#475569"}
            fontSize="10"
            fontWeight="700"
          >
            GUINDY · SAIDAPET · ANNA UNIV AREA
          </text>
          <text
            x="615"
            y="72"
            textAnchor="middle"
            fill={isDark ? "#64748b" : "#475569"}
            fontSize="9.5"
            fontWeight="700"
          >
            PARK TOWN / CENTRAL
          </text>
          <text
            x="470"
            y="128"
            textAnchor="middle"
            fill={isDark ? "#64748b" : "#475569"}
            fontSize="9.5"
            fontWeight="700"
          >
            T. NAGAR
          </text>
          <text
            x="580"
            y="325"
            textAnchor="middle"
            fill={isDark ? "#64748b" : "#475569"}
            fontSize="9.5"
            fontWeight="700"
          >
            ADYAR · VELACHERY
          </text>
          <rect
            x="22"
            y="344"
            width="165"
            height="72"
            rx="10"
            fill={isDark ? "rgba(15, 23, 42, 0.72)" : "rgba(255, 255, 255, 0.85)"}
            stroke={isDark ? "rgba(51, 65, 85, 0.7)" : "rgba(148, 163, 184, 0.6)"}
            strokeDasharray="3 3"
          />
          <text
            x="34"
            y="362"
            fill={isDark ? "#94a3b8" : "#475569"}
            fontSize="9"
            fontWeight="700"
          >
            OUTER CAMPUS AREA
          </text>

          {/* Pins */}
          {projectedPins.map((pin) => {
            const isPublic = pin.service_sector === "public";
            const isSelected = activePin?.ticket_id === pin.ticket_id;
            const isCriticalOrBreached =
              pin.priority === "Critical" || pin.status === "Escalated";
            const isResolved = pin.status === "Resolved" || pin.status === "Verified";

            const baseColor = isPublic ? "#2563eb" : "#059669";
            const ringColor = isPublic
              ? isDark
                ? "#93c5fd"
                : "#ffffff"
              : isDark
              ? "#6ee7b7"
              : "#ffffff";
            const radius = Math.min(14, 7 + pin.merged_report_count * 0.65);

            return (
              <g
                key={pin.ticket_id}
                transform={`translate(${pin.x}, ${pin.y})`}
                className="cursor-pointer"
                onClick={() => onSelectTicket(pin.ticket_id)}
                onMouseEnter={() => setHoveredId(pin.ticket_id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                {isCriticalOrBreached && !isResolved && (
                  <circle
                    r={radius + 9}
                    fill="none"
                    stroke="#e11d48"
                    strokeWidth="1.5"
                    strokeOpacity="0.65"
                  >
                    <animate
                      attributeName="r"
                      values={`${radius + 4};${radius + 13};${radius + 4}`}
                      dur="2.2s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="stroke-opacity"
                      values="0.8;0.1;0.8"
                      dur="2.2s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}

                {isSelected && (
                  <circle
                    r={radius + 6}
                    fill="none"
                    stroke={isDark ? "#f8fafc" : "#0f172a"}
                    strokeWidth="2"
                    strokeDasharray="3 2"
                  />
                )}

                <circle
                  r={radius}
                  fill={baseColor}
                  fillOpacity={isResolved ? 0.5 : 0.95}
                  stroke={ringColor}
                  strokeWidth={isSelected ? 2.5 : 1.75}
                  filter="url(#pinShadow)"
                />

                {pin.merged_report_count > 1 && (
                  <text
                    y={3.5}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="9"
                    fontWeight="700"
                    className="pointer-events-none select-none font-mono"
                  >
                    {pin.merged_report_count}
                  </text>
                )}

                {isSelected && (
                  <g transform="translate(0, -22)">
                    <rect
                      x="-36"
                      y="-11"
                      width="72"
                      height="16"
                      rx="6"
                      fill={isDark ? "#0f172a" : "#ffffff"}
                      stroke={baseColor}
                      strokeWidth="1.2"
                    />
                    <text
                      y="0"
                      textAnchor="middle"
                      fill={isDark ? "#f8fafc" : "#0f172a"}
                      fontSize="9"
                      fontWeight="700"
                      className="font-mono"
                    >
                      {pin.ticket_id}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Active Pin Summary */}
        {activePin ? (
          <div className="mt-3 flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900/90">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                  #{activePin.ticket_id}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    activePin.service_sector === "public"
                      ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                  }`}
                >
                  {activePin.service_sector === "public" ? (
                    <Landmark className="h-3 w-3" />
                  ) : (
                    <Building2 className="h-3 w-3" />
                  )}
                  {activePin.service_sector === "public" ? "Public Place" : "Private Venue"}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {activePin.category}
                </span>
                {activePin.status === "Escalated" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                    <AlertTriangle className="h-3 w-3" />
                    Overdue
                  </span>
                )}
              </div>
              <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                {activePin.venue_name}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {activePin.title}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                <Users className="h-3.5 w-3.5 text-amber-500" />
                <span className="font-mono font-bold">
                  {activePin.merged_report_count}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  reports
                </span>
              </div>

              <Link
                href={`/tickets/${activePin.ticket_id}`}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-600 dark:bg-slate-800"
              >
                <span>View Details</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
            No active issue pins yet — real reported locations appear on this map automatically.
          </div>
        )}
      </div>
    </div>
  );
}
