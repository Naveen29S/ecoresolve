"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Droplets,
  ExternalLink,
  FileDown,
  GitMerge,
  Loader2,
  LogIn,
  Mail,
  MessageCircle,
  Paperclip,
  PlusCircle,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Users,
  Wrench,
  Zap,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import CameraCaptureModal from "@/components/CameraCaptureModal";
import ContactDispatchCard from "@/components/ContactDispatchCard";
import EmailComposerModal from "@/components/EmailComposerModal";
import HigherAuthorityModal from "@/components/HigherAuthorityModal";
import { CallHelplineModal } from "@/components/IssueActionModals";
import PgComplaintModal from "@/components/PgComplaintModal";
import ThemeToggle from "@/components/ThemeToggle";
import {
  buildMediaUrl,
  downloadEvidencePackPdf,
  fetchTicketDetail,
  updateTicketStatus,
  type DispatchRecord,
  type Ticket,
  type TicketStatus,
} from "@/lib/api";
import {
  formatReadableDateTime,
  formatStageLabel,
  formatStatusLabel,
} from "@/lib/format";

const LIFECYCLE_STAGES: TicketStatus[] = [
  "Reported",
  "Contact Resolved",
  "Dispatched",
  "Assigned",
  "In Progress",
  "Resolved",
  "Verified",
];

