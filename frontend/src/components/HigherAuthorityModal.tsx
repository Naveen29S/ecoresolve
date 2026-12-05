"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileDown,
  Landmark,
  Loader2,
  ShieldAlert,
  Utensils,
  X,
} from "lucide-react";
import {
  dispatchTicket,
  downloadEvidencePackPdf,
  type DispatchRecord,
  type Ticket,
} from "@/lib/api";

interface HigherAuthorityModalProps {
  isOpen: boolean;
  onClose: () => void;
  ticket: Ticket | null;
  onReported?: (record: DispatchRecord) => void;
}

export default function HigherAuthorityModal({
  isOpen,
  onClose,
  ticket,
  onReported,
}: HigherAuthorityModalProps) {
  const [reason, setReason] = useState(
    "Owner has not fixed the problem after email/WhatsApp/phone outreach."
  );
  const [busy, setBusy] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !ticket) return null;

  const handleDownloadEvidencePack = async () => {
    setDownloadingPdf(true);
    setError(null);
    try {
      await downloadEvidencePackPdf(ticket.ticket_id);
      setDoneMsg("Full Evidence Pack PDF downloaded with photos & contact logs.");
    } catch {
      setError("Could not download PDF while server is offline.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSubmitToHigherAuthority = async () => {
    setBusy(true);
    setError(null);
    try {
      const rec = await dispatchTicket(ticket.ticket_id, {
        channel: "escalate",
        custom_message: reason.trim(),
      });
      setDoneMsg(`Recorded official report for ${ticket.dispatch.escalation_portal}.`);
      if (onReported) onReported(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record higher-authority report.");
    } finally {
      setBusy(false);
    }
  };

  const authorities = [
    {
      title: "Food Safety — FSSAI (1800-112-100)",
      desc: "For PG mess food, stale food, water contamination, or restaurant hygiene issues.",
      url: "https://fssai.gov.in/food-safety-connect",
      cta: "Report to Food Safety (FSSAI)",
      badge: "Food & Kitchen",
      icon: Utensils,
      accent:
        "border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200",
    },
    {
      title: "Consumer Helpline — NCH (1915)",
      desc: "For PG / Hostel water, power, Wi-Fi, refund, mall, or private business disputes (WhatsApp 8800001915).",
      url: "https://consumerhelpline.gov.in/",
      cta: "Report to Consumer Helpline (1915)",
      badge: "PGs, Hostels & Malls",
      icon: ShieldAlert,
      accent:
        "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/25 dark:text-emerald-200",
    },
    {
      title: "City Helpline — 1913 / CPGRAMS",
      desc: "For municipal sanitation, drainage, street potholes, flooded subways, or govt offices.",
      url: "https://pgportal.gov.in/",
      cta: "Report to Govt Helpline (CPGRAMS)",
      badge: "Public & Civic",
      icon: Landmark,
      accent:
        "border-blue-200 bg-blue-50/70 text-blue-900 dark:border-blue-500/30 dark:bg-blue-950/25 dark:text-blue-200",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="No Reply Report to Higher Authority"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                No Reply? Report #{ticket.ticket_id} to Higher Authority
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Download your proof PDF and file with government or consumer authorities
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
          {/* 1-Click Evidence Pack Download Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white dark:border-slate-700">
            <div>
              <p className="font-bold">Full Evidence Pack (PDF + Photos + Contact Log)</p>
              <p className="mt-0.5 text-[11px] text-slate-300">
                Includes problem photo, timestamps, and unanswered email/WhatsApp/call attempts
              </p>
            </div>
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadEvidencePack()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {downloadingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDown className="h-3.5 w-3.5" />
              )}
              <span>Download Full Evidence Pack (PDF + Photos)</span>
            </button>
          </div>

          {/* 3 Clean Authority Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {authorities.map((auth) => {
              const Icon = auth.icon;
              return (
                <div
                  key={auth.title}
                  className={`flex flex-col justify-between rounded-2xl border p-3.5 ${auth.accent}`}
                >
                  <div>
                    <span className="inline-block rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-900/70 dark:text-slate-200">
                      {auth.badge}
                    </span>
                    <div className="mt-2 flex items-start gap-1.5">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                      <p className="font-bold leading-snug">{auth.title}</p>
                    </div>
                    <p className="mt-1.5 text-[11px] opacity-85">{auth.desc}</p>
                  </div>
                  <a
                    href={auth.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center justify-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-900 shadow-sm hover:bg-slate-100 dark:bg-slate-900 dark:text-white"
                  >
                    <span>{auth.cta}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              );
            })}
          </div>

          {/* Reason Input & Confirm */}
          <div>
            <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Reason for Higher Authority Report
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </p>
          )}

          {doneMsg && (
            <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{doneMsg}</span>
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Close
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSubmitToHigherAuthority()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              <span>Mark as Sent to Higher Authority</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
