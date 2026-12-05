"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bell,
  Building2,
  CheckCheck,
  FileSpreadsheet,
  Landmark,
  Layers,
  LogIn,
  LogOut,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import ThemeToggle from "@/components/ThemeToggle";
import type { NotificationItem, SectorFilter } from "@/lib/api";
import { formatNotificationMessage, formatNotificationTitle, formatReadableDateTime } from "@/lib/format";

interface NavbarProps {
  sector: SectorFilter;
  onSectorChange: (sector: SectorFilter) => void;
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  isLiveBackend: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  publicCount?: number;
  privateCount?: number;
  onOpenEcoReport?: () => void;
}

export default function Navbar({
  sector,
  onSectorChange,
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  isLiveBackend,
  isRefreshing,
  onRefresh,
  publicCount,
  privateCount,
  onOpenEcoReport,
}: NavbarProps) {
  const { user, logout } = useAuth();
  const [bellOpen, setBellOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const totalCount =
    publicCount !== undefined && privateCount !== undefined
      ? publicCount + privateCount
      : undefined;

  const badgeForType = (type: string) => {
    switch (type) {
      case "sla_breach":
      case "escalation":
        return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300";
      case "merge":
        return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300";
      case "resolved":
        return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300";
      default:
        return "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300";
    }
  };

  const labelForType = (type: string) => {
    switch (type) {
      case "sla_breach":
        return "Overdue";
      case "escalation":
        return "Sent to Higher Authority";
      case "merge":
        return "Combined";
      case "resolved":
        return "Fixed";
      case "dispatch":
        return "Alert Sent";
      default:
        return "New Report";
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/85">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <Link href="/" className="group flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-emerald-500 shadow-md shadow-blue-500/20">
            <ShieldAlert className="h-5 w-5 text-white" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-400 dark:border-slate-950" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                EcoResolve
              </span>
              <span className="hidden rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 sm:inline-block dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                Public &amp; Private
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Public Places &amp; Private Venues
            </p>
          </div>
        </Link>

        {/* Live Filter */}
        <nav
          aria-label="Filter by place type"
          className="flex items-center rounded-2xl border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-slate-900/90"
        >
          <button
            type="button"
            onClick={() => onSectorChange("all")}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
              sector === "all"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-slate-500 dark:text-slate-300" />
            <span>All Places</span>
            {totalCount !== undefined && (
              <span className="ml-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-950/80 dark:text-slate-300">
                {totalCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSectorChange("public")}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
              sector === "public"
                ? "bg-blue-600 text-white shadow-sm dark:bg-blue-600/25 dark:text-blue-200 dark:ring-1 dark:ring-blue-500/40"
                : "text-slate-600 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300"
            }`}
          >
            <Landmark className="h-3.5 w-3.5" />
            <span>Public</span>
            {publicCount !== undefined && (
              <span
                className={`ml-0.5 rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                  sector === "public"
                    ? "bg-blue-700/60 text-white dark:bg-blue-950/80 dark:text-blue-200"
                    : "bg-blue-50 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300"
                }`}
              >
                {publicCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSectorChange("private")}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
              sector === "private"
                ? "bg-emerald-600 text-white shadow-sm dark:bg-emerald-600/25 dark:text-emerald-200 dark:ring-1 dark:ring-emerald-500/40"
                : "text-slate-600 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-300"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Private</span>
            {privateCount !== undefined && (
              <span
                className={`ml-0.5 rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                  sector === "private"
                    ? "bg-emerald-700/60 text-white dark:bg-emerald-950/80 dark:text-emerald-200"
                    : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300"
                }`}
              >
                {privateCount}
              </span>
            )}
          </button>
        </nav>

        {/* Actions + Theme Toggle + Notifications */}
        <div className="flex items-center gap-2">
          <div
            title={
              isLiveBackend
                ? "Connected to live issue server"
                : "Backend server offline — check connection"
            }
            className={`hidden items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold md:flex ${
              isLiveBackend
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
            }`}
          >
            <Activity className="h-3 w-3" />
            <span>{isLiveBackend ? "System Online" : "Offline"}</span>
          </div>

          <ThemeToggle />

          <Link
            href="/venue-shield"
            title="Claim Venue (Reputation Shield) for Private Venues"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Venue Shield</span>
          </Link>

          {onOpenEcoReport && (
            <button
              type="button"
              onClick={onOpenEcoReport}
              title="Open Water & Power Impact Report"
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 lg:inline-flex dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Impact Report</span>
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-800 dark:bg-slate-900">
              <Link
                href="/login"
                title={`Signed in as ${user.email}`}
                className="flex items-center gap-1.5 font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-blue-300"
              >
                <UserCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden max-w-[110px] truncate sm:inline">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <LogOut className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/40"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </Link>
          )}

          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh issues"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                isRefreshing ? "animate-spin text-blue-600 dark:text-blue-400" : ""
              }`}
            />
          </button>

          {/* Notification Bell */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setBellOpen((prev) => !prev)}
              aria-label="Open alerts"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-bold text-white shadow">
                  {unreadCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-96 dark:border-slate-800 dark:bg-slate-900/95">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Recent Updates &amp; Alerts
                    </span>
                    {unreadCount > 0 && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                </div>

                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/70">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No alerts right now.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          n.is_read ? "opacity-60" : ""
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${badgeForType(
                              n.type
                            )}`}
                          >
                            {labelForType(n.type)}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-slate-400">
                              {formatReadableDateTime(n.created_at)}
                            </span>
                            {!n.is_read && (
                              <button
                                type="button"
                                onClick={() => onMarkRead(n.id)}
                                className="text-[10px] font-medium text-blue-600 underline hover:text-blue-700 dark:text-blue-400"
                              >
                                Read
                              </button>
                            )}
                          </div>
                        </div>
                        <Link
                          href={`/tickets/${n.ticket_id}`}
                          onClick={() => setBellOpen(false)}
                          className="block text-xs font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-300"
                        >
                          {formatNotificationTitle(n.title)}
                        </Link>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                          {formatNotificationMessage(n.message)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <Link
            href="/report"
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:brightness-110"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Report Issue</span>
          </Link>
        </div>
      </div>

      {/* Friendly Plain-English Legend Strip */}
      <div className="border-t border-slate-100 bg-slate-50/80 dark:border-slate-800/60 dark:bg-slate-950/70">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-[11px] text-slate-600 sm:px-6 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-600 dark:bg-blue-400" />
              <strong className="font-semibold text-blue-700 dark:text-blue-300">
                Public Places:
              </strong>
              Government schools, streets, subways &amp; hospitals
            </span>
            <span className="hidden items-center gap-1.5 lg:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
              <strong className="font-semibold text-emerald-700 dark:text-emerald-300">
                Private Venues:
              </strong>
              Hostels, PGs, private colleges, malls &amp; restaurants
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            Photo Check &amp; Automatic Contact Lookup
          </span>
        </div>
      </div>
    </header>
  );
}
