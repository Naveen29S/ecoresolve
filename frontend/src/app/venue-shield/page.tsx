"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import EmailComposerModal from "@/components/EmailComposerModal";
import { ResolveIssueModal } from "@/components/IssueActionModals";
import ThemeToggle from "@/components/ThemeToggle";
import {
  claimVenue,
  fetchVenueShield,
  resolvePlace,
  type Ticket,
  type VenueShieldResponse,
} from "@/lib/api";
import {
  formatReadableDateTime,
  formatStatusLabel,
  formatVenueTypeLabel,
} from "@/lib/format";

export default function VenueShieldPage() {
  const { user } = useAuth();
  const [data, setData] = useState<VenueShieldResponse | null>(null);
  const [isLive, setIsLive] = useState(true);
  const [loading, setLoading] = useState(true);

  // Claim form state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [placeId, setPlaceId] = useState("");
  const [venueName, setVenueName] = useState("");
  const [venueType, setVenueType] = useState("private_hostel_pg");
  const [formattedAddress, setFormattedAddress] = useState("");
  const [ownerName, setOwnerName] = useState(user?.name || "");
  const [ownerEmail, setOwnerEmail] = useState(user?.email || "");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [windowHours, setWindowHours] = useState(12);
  const [claiming, setClaiming] = useState(false);
  const [claimMessage, setClaimMessage] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  // Modals for fixing complaints directly from Reputation Shield
  const [resolveTicket, setResolveTicket] = useState<Ticket | null>(null);
  const [emailTicket, setEmailTicket] = useState<Ticket | null>(null);

  useEffect(() => {
    if (user) {
      setOwnerName((prev) => prev || user.name);
      setOwnerEmail((prev) => prev || user.email);
    }
  }, [user]);

  const loadShield = useCallback(async () => {
    setLoading(true);
    const res = await fetchVenueShield();
    setData(res.data);
    setIsLive(res.isLive);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadShield();
  }, [loadShield]);

  const handleLookupVenue = async () => {
    if (!searchQuery.trim()) return;
    setSearchingPlace(true);
    setClaimError(null);
    try {
      const { data: place } = await resolvePlace({ query: searchQuery.trim() });
      setPlaceId(place.place_id);
      setVenueName(place.venue_name);
      setVenueType(place.venue_type || "private_commercial");
      setFormattedAddress(place.formatted_address);
      if (place.venue_contact.official_email) {
        setOwnerEmail(place.venue_contact.official_email);
      }
      if (place.venue_contact.official_phone) {
        setOwnerPhone(place.venue_contact.official_phone);
      }
    } catch {
      setClaimError("Could not look up that business name. You can type the details manually below.");
    } finally {
      setSearchingPlace(false);
    }
  };

  const handlePrefillFromTicket = (t: Ticket) => {
    setPlaceId(t.location.place_id);
    setVenueName(t.location.venue_name);
    setVenueType(t.venue_type || "private_commercial");
    setFormattedAddress(t.location.formatted_address);
    if (t.venue_contact.official_email) {
      setOwnerEmail(t.venue_contact.official_email);
    }
    if (t.venue_contact.official_phone) {
      setOwnerPhone(t.venue_contact.official_phone);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaiming(true);
    setClaimError(null);
    setClaimMessage(null);
    try {
      const saved = await claimVenue({
        place_id: placeId.trim(),
        venue_name: venueName.trim(),
        venue_type: venueType,
        formatted_address: formattedAddress.trim(),
        owner_name: ownerName.trim(),
        owner_email: ownerEmail.trim(),
        owner_phone: ownerPhone.trim(),
        private_window_hours: windowHours,
      });
      setClaimMessage(
        `Reputation Shield active for ${saved.venue_name}. Issues route privately to you for ${saved.private_window_hours} hours before higher authority reporting.`
      );
      setPlaceId("");
      setVenueName("");
      setFormattedAddress("");
      setSearchQuery("");
      await loadShield();
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : "Could not claim venue.");
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </Link>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-500 shadow-sm">
                <ShieldCheck className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-white">
                  Claim Venue (Reputation Shield)
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Private businesses fix customer issues quietly before higher authority reporting
                </p>
              </div>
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
              {isLive ? "Live Shield" : "Preview Mode"}
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] space-y-6 px-4 py-6 sm:px-6">
        {!isLive && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200">
            <span>
              Backend server is not connected right now (Preview Mode). Start the backend or wait ~30s for cloud wake-up before activating Reputation Shield.
            </span>
            <button
              type="button"
              onClick={() => void loadShield()}
              className="rounded-xl bg-amber-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
            >
              Retry Connection
            </button>
          </div>
        )}
        {/* Top Metrics Banner */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-white p-6 shadow-sm md:col-span-6 dark:border-emerald-500/30 dark:from-emerald-950/40 dark:to-slate-900">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              <span>Reputation Shield Protection</span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
              Fix complaints directly within 4–24 hours before reporting to Food Safety or Consumer Helpline
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Private hostels, PGs, malls, restaurants, supermarkets, and party halls claim their venue to
              receive customer photo reports privately first, upload repair proof photos, and earn an
              <strong> EcoResolve Verified Hygiene &amp; Fast-Fix Badge</strong>.
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm md:col-span-3 dark:border-slate-800 dark:bg-slate-900/80">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Protected Private Venues
            </span>
            <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white">
              {data?.total_protected_venues ?? 0}
            </p>
            <span className="text-[11px] text-emerald-700 dark:text-emerald-300">
              Verified active businesses &amp; PGs
            </span>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm md:col-span-3 dark:border-slate-800 dark:bg-slate-900/80">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Fixed Before Deadline
            </span>
            <p className="font-mono text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              {data?.total_prevented_escalations ?? 0}
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Issues solved privately on time
            </span>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Claim Your Venue Form */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm xl:col-span-5 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="mb-4 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Claim Your Venue
              </h2>
            </div>

            {/* Quick Google Maps Lookup */}
            <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <label className="mb-1.5 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Find your business on Maps (optional auto-fill)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="e.g., Sunrise Men's PG or Grand Aroma Kitchen"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={searchingPlace || !searchQuery.trim()}
                  onClick={() => void handleLookupVenue()}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-600"
                >
                  {searchingPlace ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  <span>Lookup</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleClaimSubmit} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Venue / Business Name
                </label>
                <input
                  type="text"
                  required
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  placeholder="e.g., Sunrise Men's PG & Hostel"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Venue Type
                  </label>
                  <select
                    value={venueType}
                    onChange={(e) => setVenueType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="private_hostel_pg">Private Hostel / PG</option>
                    <option value="restaurant">Restaurant / Food Shop</option>
                    <option value="shopping_mall">Shopping Mall</option>
                    <option value="supermarket">Supermarket</option>
                    <option value="party_hall">Party / Marriage Hall</option>
                    <option value="private_campus">Private Campus</option>
                    <option value="retail_dress_shop">Retail / Dress Shop</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Private Fix Window
                  </label>
                  <select
                    value={windowHours}
                    onChange={(e) => setWindowHours(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  >
                    <option value={4}>4 hours (Urgent Protection)</option>
                    <option value={12}>12 hours (Recommended)</option>
                    <option value={24}>24 hours (Standard Window)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Address
                </label>
                <input
                  type="text"
                  value={formattedAddress}
                  onChange={(e) => setFormattedAddress(e.target.value)}
                  placeholder="Street, neighborhood, city"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Owner / Manager Name
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g., Karthik Sundaram"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Alert Phone
                  </label>
                  <input
                    type="text"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="+91 98400 12345"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Official Alert Email (receives complaints privately first)
                </label>
                <input
                  type="email"
                  required
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="support@yourvenue.in"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {claimError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  {claimError}
                </p>
              )}

              {claimMessage && (
                <p className="flex items-start gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{claimMessage}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={claiming}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:brightness-110 disabled:opacity-50"
              >
                {claiming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                <span>Activate Reputation Shield</span>
              </button>
            </form>
          </div>

          {/* Right: Claimed Venue Dashboards + Unclaimed Private Venues */}
          <div className="space-y-5 xl:col-span-7">
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BadgeCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Protected Venues &amp; Private Complaints
                  </h2>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {data?.claimed_venues.length ?? 0} Claimed
                </span>
              </div>

              {loading ? (
                <div className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/60" />
              ) : !data || data.claimed_venues.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  No private venues claimed yet. Claim your venue on the left or pick an active private
                  venue below to resolve issues before higher authority reporting.
                </div>
              ) : (
                <div className="space-y-4">
                  {data.claimed_venues.map((venue) => (
                    <div
                      key={venue.place_id}
                      className="rounded-2xl border border-emerald-200/90 bg-emerald-50/40 p-4 dark:border-emerald-500/25 dark:bg-emerald-950/15"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {venue.venue_name}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              <BadgeCheck className="h-3 w-3" />
                              EcoResolve Verified Shield
                            </span>
                          </div>
                          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                            <MapPin className="h-3 w-3" />
                            <span>
                              {formatVenueTypeLabel(venue.venue_type)} · Owner: {venue.owner_name} (
                              {venue.owner_email})
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-semibold">
                          <span className="rounded-lg bg-white px-2 py-1 text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200">
                            <Clock className="mr-1 inline h-3 w-3 text-emerald-600" />
                            {venue.private_window_hours}h Fix Window
                          </span>
                          <span className="rounded-lg bg-amber-100 px-2 py-1 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            {venue.open_private_tickets} Open
                          </span>
                        </div>
                      </div>

                      {venue.shield_tickets.length === 0 ? (
                        <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                          All clear — zero pending complaints for this venue right now.
                        </p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {venue.shield_tickets.map((t) => (
                            <div
                              key={t.ticket_id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-[11px] font-bold text-slate-500">
                                    #{t.ticket_id}
                                  </span>
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {t.title}
                                  </span>
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    {formatStatusLabel(t.status)}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                  {t.category} · Target {formatReadableDateTime(t.sla.deadline_iso)} ·
                                  Higher Authority Backup: {t.dispatch.escalation_portal}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {t.status !== "Resolved" && t.status !== "Verified" && (
                                  <button
                                    type="button"
                                    onClick={() => setResolveTicket(t)}
                                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                  >
                                    <Wrench className="h-3 w-3" />
                                    <span>Mark Fixed + Proof</span>
                                  </button>
                                )}
                                <Link
                                  href={`/tickets/${t.ticket_id}`}
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                                >
                                  <span>Details</span>
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Unclaimed Private Venue Issues Ready to Claim */}
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-amber-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Unclaimed Private Venues With Active Reports
                  </h2>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Click &ldquo;Claim Venue&rdquo; to take ownership before higher authority reporting
                </span>
              </div>

              <div className="space-y-2.5">
                {(data?.unclaimed_private_tickets ?? []).map((t) => (
                  <div
                    key={t.ticket_id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {t.location.venue_name}
                        </span>
                        <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {formatVenueTypeLabel(t.venue_type)}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                          #{t.ticket_id} · {formatStatusLabel(t.status)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        {t.title} — Higher authority backup: {t.dispatch.escalation_portal}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlePrefillFromTicket(t)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Quick Claim Venue</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmailTicket(t)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Mail className="h-3 w-3" />
                        <span>Email</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <ResolveIssueModal
        isOpen={Boolean(resolveTicket)}
        onClose={() => setResolveTicket(null)}
        ticket={resolveTicket}
        onUpdated={() => void loadShield()}
      />

      <EmailComposerModal
        isOpen={Boolean(emailTicket)}
        onClose={() => setEmailTicket(null)}
        ticket={emailTicket}
        onSent={() => void loadShield()}
      />
    </div>
  );
}
