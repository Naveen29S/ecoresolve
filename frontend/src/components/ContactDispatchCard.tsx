"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Landmark,
  Mail,
  MapPin,
  Phone,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { ServiceSector, VenueContact } from "@/lib/api";
import {
  formatContactSourceLabel,
  formatHigherAuthorityAction,
  formatReadableDateTime,
  formatVenueTypeLabel,
} from "@/lib/format";

interface ContactDispatchCardProps {
  sector: ServiceSector;
  venueName: string;
  formattedAddress: string;
  venueType: string;
  placeId: string;
  lat?: number;
  lng?: number;
  assignedAuthority: string;
  venueContact: VenueContact;
  escalationPortal: string;
  escalationUrl: string;
  escalationHelpline?: string | null;
  fromCache?: boolean;
  emailDispatched?: boolean;
  dispatchTimestamp?: string | null;
  mailtoLink?: string | null;
  telLink?: string | null;
  onSendEmail?: () => void;
  onCallHelpline?: () => void;
  onEscalate?: () => void;
  busyAction?: string | null;
}

export default function ContactDispatchCard({
  sector,
  venueName,
  formattedAddress,
  venueType,
  lat,
  lng,
  assignedAuthority,
  venueContact,
  escalationPortal,
  escalationUrl,
  escalationHelpline,
  fromCache = false,
  emailDispatched = false,
  dispatchTimestamp,
  mailtoLink,
  telLink,
  onSendEmail,
  onCallHelpline,
  onEscalate,
  busyAction,
}: ContactDispatchCardProps) {
  const [showExtraNumbers, setShowExtraNumbers] = useState(false);
  const isPublic = sector === "public";
  const resolvedTel =
    telLink ||
    (venueContact.official_phone
      ? `tel:${venueContact.official_phone.replace(/[^+\d]/g, "")}`
      : null);
  const resolvedMailto =
    mailtoLink ||
    (venueContact.official_email ? `mailto:${venueContact.official_email}` : null);
  const extraPhones = venueContact.additional_phones || [];

  return (
    <div
      className={`overflow-hidden rounded-3xl border bg-white shadow-sm dark:bg-slate-900/80 ${
        isPublic
          ? "border-blue-200 shadow-blue-100/60 dark:border-blue-500/35 dark:shadow-black/25"
          : "border-emerald-200 shadow-emerald-100/60 dark:border-emerald-500/35 dark:shadow-black/25"
      }`}
    >
      {/* Header Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5 ${
          isPublic
            ? "border-blue-100 bg-blue-50/70 dark:border-blue-500/20 dark:bg-blue-950/35"
            : "border-emerald-100 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-950/35"
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
              isPublic
                ? "border-blue-200 bg-white text-blue-700 dark:border-blue-400/40 dark:bg-blue-500/20 dark:text-blue-200"
                : "border-emerald-200 bg-white text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-200"
            }`}
          >
            {isPublic ? (
              <Landmark className="h-3.5 w-3.5" />
            ) : (
              <Building2 className="h-3.5 w-3.5" />
            )}
            {isPublic ? "Public Place (Government / Civic)" : "Private Venue (Business / Hostel)"}
          </span>

          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-300">
            {formatVenueTypeLabel(venueType)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {fromCache && (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
              <Sparkles className="h-3 w-3 text-amber-500" />
              Saved Contact
            </span>
          )}
          {emailDispatched && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Notice Sent
            </span>
          )}
        </div>
      </div>

      {/* Body Details */}
      <div className="space-y-4 p-5">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {venueName}
          </h3>
          <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>{formattedAddress}</span>
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-950 dark:text-slate-300">
              <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              Map Location Verified
            </span>
            {lat !== undefined && lng !== undefined && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/80 px-2.5 py-1 font-mono text-[10px] font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-200"
              >
                <MapPin className="h-3 w-3" />
                <span>
                  {lat.toFixed(4)}, {lng.toFixed(4)}
                </span>
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            )}
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600 dark:bg-slate-950 dark:text-slate-300">
              Handled by:{" "}
              <strong className="text-slate-900 dark:text-white">
                {assignedAuthority}
              </strong>
            </span>
          </div>
          {lat !== undefined && lng !== undefined && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950">
              <iframe
                title={`Google Map location for ${venueName}`}
                src={`https://maps.google.com/maps?q=${lat},${lng}&z=16&output=embed`}
                loading="lazy"
                className="h-36 w-full border-0"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          )}
        </div>

        {/* Contact Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/75">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Official Phone Number
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
                <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {venueContact.official_phone || "Not listed"}
              </span>
              {resolvedTel && (
                <a
                  href={resolvedTel}
                  className="rounded-lg border border-emerald-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300"
                >
                  Call to Raise Dispute
                </a>
              )}
            </div>
            {extraPhones.length > 0 && (
              <div className="mt-2 border-t border-slate-200/70 pt-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowExtraNumbers((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-300"
                >
                  <span>
                    {showExtraNumbers
                      ? "Hide extra numbers"
                      : `Show more numbers (+${extraPhones.length})`}
                  </span>
                  {showExtraNumbers ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
                {showExtraNumbers && (
                  <ul className="mt-1.5 space-y-1">
                    {extraPhones.map((p) => (
                      <li
                        key={`${p.label}-${p.number}`}
                        className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300"
                      >
                        <span>{p.label}</span>
                        <span className="font-mono font-semibold">{p.number}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/75">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Official Support Email
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs font-semibold text-blue-700 dark:text-blue-200">
                <Mail className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                <span className="truncate">
                  {venueContact.official_email || "Not available"}
                </span>
              </span>
              {resolvedMailto && (
                <a
                  href={resolvedMailto}
                  className="shrink-0 rounded-lg border border-blue-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
                >
                  Email
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Website & Source */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-xs dark:border-slate-800/80 dark:bg-slate-950/50">
          <div className="flex items-center gap-2">
            <Globe className="h-3.5 w-3.5 text-slate-400" />
            {venueContact.website_uri ? (
              <a
                href={venueContact.website_uri}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-300"
              >
                <span className="max-w-[230px] truncate">{venueContact.website_uri}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              <span className="text-slate-500">No website listed</span>
            )}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {formatContactSourceLabel(venueContact.contact_source)}
          </span>
        </div>

        {/* Higher Authority Backup */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 dark:border-amber-500/25 dark:bg-amber-950/20">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              Higher Authority Backup (If Ignored or Overdue)
            </p>
            <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
              {escalationPortal}
            </p>
            {escalationHelpline && (
              <p className="mt-0.5 font-mono text-[11px] text-amber-700 dark:text-amber-200/80">
                Toll-Free / Helpline: {escalationHelpline}
              </p>
            )}
          </div>
          <a
            href={escalationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100/70 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
          >
            <span>Open Portal</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {dispatchTimestamp && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Last notice sent:{" "}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {formatReadableDateTime(dispatchTimestamp)}
            </span>
          </p>
        )}

        {/* 1-Click Action Buttons */}
        {(onSendEmail || onCallHelpline || onEscalate) && (
          <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
            {onSendEmail && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={onSendEmail}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {busyAction === "email" ? "Sending..." : "Send Email with Attachment"}
                </span>
              </button>
            )}

            {onCallHelpline && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={onCallHelpline}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/40 dark:bg-emerald-600/20 dark:text-emerald-200 dark:hover:bg-emerald-600/30"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>
                  {busyAction === "call" ? "Logging..." : "Call to Raise Dispute"}
                </span>
              </button>
            )}

            {onEscalate && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={onEscalate}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/40 dark:bg-rose-600/20 dark:text-rose-200 dark:hover:bg-rose-600/30"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>
                  {busyAction === "escalate"
                    ? "Reporting..."
                    : formatHigherAuthorityAction(
                        isPublic ? "public" : "private",
                        escalationPortal
                      )}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
