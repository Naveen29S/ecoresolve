"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Phone,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import CameraCaptureModal from "@/components/CameraCaptureModal";
import {
  dispatchTicket,
  updateTicketStatus,
  type DispatchRecord,
  type Ticket,
  type TicketStatus,
} from "@/lib/api";
import { formatStatusLabel } from "@/lib/format";

/* 1. Call Helpline Modal */
export function CallHelplineModal({
  isOpen,
  onClose,
  ticket,
  onLogged,
}: {
  isOpen: boolean;
  onClose: () => void;
  ticket: Ticket | null;
  onLogged?: (record: DispatchRecord) => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  if (!isOpen || !ticket) return null;

  const phone = ticket.venue_contact.official_phone || ticket.dispatch.escalation_helpline || "1915";
  const telHref = `tel:${phone.replace(/[^+\d]/g, "")}`;

  const handleLogCall = async () => {
    setBusy(true);
    try {
      const rec = await dispatchTicket(ticket.ticket_id, {
        channel: "call",
        custom_message: note.trim() || `Called ${phone} regarding #${ticket.ticket_id}`,
      });
      setDoneMsg(`Call logged for ${phone}.`);
      if (onLogged) onLogged(rec);
    } catch {
      setDoneMsg("Call logged locally.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Call to Raise Dispute"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Call to Raise Dispute · #{ticket.ticket_id}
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

        <div className="space-y-4 p-5 text-xs">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-center dark:border-emerald-500/30 dark:bg-emerald-950/25">
            <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              {ticket.assigned_authority}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
              {phone}
            </p>
            <a
              href={telHref}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Call to Raise Dispute</span>
            </a>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
            <p className="font-bold text-slate-800 dark:text-slate-200">Quick Call Script</p>
            <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-400">
              &ldquo;Hello, I am reporting a {ticket.priority.toLowerCase()} {ticket.category} issue
              at {ticket.location.venue_name} ({ticket.location.formatted_address}). Reference #
              {ticket.ticket_id}. {ticket.description}&rdquo;
            </p>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-600 dark:text-slate-400">
              Call Notes (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Spoke to maintenance supervisor, repair promised by 4 PM"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {doneMsg && (
            <p className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>{doneMsg}</span>
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              Close
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleLogCall()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-blue-600 disabled:opacity-50 dark:bg-slate-800"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Log Dispute Call</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* 2. Escalate to Government Helpdesk Modal */
export function EscalateModal({
  isOpen,
  onClose,
  ticket,
  onEscalated,
}: {
  isOpen: boolean;
  onClose: () => void;
  ticket: Ticket | null;
  onEscalated?: (record: DispatchRecord) => void;
}) {
  const [reason, setReason] = useState(
    "Unresolved past target time — reporting to higher authority."
  );
  const [busy, setBusy] = useState(false);
  const [doneRec, setDoneRec] = useState<DispatchRecord | null>(null);

  if (!isOpen || !ticket) return null;

  const handleEscalate = async () => {
    setBusy(true);
    try {
      const rec = await dispatchTicket(ticket.ticket_id, {
        channel: "escalate",
        custom_message: reason.trim(),
      });
      setDoneRec(rec);
      if (onEscalated) onEscalated(rec);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Report to Higher Authority"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Report #{ticket.ticket_id} to Higher Authority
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

        <div className="space-y-4 p-5 text-xs">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 dark:border-amber-500/30 dark:bg-amber-950/25">
            <p className="font-bold text-amber-900 dark:text-amber-300">
              {ticket.dispatch.escalation_portal}
            </p>
            {ticket.dispatch.escalation_helpline && (
              <p className="mt-1 font-mono text-amber-800 dark:text-amber-200">
                Helpline: {ticket.dispatch.escalation_helpline}
              </p>
            )}
            <a
              href={ticket.dispatch.escalation_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline dark:text-blue-300"
            >
              <span>Open Official Portal</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Reason for Higher Authority Report
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {doneRec && (
            <p className="flex items-center gap-1.5 rounded-xl bg-rose-50 px-3 py-2 font-semibold text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>Higher authority report saved and alert sent.</span>
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              Close
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEscalate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Confirm Report</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* 3. Quick Mark Fixed + Camera Proof Modal */
export function ResolveIssueModal({
  isOpen,
  onClose,
  ticket,
  onUpdated,
}: {
  isOpen: boolean;
  onClose: () => void;
  ticket: Ticket | null;
  onUpdated?: (updated: Ticket) => void;
}) {
  const [status, setStatus] = useState<TicketStatus>("Resolved");
  const [actor, setActor] = useState("Maintenance Team");
  const [note, setNote] = useState("Problem fixed and verified.");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !ticket) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let updated: Ticket;
      if (proofFile) {
        const form = new FormData();
        form.append("status", status);
        form.append("actor", actor.trim() || "Maintenance Team");
        form.append("note", note.trim());
        form.append("proof_photo", proofFile);
        updated = await updateTicketStatus(ticket.ticket_id, form);
      } else {
        updated = await updateTicketStatus(ticket.ticket_id, {
          status,
          actor: actor.trim() || "Maintenance Team",
          note: note.trim(),
        });
      }
      if (onUpdated) onUpdated(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update issue status.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Mark Fixed and Upload Proof"
      >
        <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Update Repair Status · #{ticket.ticket_id}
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

          <form onSubmit={handleSave} className="space-y-4 p-5 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  New Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TicketStatus)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                >
                  <option value="Assigned">Team Assigned</option>
                  <option value="In Progress">Being Fixed</option>
                  <option value="Resolved">Fixed</option>
                  <option value="Verified">Verified Fixed</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Updated By
                </label>
                <input
                  type="text"
                  value={actor}
                  onChange={(e) => setActor(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                Repair Note
              </label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  After-Fix Photo Proof
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-300"
                  >
                    <Camera className="h-3 w-3" />
                    <span>Snap Photo</span>
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                    <Upload className="h-3 w-3" />
                    <span>Upload</span>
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
              </div>
              {proofPreview && (
                <img
                  src={proofPreview}
                  alt="Proof preview"
                  className="mt-2 h-32 w-full rounded-xl object-cover"
                />
              )}
            </div>

            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{busy ? "Updating..." : `Save as ${formatStatusLabel(status)}`}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <CameraCaptureModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => {
          setProofFile(file);
          setProofPreview(URL.createObjectURL(file));
        }}
        title="Snap After-Fix Proof Photo"
      />
    </>
  );
}
