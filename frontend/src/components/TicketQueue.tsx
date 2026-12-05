"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Droplets,
  Filter,
  GitMerge,
  Landmark,
  Mail,
  Phone,
  Search,
  Sparkles,
  Wrench,
  Zap,
} from "lucide-react";
import type { Ticket } from "@/lib/api";
import { formatStatusLabel } from "@/lib/format";

interface TicketQueueProps {
  tickets: Ticket[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string) => void;
  onOpenEmailModal?: (ticket: Ticket) => void;
  onOpenPgModal?: (ticket: Ticket) => void;
  onOpenCallModal?: (ticket: Ticket) => void;
  onOpenEscalateModal?: (ticket: Ticket) => void;
  onOpenResolveModal?: (ticket: Ticket) => void;
  onlyMine?: boolean;
  onToggleOnlyMine?: () => void;
  signedInEmail?: string | null;
}

const CATEGORIES = [
  "all",
  "Plumbing / Water",
  "Electrical",
  "Roads / Infrastructure",
  "Food Safety / Hygiene",
  "Sanitation / Waste",
  "Classroom / Facility",
  "Internet / IT",
];

function formatTimeRemaining(ticket: Ticket, nowMs: number): { label: string; tone: string } {
  if (ticket.status === "Resolved" || ticket.status === "Verified") {
    return {
      label: "Fixed on time",
      tone: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
    };
  }
  const deadlineMs = Date.parse(ticket.sla.deadline_iso);
  if (Number.isNaN(deadlineMs)) {
    return {
      label: "On schedule",
      tone: "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300",
    };
  }
  const diffMin = Math.round((deadlineMs - nowMs) / 60000);
  if (ticket.sla.is_breached || ticket.status === "Escalated" || diffMin <= 0) {
    return {
      label: "Late · Sent to Higher Authority",
      tone: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300",
    };
  }
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  const text = hrs > 0 ? `${hrs}h ${mins}m left` : `${mins}m left`;
  if (hrs < 1) {
    return {
      label: text,
      tone: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300",
    };
  }
  return {
    label: text,
    tone: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300",
  };
}

function urgencyStyle(priority: Ticket["priority"]): string {
  switch (priority) {
    case "Critical":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300";
    case "Urgent":
      return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300";
    case "High":
      return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300";
    case "Medium":
      return "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600/60 dark:bg-slate-800 dark:text-slate-300";
    default:
      return "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400";
  }
}

