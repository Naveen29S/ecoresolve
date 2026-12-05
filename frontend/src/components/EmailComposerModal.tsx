"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  Paperclip,
  Send,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import CameraCaptureModal from "@/components/CameraCaptureModal";
import {
  attachTicketPhoto,
  buildMediaUrl,
  dispatchTicket,
  draftComplaintEmail,
  type DispatchRecord,
  type Ticket,
} from "@/lib/api";

interface EmailComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  ticket: Ticket | null;
  onSent?: (record: DispatchRecord, updatedTicket?: Ticket) => void;
}

export default function EmailComposerModal({
  isOpen,
  onClose,
  ticket,
  onSent,
}: EmailComposerModalProps) {
  const { user } = useAuth();

  const [tone, setTone] = useState<"formal" | "urgent" | "follow_up">("formal");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [customNote, setCustomNote] = useState("");
  const [attachPhoto, setAttachPhoto] = useState(true);
  const [draftMode, setDraftMode] = useState("");

  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentResult, setSentResult] = useState<DispatchRecord | null>(null);

  const generateDraft = useCallback(
    async (
      targetTicket: Ticket,
      selectedTone: "formal" | "urgent" | "follow_up",
      noteText: string,
      includePhoto: boolean
    ) => {
      setDrafting(true);
      setError(null);
      try {
        const draft = await draftComplaintEmail(targetTicket.ticket_id, {
          tone: selectedTone,
          custom_note: noteText.trim() || undefined,
          attach_photo: includePhoto,
        });
        setSubject(draft.subject);
        setBodyText(draft.body_text);
        if (draft.recipient_email) setRecipientEmail(draft.recipient_email);
        setAttachmentName(draft.attachment_name || null);
        setDraftMode(draft.draft_mode);
      } catch {
        // Clean local fallback if backend unavailable
        setSubject(
          `[${targetTicket.priority} · #${targetTicket.ticket_id}] ${targetTicket.category} Complaint at ${targetTicket.location.venue_name}`
        );
        setBodyText(
          `Dear ${targetTicket.assigned_authority},\n\nPlease inspect and resolve the ${targetTicket.category} issue at ${targetTicket.location.venue_name} (${targetTicket.location.formatted_address}).\n\nDetails: ${targetTicket.description}\n\nSincerely,\n${user?.name || "EcoResolve Reporter"}`
        );
        setRecipientEmail(targetTicket.venue_contact.official_email || "");
      } finally {
        setDrafting(false);
      }
    },
    [user?.name]
  );

  useEffect(() => {
    if (!isOpen || !ticket) {
      setSentResult(null);
      setError(null);
      return;
    }
    setRecipientEmail(ticket.venue_contact.official_email || "");
    setPhotoUrl(ticket.photo_url || null);
    setAttachPhoto(true);
    void generateDraft(ticket, tone, customNote, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, ticket?.ticket_id]);

  if (!isOpen || !ticket) return null;

  const handleAttachPhotoFile = async (file: File | null) => {
    if (!file) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const updated = await attachTicketPhoto(ticket.ticket_id, file);
      setPhotoUrl(updated.photo_url || null);
      setAttachPhoto(true);
      await generateDraft(updated, tone, customNote, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not attach photo.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientEmail.trim()) {
      setError("Please enter a recipient email address.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const record = await dispatchTicket(ticket.ticket_id, {
        channel: "email",
        recipient_email: recipientEmail.trim(),
        custom_subject: subject.trim(),
        custom_body: bodyText.trim(),
        attach_photo: attachPhoto,
        sender_email: user?.email,
        sender_name: user?.name,
      });
      setSentResult(record);
      if (onSent) onSent(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send complaint email.");
    } finally {
      setSending(false);
    }
  };

  const resolvedPhotoSrc = buildMediaUrl(photoUrl);

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Write and Send Complaint Email with AI"
      >
        <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
          {/* Header */}
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-6 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  AI Complaint Email Composer · #{ticket.ticket_id}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Drafted with AI and sent with your complaint photo attached
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close email modal"
              className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSendEmail} className="space-y-4 p-6">
            {/* Sender Identity Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/70">
              {user ? (
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-slate-700 dark:text-slate-300">
                    Sending as <strong className="text-slate-900 dark:text-white">{user.name}</strong>{" "}
                    (<span className="font-mono">{user.email}</span>)
                    {user.has_smtp_credentials && (
                      <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                        Direct Inbox Ready
                      </span>
                    )}
                  </span>
                </div>
              ) : (
                <span className="text-slate-600 dark:text-slate-400">
                  Not signed in — email will use the default system sender.
                </span>
              )}
              <Link
                href={`/login?next=/tickets/${ticket.ticket_id}`}
                onClick={onClose}
                className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                {user ? "Switch Email" : "Sign In with Your Email →"}
              </Link>
            </div>

            {/* Target + Tone + AI Regenerate */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Send To (Official Target Email)
                </label>
                <input
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="support@venue.in"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="sm:col-span-5">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email Tone
                </label>
                <div className="flex gap-2">
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value as "formal" | "urgent" | "follow_up")}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="formal">Polite &amp; Formal</option>
                    <option value="urgent">Urgent Warning</option>
                    <option value="follow_up">Follow-Up Reminder</option>
                  </select>
                  <button
                    type="button"
                    disabled={drafting}
                    onClick={() => void generateDraft(ticket, tone, customNote, attachPhoto)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {drafting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>AI Write</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Extra Note for AI */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Optional Note to Include in AI Draft
              </label>
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="e.g., Please inspect before 5 PM today..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>

            {/* Subject & Body */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email Subject
                </label>
                {draftMode && (
                  <span className="text-[10px] font-medium text-indigo-600 dark:text-indigo-300">
                    {draftMode.startsWith("gemini") ? "Written by Gemini AI" : "AI Template Ready"}
                  </span>
                )}
              </div>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Email Message
              </label>
              <textarea
                rows={7}
                required
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>

            {/* Photo Attachment Box */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Paperclip className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Complaint Photo Attachment
                  </span>
                  {attachmentName && (
                    <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                      {attachmentName}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-300"
                  >
                    <Camera className="h-3 w-3" />
                    <span>{resolvedPhotoSrc ? "Retake with Camera" : "Snap Photo"}</span>
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                    <Upload className="h-3 w-3" />
                    <span>{uploadingPhoto ? "Uploading..." : "Upload Photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleAttachPhotoFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>

              {resolvedPhotoSrc ? (
                <div className="mt-3 flex items-center gap-3">
                  <img
                    src={resolvedPhotoSrc}
                    alt="Complaint attachment"
                    className="h-16 w-24 rounded-xl border border-slate-200 object-cover dark:border-slate-800"
                  />
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={attachPhoto}
                      onChange={(e) => setAttachPhoto(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>Attach this photo to the email</span>
                  </label>
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                  No photo attached to this issue yet — use &ldquo;Snap Photo&rdquo; or
                  &ldquo;Upload Photo&rdquo; to attach visual proof before sending.
                </p>
              )}
            </div>

            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </p>
            )}

            {sentResult && (
              <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200">
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {sentResult.delivery_status === "sent_resend" ||
                    sentResult.delivery_status === "sent_smtp"
                      ? `Email sent with attachment to ${sentResult.recipient_email}${
                          sentResult.has_attachment ? ` (${sentResult.attachment_name})` : ""
                        }!`
                      : `Notice saved for ${sentResult.recipient_email}${
                          sentResult.has_attachment ? ` (${sentResult.attachment_name})` : ""
                        }.`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={sentResult.mailto_link}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-[11px] font-semibold text-blue-700 shadow-sm hover:bg-blue-50 dark:bg-slate-900 dark:text-blue-300"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Open Email App</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={sending || drafting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>{sending ? "Sending Email..." : "Send Email with Attachment"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <CameraCaptureModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void handleAttachPhotoFile(file)}
        title="Snap Photo to Attach to Complaint Email"
      />
    </>
  );
}