export default function TicketDetailPage() {
  const params = useParams<{ id: string }>();
  const ticketId = params?.id || "";
  const { user } = useAuth();

  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [dispatches, setDispatches] = useState<DispatchRecord[]>([]);
  const [reports, setReports] = useState<Record<string, unknown>[]>([]);
  const [isLive, setIsLive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Feature Modals
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [pgModalOpen, setPgModalOpen] = useState(false);
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [higherAuthModalOpen, setHigherAuthModalOpen] = useState(false);
  const [proofCameraOpen, setProofCameraOpen] = useState(false);

  const [nextStatus, setNextStatus] = useState<TicketStatus>("Resolved");
  const [techActor, setTechActor] = useState("Maintenance Team");
  const [techNote, setTechNote] = useState(
    "Problem fixed, damaged part replaced, and area cleaned."
  );
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);

  const loadTicket = useCallback(async () => {
    if (!ticketId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTicketDetail(ticketId);
      setTicket(res.data.ticket);
      setDispatches(res.data.dispatches);
      setReports(res.data.reports);
      setIsLive(res.isLive);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load issue details");
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    void loadTicket();
  }, [loadTicket]);

  const completedStages = useMemo(() => {
    if (!ticket) return new Set<string>();
    const reached = new Set<string>(ticket.timeline.map((t) => t.stage));
    const idx = LIFECYCLE_STAGES.indexOf(ticket.status);
    if (idx >= 0) {
      for (let i = 0; i <= idx; i++) {
        reached.add(LIFECYCLE_STAGES[i]);
      }
    }
    return reached;
  }, [ticket]);

  const handleTechnicianUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
    setBusyAction("status");
    setActionFeedback(null);
    setStatusFeedback(null);
    setStatusError(null);
    try {
      let updated: Ticket;
      if (proofFile) {
        const form = new FormData();
        form.append("status", nextStatus);
        form.append("actor", techActor.trim() || "Maintenance Team");
        form.append("note", techNote.trim());
        form.append("proof_photo", proofFile);
        updated = await updateTicketStatus(ticket.ticket_id, form);
      } else {
        updated = await updateTicketStatus(ticket.ticket_id, {
          status: nextStatus,
          actor: techActor.trim() || "Maintenance Team",
          note: techNote.trim(),
        });
      }
      setTicket(updated);
      const msg = `Issue #${updated.ticket_id} marked as ${formatStatusLabel(updated.status)}. Saved: ${updated.eco_impact.total_saved_estimate} ${updated.eco_impact.unit === "none" ? "" : updated.eco_impact.unit}.`;
      setActionFeedback(msg);
      setStatusFeedback(msg);
      await loadTicket();
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : "Could not save status update.";
      setStatusError(errMsg);
      setActionFeedback(errMsg);
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm text-slate-700 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
          <span>Loading issue #{ticketId}...</span>
        </div>
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <AlertTriangle className="h-10 w-10 text-rose-500" />
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">Issue Not Found</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {error || `Could not find #${ticketId}.`}
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Dashboard</span>
        </Link>
      </div>
    );
  }

  const isPublic = ticket.service_sector === "public";
  const photoSrc = buildMediaUrl(ticket.photo_url);
  const proofSrc = buildMediaUrl(ticket.proof_photo_url) || proofPreview;

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                #{ticket.ticket_id}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                  isPublic
                    ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
                }`}
              >
                {isPublic ? "Public Place" : "Private Venue"}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                {formatStatusLabel(ticket.status)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold ${
                isLive
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
              }`}
            >
              {isLive ? "System Online" : "Server Offline"}
            </span>
            <ThemeToggle />
            {user ? (
              <Link
                href={`/login?next=/tickets/${ticket.ticket_id}`}
                className="hidden items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 sm:inline-flex dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span className="max-w-[130px] truncate">{user.email}</span>
              </Link>
            ) : (
              <Link
                href={`/login?next=/tickets/${ticket.ticket_id}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setEmailModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Write Email</span>
            </button>
            <Link
              href="/report"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Report Issue</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] space-y-6 px-4 py-6 sm:px-6">
        {!isLive && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200">
            <span>
              Backend server is not reachable right now. Saving status updates or sending emails requires a live backend connection.
            </span>
            <button
              type="button"
              onClick={() => void loadTicket()}
              className="rounded-xl bg-amber-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
            >
              Reconnect to Server
            </button>
          </div>
        )}
        {actionFeedback && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{actionFeedback}</span>
          </div>
        )}

        {/* Top Summary Bento Card */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-mono font-bold text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
                  {ticket.priority} ({ticket.priority_score}/100)
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                  {ticket.category}
                </span>
                <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <Clock className="h-3.5 w-3.5" />
                  Target Fix Time:{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {formatReadableDateTime(ticket.sla.deadline_iso)}
                  </strong>
                </span>
                {ticket.sla.is_breached && (
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                    Late · Sent to Higher Authority
                  </span>
                )}
              </div>

              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                {ticket.title}
              </h1>
              <p className="max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {ticket.description}
              </p>
              {ticket.voice_transcript && (
                <p className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300">
                  <strong className="text-blue-700 dark:text-blue-300">
                    Voice Note Summary:
                  </strong>{" "}
                  &ldquo;{ticket.voice_transcript}&rdquo;
                </p>
              )}
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-3 sm:w-80">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/80">
                <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <GitMerge className="h-3.5 w-3.5 text-amber-500" />
                  Combined Reports
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                  {ticket.duplicate_cluster.merged_report_count}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  people reported this
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/80">
                <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {ticket.eco_impact.resource_type === "electricity" ? (
                    <Zap className="h-3.5 w-3.5 text-amber-500" />
                  ) : (
                    <Droplets className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                  )}
                  Resource Saved
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-cyan-700 dark:text-cyan-300">
                  {ticket.eco_impact.total_saved_estimate}{" "}
                  <span className="text-xs">
                    {ticket.eco_impact.unit === "none" ? "" : ticket.eco_impact.unit}
                  </span>
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {ticket.eco_impact.estimated_waste_per_hour}{" "}
                  {ticket.eco_impact.unit === "none" ? "units" : ticket.eco_impact.unit}/hr rate
                </p>
              </div>
            </div>
          </div>

          {/* Fix Progress Stepper */}
          <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800/80">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Fix Progress
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPgModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>PG / Owner Alert (Email, WhatsApp &amp; Call)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void downloadEvidencePackPdf(ticket.ticket_id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Evidence Pack PDF</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {LIFECYCLE_STAGES.map((stage, idx) => {
                const done = completedStages.has(stage);
                const current = ticket.status === stage;
                return (
                  <div
                    key={stage}
                    className={`rounded-2xl border px-3 py-2 text-xs transition ${
                      current
                        ? "border-blue-400 bg-blue-50 text-blue-900 dark:border-blue-400/60 dark:bg-blue-600/20 dark:text-white"
                        : done
                        ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/10 dark:text-emerald-200"
                        : "border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-500"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span>0{idx + 1}</span>
                      {done && (
                        <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      )}
                    </div>
                    <p className="mt-1 font-semibold">{formatStatusLabel(stage)}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Main 12-Col Bento Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 6 Cols */}
          <div className="space-y-6 lg:col-span-6">
            <ContactDispatchCard
              sector={ticket.service_sector}
              venueName={ticket.location.venue_name}
              formattedAddress={ticket.location.formatted_address}
              venueType={ticket.venue_type}
              placeId={ticket.location.place_id}
              lat={ticket.location.lat}
              lng={ticket.location.lng}
              assignedAuthority={ticket.assigned_authority}
              venueContact={ticket.venue_contact}
              escalationPortal={ticket.dispatch.escalation_portal}
              escalationUrl={ticket.dispatch.escalation_url}
              escalationHelpline={ticket.dispatch.escalation_helpline}
              emailDispatched={ticket.dispatch.email_dispatched}
              dispatchTimestamp={ticket.dispatch.dispatch_timestamp}
              mailtoLink={ticket.dispatch.mailto_link}
              telLink={ticket.dispatch.tel_link}
              onSendEmail={() => setEmailModalOpen(true)}
              onCallHelpline={() => setCallModalOpen(true)}
              onEscalate={() => setHigherAuthModalOpen(true)}
              busyAction={busyAction}
            />

            {/* Messages & Calls Sent */}
            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Messages &amp; Calls Sent
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {dispatches.length} sent
                </span>
              </div>

              {dispatches.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No notices sent yet. Click &ldquo;Send Official Email&rdquo; above to notify the
                  responsible team.
                </p>
              ) : (
                <div className="space-y-3">
                  {dispatches.map((d) => (
                    <div
                      key={d.dispatch_id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/75"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {d.channel === "escalate"
                            ? "Reported to Higher Authority"
                            : d.channel === "whatsapp"
                            ? "WhatsApp Photo Alert"
                            : d.channel === "call"
                            ? "Call to Raise Dispute"
                            : "Email with Attachment"}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {d.delivery_status === "sent_resend" || d.delivery_status === "sent_smtp"
                            ? "Email Delivered"
                            : d.delivery_status === "whatsapp_link_ready"
                            ? "WhatsApp Ready"
                            : d.delivery_status === "call_dispute_logged"
                            ? "Dispute Call Logged"
                            : d.delivery_status === "escalated"
                            ? "Sent to Higher Authority"
                            : "Saved in Audit Log"}
                        </span>
                      </div>
                      <p className="mt-1 font-semibold text-slate-900 dark:text-slate-200">
                        {d.subject}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                        {d.body_text}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{formatReadableDateTime(d.timestamp)}</span>
                        {d.sender_email && (
                          <span className="font-mono text-[10px]">From: {d.sender_email}</span>
                        )}
                        {d.has_attachment && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                            <Paperclip className="h-2.5 w-2.5" />
                            {d.attachment_name || "Photo & PDF attached"}
                          </span>
                        )}
                        {d.whatsapp_link && (
                          <a
                            href={d.whatsapp_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                          >
                            <span>Send on WhatsApp</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                        <a
                          href={d.mailto_link}
                          className="font-semibold text-blue-600 hover:underline dark:text-blue-300"
                        >
                          Send Email with Attachment
                        </a>
                        <a
                          href={d.escalation_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline dark:text-amber-300"
                        >
                          <span>{d.escalation_portal}</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 6 Cols */}
          <div className="space-y-6 lg:col-span-6">
            {/* Update Status + Proof Photo */}
            <form
              onSubmit={handleTechnicianUpdate}
              className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25"
            >
              <div className="mb-3 flex items-center gap-2">
                <Wrench className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Update Status &amp; Upload Proof Photo
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Update Status To
                  </label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as TicketStatus)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="Assigned">Team Assigned</option>
                    <option value="In Progress">Being Fixed</option>
                    <option value="Resolved">Fixed</option>
                    <option value="Verified">Verified Fixed</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Updated By
                  </label>
                  <input
                    type="text"
                    value={techActor}
                    onChange={(e) => setTechActor(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="mt-3">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Repair Note
                </label>
                <textarea
                  rows={2}
                  value={techNote}
                  onChange={(e) => setTechNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setProofCameraOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-200"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>Snap Proof Camera</span>
                  </button>

                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-emerald-500/50">
                    <Camera className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{proofFile ? proofFile.name : "Upload Proof Photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setProofFile(f);
                        if (f) setProofPreview(URL.createObjectURL(f));
                      }}
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={busyAction === "status"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busyAction === "status" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {busyAction === "status"
                      ? "Saving Update & Photo..."
                      : `Mark ${formatStatusLabel(nextStatus)}`}
                  </span>
                </button>
              </div>

              {statusError && (
                <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
                  {statusError}
                </p>
              )}
              {statusFeedback && (
                <p className="mt-3 flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{statusFeedback}</span>
                </p>
              )}
            </form>

            {/* Evidence Photos */}
            {(photoSrc || proofSrc) && (
              <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
                <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                  Before &amp; After Photos
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {photoSrc && (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950">
                      <p className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Reported Problem Photo
                      </p>
                      <img
                        src={photoSrc}
                        alt="Reported problem"
                        className="h-44 w-full rounded-xl object-cover"
                      />
                    </div>
                  )}
                  {proofSrc && (
                    <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/40 p-2 dark:border-emerald-500/35 dark:bg-slate-950">
                      <p className="mb-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        After-Fix Proof Photo
                      </p>
                      <img
                        src={proofSrc}
                        alt="Proof of repair"
                        className="h-44 w-full rounded-xl object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step-by-Step Activity History */}
            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Step-by-Step Activity History
                </h2>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {ticket.timeline.length} updates
                </span>
              </div>

              <ol className="space-y-3 border-l-2 border-slate-200 pl-4 dark:border-slate-800">
                {ticket.timeline.map((ev, idx) => (
                  <li key={`${ev.stage}-${idx}`} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-600 dark:border-slate-950 dark:bg-blue-400" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {formatStageLabel(ev.stage)}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {formatReadableDateTime(ev.timestamp)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {ev.note}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                      By {ev.actor}
                    </p>
                  </li>
                ))}
              </ol>
            </div>

            {/* Individual Reports Combined */}
            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
              <div className="mb-3 flex items-center gap-2">
                <Users className="h-4 w-4 text-amber-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Individual Reports Combined ({reports.length})
                </h2>
              </div>
              <div className="max-h-52 space-y-2 overflow-y-auto">
                {reports.map((rep, idx) => (
                  <div
                    key={String(rep.report_id || idx)}
                    className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/70"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {String(rep.reporter_name || "Reporter")}
                      </span>
                      <span>
                        {formatReadableDateTime(
                          rep.created_at ? String(rep.created_at) : null
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      {String(rep.description || ticket.description)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      <EmailComposerModal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        ticket={ticket}
        onSent={(rec) => {
          setActionFeedback(
            rec.delivery_status === "sent_resend" || rec.delivery_status === "sent_smtp"
              ? `Email sent with photo & PDF attached to ${rec.recipient_email}.`
              : `Email notice saved for ${rec.recipient_email}.`
          );
          void loadTicket();
        }}
      />

      <PgComplaintModal
        isOpen={pgModalOpen}
        onClose={() => setPgModalOpen(false)}
        ticket={ticket}
        onDispatched={() => {
          setActionFeedback("Complaint alert logged and ready.");
          void loadTicket();
        }}
      />

      <CallHelplineModal
        isOpen={callModalOpen}
        onClose={() => setCallModalOpen(false)}
        ticket={ticket}
        onLogged={(rec) => {
          setActionFeedback(`Call dispute logged for ${rec.recipient_phone || "owner helpline"}.`);
          void loadTicket();
        }}
      />

      <HigherAuthorityModal
        isOpen={higherAuthModalOpen}
        onClose={() => setHigherAuthModalOpen(false)}
        ticket={ticket}
        onReported={(rec) => {
          setActionFeedback(`Reported to Higher Authority: ${rec.escalation_portal}.`);
          void loadTicket();
        }}
      />

      <CameraCaptureModal
        isOpen={proofCameraOpen}
        onClose={() => setProofCameraOpen(false)}
        onCapture={(file) => {
          setProofFile(file);
          setProofPreview(URL.createObjectURL(file));
        }}
        title="Snap After-Fix Proof Photo"
      />
    </div>
  );
}