export default function TicketQueue({
  tickets,
  selectedTicketId,
  onSelectTicket,
  onOpenEmailModal,
  onOpenPgModal,
  onOpenCallModal,
  onOpenEscalateModal,
  onOpenResolveModal,
  onlyMine = false,
  onToggleOnlyMine,
  signedInEmail,
}: TicketQueueProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      if (statusFilter === "open" && (t.status === "Resolved" || t.status === "Verified")) {
        return false;
      }
      if (
        statusFilter !== "all" &&
        statusFilter !== "open" &&
        t.status !== statusFilter
      ) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          t.ticket_id.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.location.venue_name.toLowerCase().includes(q) ||
          (t.venue_contact.official_email || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [tickets, categoryFilter, priorityFilter, statusFilter, search]);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
      {/* Header & Filter Controls */}
      <div className="space-y-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              Priority Issue List
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Sorted by safety risk, water/power loss, and number of reports
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onToggleOnlyMine && (
              <button
                type="button"
                onClick={onToggleOnlyMine}
                title={
                  signedInEmail
                    ? `Filter complaints reported by ${signedInEmail}`
                    : "Sign in to track your own reports"
                }
                className={`rounded-xl border px-3 py-1 text-xs font-semibold transition ${
                  onlyMine
                    ? "border-blue-500 bg-blue-600 text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                }`}
              >
                {onlyMine ? "Showing: My Complaints" : "My Complaints"}
              </button>
            )}
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {filteredTickets.length} of {tickets.length} issues
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search place, issue, email..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="relative">
            <Filter className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Filter by problem type"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-200"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === "all" ? "All Problem Types" : cat}
                </option>
              ))}
            </select>
          </div>

          <select
            aria-label="Filter by urgency"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-200"
          >
            <option value="all">All Urgency Levels</option>
            <option value="Critical">Critical</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            aria-label="Filter by progress status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-200"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open Only</option>
            <option value="Dispatched">Alert Sent</option>
            <option value="In Progress">Fixing Now</option>
            <option value="Assigned">Team Assigned</option>
            <option value="Escalated">Sent to Higher Authority</option>
            <option value="Resolved">Fixed</option>
          </select>
        </div>
      </div>

      {/* Issue List */}
      <div className="max-h-[452px] flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/70">
        {filteredTickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {tickets.length === 0
                ? "No real complaints reported yet"
                : "No matching issues found"}
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              {tickets.length === 0
                ? "Submit the first real public or private venue complaint — EcoResolve will triage it, combine duplicates, and route alerts to the real authority."
                : "Try clearing your search or switching place filters."}
            </p>
            {tickets.length === 0 && (
              <Link
                href="/report"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110"
              >
                <span>Report First Real Issue</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        ) : (
          filteredTickets.map((ticket) => {
            const isPublic = ticket.service_sector === "public";
            const isSelected = selectedTicketId === ticket.ticket_id;
            const timeBadge =
              nowMs !== null
                ? formatTimeRemaining(ticket, nowMs)
                : {
                    label: "Checking due time...",
                    tone: "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300",
                  };

            return (
              <div
                key={ticket.ticket_id}
                onClick={() => onSelectTicket(ticket.ticket_id)}
                className={`cursor-pointer px-5 py-3.5 transition ${
                  isSelected
                    ? "bg-blue-50/70 ring-1 ring-inset ring-blue-500/30 dark:bg-slate-800/65 dark:ring-blue-500/40"
                    : "hover:bg-slate-50/90 dark:hover:bg-slate-800/35"
                }`}
              >
                {/* Row 1 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      #{ticket.ticket_id}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        isPublic
                          ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
                      }`}
                    >
                      {isPublic ? (
                        <Landmark className="h-3 w-3" />
                      ) : (
                        <Building2 className="h-3 w-3" />
                      )}
                      {isPublic ? "Public Place" : "Private Venue"}
                    </span>

                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${urgencyStyle(
                        ticket.priority
                      )}`}
                    >
                      {ticket.priority} ({ticket.priority_score}/100)
                    </span>

                    <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-700/80 dark:bg-slate-950/70 dark:text-slate-300">
                      {formatStatusLabel(ticket.status)}
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${timeBadge.tone}`}
                  >
                    {ticket.sla.is_breached || ticket.status === "Escalated" ? (
                      <AlertOctagon className="h-3 w-3" />
                    ) : (
                      <Clock className="h-3 w-3" />
                    )}
                    {timeBadge.label}
                  </span>
                </div>

                {/* Row 2: Title + Place */}
                <div className="mt-2 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                      {ticket.title}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {ticket.location.venue_name}
                      </span>{" "}
                      · {ticket.category} · {ticket.assigned_authority}
                    </p>
                  </div>

                  <Link
                    href={`/tickets/${ticket.ticket_id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-blue-500/60 dark:hover:text-blue-300"
                  >
                    <span>Open</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>

                {/* Row 3: Contact Info + Combined Reports + Savings */}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    {ticket.venue_contact.official_email && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-700 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-300">
                        <Mail className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                        <span className="max-w-[190px] truncate font-mono text-[10px]">
                          {ticket.venue_contact.official_email}
                        </span>
                      </span>
                    )}
                    {ticket.venue_contact.official_phone && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-700 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-300">
                        <Phone className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        {ticket.venue_contact.official_phone}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                        ticket.dispatch.email_dispatched
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {ticket.dispatch.email_dispatched ? "Alert Sent" : "Ready to Send"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-[10px]">
                    {ticket.duplicate_cluster.merged_report_count > 1 && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                        <GitMerge className="h-3 w-3" />
                        {ticket.duplicate_cluster.merged_report_count} combined
                      </span>
                    )}
                    {ticket.eco_impact.estimated_waste_per_hour > 0 && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold ${
                          ticket.eco_impact.resource_type === "water"
                            ? "bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300"
                            : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                        }`}
                      >
                        {ticket.eco_impact.resource_type === "water" ? (
                          <Droplets className="h-3 w-3" />
                        ) : (
                          <Zap className="h-3 w-3" />
                        )}
                        {ticket.eco_impact.estimated_waste_per_hour} {ticket.eco_impact.unit}/hr
                      </span>
                    )}
                  </div>
                </div>

                {/* Row 4: Quick Feature Modal Actions */}
                {(onOpenEmailModal || onOpenPgModal || onOpenCallModal || onOpenEscalateModal || onOpenResolveModal) && (
                  <div
                    className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800/70"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onOpenPgModal && (
                      <button
                        type="button"
                        onClick={() => onOpenPgModal(ticket)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        <Phone className="h-3 w-3" />
                        <span>Send to Owner (Email / WhatsApp / Call)</span>
                      </button>
                    )}
                    {onOpenEmailModal && (
                      <button
                        type="button"
                        onClick={() => onOpenEmailModal(ticket)}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/80 px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Send Email with Attachment</span>
                      </button>
                    )}
                    {!onOpenPgModal && onOpenCallModal && (
                      <button
                        type="button"
                        onClick={() => onOpenCallModal(ticket)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        <Phone className="h-3 w-3" />
                        <span>Call to Raise Dispute</span>
                      </button>
                    )}
                    {onOpenEscalateModal && (
                      <button
                        type="button"
                        onClick={() => onOpenEscalateModal(ticket)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/80 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <AlertTriangle className="h-3 w-3" />
                        <span>Report to Higher Authority</span>
                      </button>
                    )}
                    {onOpenResolveModal &&
                      ticket.status !== "Resolved" &&
                      ticket.status !== "Verified" && (
                        <button
                          type="button"
                          onClick={() => onOpenResolveModal(ticket)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Wrench className="h-3 w-3" />
                          <span>Mark Fixed</span>
                        </button>
                      )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
