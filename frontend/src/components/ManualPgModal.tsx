"use client";

import React, { useState } from "react";
import {
  Building2,
  CheckCircle2,
  Globe,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  createPg,
  extractPgContacts,
  type PgDirectoryEntry,
  type PhoneEntry,
} from "@/lib/api";

interface ManualPgModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialName?: string;
  onSaved?: (pg: PgDirectoryEntry) => void;
}

export default function ManualPgModal({
  isOpen,
  onClose,
  initialName = "",
  onSaved,
}: ManualPgModalProps) {
  const [pgName, setPgName] = useState(initialName);
  const [linkUrl, setLinkUrl] = useState("");
  const [primaryPhone, setPrimaryPhone] = useState("");
  const [extraPhones, setExtraPhones] = useState<PhoneEntry[]>([
    { label: "Hostel Warden", number: "" },
  ]);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");

  const [scanning, setScanning] = useState(false);
  const [scanSummary, setScanSummary] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAutoScan = async () => {
    if (!linkUrl.trim()) return;
    setScanning(true);
    setError(null);
    setScanSummary(null);
    try {
      const res = await extractPgContacts(linkUrl.trim());
      if (res.pg_name_hint && !pgName.trim()) {
        setPgName(res.pg_name_hint);
      }
      if (res.address_hint && !address.trim()) {
        setAddress(res.address_hint);
      }
      if (res.emails.length > 0 && !ownerEmail.trim()) {
        setOwnerEmail(res.emails[0]);
      }
      if (res.phones.length > 0) {
        setPrimaryPhone(res.phones[0].number);
        if (res.phones.length > 1) {
          setExtraPhones(res.phones.slice(1));
        }
      }
      setScanSummary(
        `Scanned page: found ${res.phones.length} phone(s) and ${res.emails.length} email(s).`
      );
    } catch {
      setError("Could not scan that link automatically — you can type contacts manually below.");
    } finally {
      setScanning(false);
    }
  };

  const handleAddPhoneRow = () => {
    setExtraPhones((prev) => [...prev, { label: "Reception / Other", number: "" }]);
  };

  const handleUpdatePhone = (idx: number, field: "label" | "number", val: string) => {
    setExtraPhones((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const handleRemovePhone = (idx: number) => {
    setExtraPhones((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pgName.trim() || !address.trim()) {
      setError("Please enter both PG / Hostel Name and Full Address.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const cleanExtras = extraPhones.filter((p) => p.number.trim().length > 0);
      const isMaps = /google\.[a-z.]+\/maps|goo\.gl\/maps|maps\.app\.goo\.gl/i.test(linkUrl);
      const saved = await createPg({
        pg_name: pgName.trim(),
        address: address.trim(),
        area: area.trim(),
        owner_name: ownerName.trim(),
        primary_phone: primaryPhone.trim() || undefined,
        additional_phones: cleanExtras,
        owner_email: ownerEmail.trim() || undefined,
        website_or_blog_url: !isMaps && linkUrl.trim() ? linkUrl.trim() : undefined,
        google_maps_url: isMaps && linkUrl.trim() ? linkUrl.trim() : undefined,
      });
      if (onSaved) onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save PG entry.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Add PG or Hostel Manually"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Add PG / Hostel Manually
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Save PG contacts for all residents or auto-scan a website / blogsite link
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

        <form onSubmit={handleSubmit} className="flex-1 space-y-3.5 overflow-y-auto p-6 text-xs">
          {/* Auto-Scan URL box */}
          <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-3.5 dark:border-blue-500/30 dark:bg-blue-950/25">
            <label className="mb-1.5 flex items-center gap-1.5 font-semibold text-blue-900 dark:text-blue-200">
              <Globe className="h-3.5 w-3.5" />
              <span>PG Website, Blogspot Link, or Google Maps Link (Optional)</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://aadhyaelitepg.blogspot.com or Google Maps link"
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={scanning || !linkUrl.trim()}
                onClick={() => void handleAutoScan()}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {scanning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                <span>Auto-Scan Contacts</span>
              </button>
            </div>
            {scanSummary && (
              <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{scanSummary}</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                PG / Hostel Name *
              </label>
              <input
                type="text"
                required
                value={pgName}
                onChange={(e) => setPgName(e.target.value)}
                placeholder="e.g., Aadhya Elite PG"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                Area / Neighborhood
              </label>
              <input
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g., Sholinganallur, Chennai"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Full Address *
            </label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, building number, area, city"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                Primary Phone Number
              </label>
              <input
                type="text"
                value={primaryPhone}
                onChange={(e) => setPrimaryPhone(e.target.value)}
                placeholder="+91 74060 63344"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                Owner Email (Optional)
              </label>
              <input
                type="email"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="warden@pg-hostel.in"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          {/* Multiple Extra Phone Numbers */}
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Additional Phone Numbers (Warden, Reception, Backup)
              </span>
              <button
                type="button"
                onClick={handleAddPhoneRow}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-emerald-600"
              >
                <Plus className="h-3 w-3" />
                <span>+ Add another number</span>
              </button>
            </div>

            {extraPhones.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={row.label}
                  onChange={(e) => handleUpdatePhone(idx, "label", e.target.value)}
                  placeholder="Role (e.g. Warden)"
                  className="col-span-5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={row.number}
                  onChange={(e) => handleUpdatePhone(idx, "number", e.target.value)}
                  placeholder="+91 98401 22110"
                  className="col-span-6 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => handleRemovePhone(idx)}
                  aria-label="Remove number"
                  className="col-span-1 flex items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Owner / Manager Name (Optional)
            </label>
            <input
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="e.g., Ramesh Babu"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 px-5 py-2 font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save PG &amp; Use Contact</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
