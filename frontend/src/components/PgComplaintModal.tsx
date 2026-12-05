"use client";

import React, { useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  MessageCircle,
  Paperclip,
  PhoneCall,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import {
  dispatchTicket,
  draftComplaintEmail,
  fetchPgs,
  type DispatchRecord,
  type PhoneEntry,
  type Ticket,
} from "@/lib/api";

interface PgComplaintModalProps {
  isOpen: boolean;
  onClose: () => void;
  ticket: Ticket | null;
  onDispatched?: (record: DispatchRecord) => void;
}

export default function PgComplaintModal({
  isOpen,
  onClose,
  ticket,
  onDispatched,
}: PgComplaintModalProps) {
  const [showMorePhones, setShowMorePhones] = useState(false);
  const [extraPhones, setExtraPhones] = useState<PhoneEntry[]>([]);
  const [selectedPhone, setSelectedPhone] = useState("");
  const [websiteUri, setWebsiteUri] = useState<string | null>(null);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [drafting, setDrafting] = useState(false);

  const [busyChannel, setBusyChannel] = useState<"email" | "whatsapp" | "call" | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !ticket) {
      setStatusMessage(null);
      setLastWhatsappUrl(null);
      setError(null);
      setShowMorePhones(false);
      return;
    }

    const baseExtras = ticket.venue_contact.additional_phones || [];
    setExtraPhones(baseExtras);
    setSelectedPhone(ticket.venue_contact.official_phone || baseExtras[0]?.number || "");
    setRecipientEmail(ticket.venue_contact.official_email || "");
    setWebsiteUri(ticket.venue_contact.website_uri || null);

    // Enrich with PG directory numbers if matched
    void (async () => {
      const pgRes = await fetchPgs(ticket.location.venue_name);
      const match = pgRes.data.pgs[0];
      if (match && match.pg_name.toLowerCase().includes(ticket.location.venue_name.split(" ")[0].toLowerCase())) {
        if (!ticket.venue_contact.official_phone && match.primary_phone) {
          setSelectedPhone(match.primary_phone);
        }
        if (match.additional_phones?.length) {
          setExtraPhones(match.additional_phones);
        }
        if (!ticket.venue_contact.official_email && match.owner_email) {
          setRecipientEmail(match.owner_email);
        }
        if (!ticket.venue_contact.website_uri && match.website_or_blog_url) {
          setWebsiteUri(match.website_or_blog_url);
        }
      }
    })();

    setDrafting(true);
    void (async () => {
      try {
        const draft = await draftComplaintEmail(ticket.ticket_id, {
          tone: "formal",
          attach_photo: true,
        });
        setSubject(draft.subject);
        setBodyText(draft.body_text);
        if (draft.recipient_email) setRecipientEmail(draft.recipient_email);
      } catch {
        setSubject(`[#${ticket.ticket_id}] ${ticket.category} Complaint at ${ticket.location.venue_name}`);
        setBodyText(
          `Hello ${ticket.assigned_authority},\n\nWe are reporting a ${ticket.category} issue at ${ticket.location.venue_name} (${ticket.location.formatted_address}).\n\nIssue: ${ticket.description}\n\nPlease fix this before the target deadline. Photo and Evidence PDF are attached.`
        );
      } finally {
        setDrafting(false);
      }
    })();
  }, [isOpen, ticket]);

  if (!isOpen || !ticket) return null;

  const allPhoneEntries: PhoneEntry[] = [];
  if (ticket.venue_contact.official_phone) {
    allPhoneEntries.push({
      label: "Primary Contact",
      number: ticket.venue_contact.official_phone,
    });
  }
  for (const p of extraPhones) {
    if (!allPhoneEntries.some((x) => x.number === p.number)) {
      allPhoneEntries.push(p);
    }
  }
  const primaryDisplay = allPhoneEntries[0]?.number || "Not listed";
  const secondaryList = allPhoneEntries.slice(1);

  const handleSendEmail = async () => {
    if (!recipientEmail.trim()) {
      setError("No owner email found yet. Add an email address or use WhatsApp / Call.");
      return;
    }
    setBusyChannel("email");
    setError(null);
    try {
      const rec = await dispatchTicket(ticket.ticket_id, {
        channel: "email",
        recipient_email: recipientEmail.trim(),
        custom_subject: subject.trim(),
        custom_body: bodyText.trim(),
        attach_photo: true,
        attach_pdf: true,
      });
      setStatusMessage(
        rec.delivery_status === "sent_resend" || rec.delivery_status === "sent_smtp"
          ? `Email sent to ${recipientEmail} with photo & Evidence PDF attached.`
          : `Alert logged for ${recipientEmail} with photo & Evidence PDF ready.`
      );
      if (onDispatched) onDispatched(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send email.");
    } finally {
      setBusyChannel(null);
    }
  };

  const handleSendWhatsapp = async () => {
    if (!selectedPhone.trim()) {
      setError("Please enter or select a phone number for WhatsApp.");
      return;
    }
    setBusyChannel("whatsapp");
    setError(null);
    try {
      const rec = await dispatchTicket(ticket.ticket_id, {
        channel: "whatsapp",
        recipient_phone: selectedPhone.trim(),
      });
      const waUrl = rec.whatsapp_link || null;
      setLastWhatsappUrl(waUrl);
      setStatusMessage(`WhatsApp message prepared for ${selectedPhone} with photo & Evidence PDF links.`);
      if (waUrl && typeof window !== "undefined") {
        window.open(waUrl, "_blank", "noopener,noreferrer");
      }
      if (onDispatched) onDispatched(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare WhatsApp link.");
    } finally {
      setBusyChannel(null);
    }
  };

  const handleCallDispute = async () => {
    if (!selectedPhone.trim()) {
      setError("No phone number available to call.");
      return;
    }
    setBusyChannel("call");
    setError(null);
    try {
      const rec = await dispatchTicket(ticket.ticket_id, {
        channel: "call",
        recipient_phone: selectedPhone.trim(),
        custom_message: `Called ${selectedPhone.trim()} to raise repair dispute for #${ticket.ticket_id}`,
      });
      setStatusMessage(`Call dispute logged for ${selectedPhone}. Opening dialer if supported.`);
      if (rec.tel_link && typeof window !== "undefined") {
        window.location.href = rec.tel_link;
      }
      if (onDispatched) onDispatched(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log call attempt.");
    } finally {
      setBusyChannel(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Send Complaint to Owner or PG Management"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Send Complaint to {ticket.location.venue_name}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Choose Email Attachment, WhatsApp Photo Link, or Phone Call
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
          {/* PG / Venue Contact Bento Card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  {ticket.location.venue_name}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  {ticket.location.formatted_address}
                </p>
              </div>
              {websiteUri && (
                <a
                  href={websiteUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:underline dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
                >
                  <Globe className="h-3 w-3" />
                  <span>Website / Blog</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>

            {/* Multiple Phone Numbers + Expandable Show more */}
            <div className="mt-3 border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Primary Phone:
                  </span>{" "}
                  <button
                    type="button"
                    onClick={() => setSelectedPhone(primaryDisplay)}
                    className={`ml-1 rounded-lg px-2 py-0.5 font-mono font-bold ${
                      selectedPhone === primaryDisplay
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                        : "text-slate-900 dark:text-white"
                    }`}
                  >
                    {primaryDisplay}
                  </button>
                </div>

                {secondaryList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowMorePhones((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
                  >
                    <span>
                      {showMorePhones
                        ? "Hide extra numbers"
                        : `Show more numbers (+${secondaryList.length})`}
                    </span>
                    {showMorePhones ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                )}
              </div>

              {showMorePhones && secondaryList.length > 0 && (
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {secondaryList.map((entry) => (
                    <button
                      key={`${entry.label}-${entry.number}`}
                      type="button"
                      onClick={() => setSelectedPhone(entry.number)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                        selectedPhone === entry.number
                          ? "border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-500/15 dark:text-emerald-200"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                      }`}
                    >
                      <span className="font-semibold">{entry.label}</span>
                      <span className="font-mono text-[11px]">{entry.number}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Email + Attachment Editor */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Owner / Warden Email
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="owner@venue.in"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Target Phone (WhatsApp / Call)
                </label>
                <input
                  type="text"
                  value={selectedPhone}
                  onChange={(e) => setSelectedPhone(e.target.value)}
                  placeholder="+91 98400 12345"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Complaint Subject &amp; Message
                </label>
                <span className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-300">
                  <Sparkles className="h-3 w-3" />
                  {drafting ? "Writing draft..." : "Includes Photo + Evidence PDF"}
                </span>
              </div>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mb-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
              <textarea
                rows={4}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 leading-relaxed text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3 py-2 text-[11px] font-semibold text-blue-800 dark:border-blue-500/30 dark:bg-blue-950/25 dark:text-blue-300">
              <Paperclip className="h-3.5 w-3.5" />
              <span>
                Attachments ready: {ticket.photo_url ? "Issue Photo + " : ""}Official Evidence PDF
              </span>
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </p>
          )}

          {statusMessage && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {statusMessage}
              </span>
              {lastWhatsappUrl && (
                <a
                  href={lastWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  <span>Open WhatsApp</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          {/* 3 Multi-Channel Action Buttons */}
          <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
            <button
              type="button"
              disabled={Boolean(busyChannel)}
              onClick={() => void handleSendEmail()}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-blue-600 px-3.5 py-2.5 font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
            >
              {busyChannel === "email" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Mail className="h-3.5 w-3.5" />
              )}
              <span>Send Email with Photo Attachment</span>
            </button>

            <button
              type="button"
              disabled={Boolean(busyChannel)}
              onClick={() => void handleSendWhatsapp()}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-3.5 py-2.5 font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {busyChannel === "whatsapp" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MessageCircle className="h-3.5 w-3.5" />
              )}
              <span>Send Photo Link on WhatsApp</span>
            </button>

            <button
              type="button"
              disabled={Boolean(busyChannel)}
              onClick={() => void handleCallDispute()}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {busyChannel === "call" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PhoneCall className="h-3.5 w-3.5 text-amber-600" />
              )}
              <span>Call to Raise Dispute</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
