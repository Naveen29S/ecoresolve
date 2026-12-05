"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { FileDown, Loader2, ShieldCheck } from "lucide-react";
import Navbar from "@/components/Navbar";
import KpiStrip from "@/components/KpiStrip";
import CampusHotspotMap from "@/components/CampusHotspotMap";
import TicketQueue from "@/components/TicketQueue";
import AnalyticsCharts from "@/components/AnalyticsCharts";
import EmailComposerModal from "@/components/EmailComposerModal";
import EcoReportModal from "@/components/EcoReportModal";
import PgComplaintModal from "@/components/PgComplaintModal";
import HigherAuthorityModal from "@/components/HigherAuthorityModal";
import { useAuth } from "@/components/AuthProvider";
import {
  CallHelplineModal,
  ResolveIssueModal,
} from "@/components/IssueActionModals";
import {
  downloadNaacAuditPdf,
  fetchAnalytics,
  fetchNotifications,
  fetchTickets,
  markAllNotificationsRead,
  markNotificationRead,
  type AnalyticsResponse,
  type NotificationItem,
  type SectorFilter,
  type Ticket,
} from "@/lib/api";

export default function CommandCenterPage() {
  const { user } = useAuth();
  const [sector, setSector] = useState<SectorFilter>("all");
  const [onlyMine, setOnlyMine] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [isLiveBackend, setIsLiveBackend] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Interactive Feature Modals
  const [emailModalTicket, setEmailModalTicket] = useState<Ticket | null>(null);
  const [pgModalTicket, setPgModalTicket] = useState<Ticket | null>(null);
  const [callModalTicket, setCallModalTicket] = useState<Ticket | null>(null);
  const [higherAuthModalTicket, setHigherAuthModalTicket] = useState<Ticket | null>(null);
  const [resolveModalTicket, setResolveModalTicket] = useState<Ticket | null>(null);
  const [ecoReportOpen, setEcoReportOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (activeSector: SectorFilter, quiet = false, mineFlag = onlyMine) => {
      if (quiet) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      const [tRes, aRes, nRes] = await Promise.all([
        fetchTickets({
          sector: activeSector,
          mine: mineFlag,
          reporter_email: mineFlag && user?.email ? user.email : undefined,
        }),
        fetchAnalytics(activeSector),
        fetchNotifications(false),
      ]);

      setTickets(tRes.data.tickets);
      setAnalytics(aRes.data);
      setNotifications(nRes.data.notifications);
      setUnreadCount(nRes.data.unread_count);
      setIsLiveBackend(tRes.isLive && aRes.isLive);

      setSelectedTicketId((prev) => {
        if (prev && tRes.data.tickets.some((t) => t.ticket_id === prev)) {
          return prev;
        }
        return tRes.data.tickets[0]?.ticket_id ?? null;
      });

      setIsLoading(false);
      setIsRefreshing(false);
    },
    [onlyMine, user?.email]
  );

  useEffect(() => {
    void loadDashboard(sector, false, onlyMine);
  }, [sector, onlyMine, loadDashboard]);

  const handleMarkRead = async (id: string) => {
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, is_read: true } : item))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    await markNotificationRead(id);
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
    setUnreadCount(0);
    await markAllNotificationsRead();
  };

  const publicCount = analytics?.sector_breakdown.find((s) => s.sector === "public")?.total_tickets;
  const privateCount = analytics?.sector_breakdown.find((s) => s.sector === "private")?.total_tickets;

  const handleExportNaacPdf = async () => {
    setExportingPdf(true);
    setPdfNotice(null);
    try {
      await downloadNaacAuditPdf(sector);
      setPdfNotice("NAAC Green Audit PDF downloaded.");
      setTimeout(() => setPdfNotice(null), 4000);
    } catch {
      setPdfNotice("Could not reach server — open Impact Report to print PDF.");
      setTimeout(() => setPdfNotice(null), 4000);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar
        sector={sector}
        onSectorChange={setSector}
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
        isLiveBackend={isLiveBackend}
        isRefreshing={isRefreshing}
        onRefresh={() => void loadDashboard(sector, true)}
        publicCount={publicCount}
        privateCount={privateCount}
        onOpenEcoReport={() => setEcoReportOpen(true)}
      />

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
        {isLoading || !analytics ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-32 animate-pulse rounded-3xl border border-slate-200 bg-white/80 md:col-span-6 xl:col-span-3 dark:border-slate-800 dark:bg-slate-900/60"
              />
            ))}
            <div className="h-[460px] animate-pulse rounded-3xl border border-slate-200 bg-white/80 md:col-span-12 xl:col-span-5 dark:border-slate-800 dark:bg-slate-900/60" />
            <div className="h-[460px] animate-pulse rounded-3xl border border-slate-200 bg-white/80 md:col-span-12 xl:col-span-7 dark:border-slate-800 dark:bg-slate-900/60" />
          </div>
        ) : (
          <>
            {!isLiveBackend && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200">
                <span>
                  Showing Sample Data — backend API could not be reached. Start the backend server (or wait ~30s for Render free-tier wake-up) to save updates and send emails.
                </span>
                <button
                  type="button"
                  onClick={() => void loadDashboard(sector, true)}
                  className="rounded-xl bg-amber-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
                >
                  Reconnect Server
                </button>
              </div>
            )}
            {/* Quick SaaS Operations & Audit Bar */}
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200/90 bg-white px-5 py-3.5 shadow-sm shadow-slate-200/60 dark:border-slate-800/90 dark:bg-slate-900/80 dark:shadow-black/25">
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-white">
                  Campus &amp; Community Command Center
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track public repairs, private venue fixes, water/power savings, and verified NAAC audit evidence.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {pdfNotice && (
                  <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {pdfNotice}
                  </span>
                )}
                <Link
                  href="/venue-shield"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Claim Venue (Reputation Shield)</span>
                </Link>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleExportNaacPdf()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  {exportingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileDown className="h-3.5 w-3.5" />
                  )}
                  <span>Export NAAC Green Audit Report (PDF)</span>
                </button>
              </div>
            </section>

            <KpiStrip
              kpis={analytics.kpis}
              sectorBreakdown={analytics.sector_breakdown}
            />

            <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <div className="xl:col-span-5">
                <CampusHotspotMap
                  hotspots={analytics.hotspots}
                  selectedTicketId={selectedTicketId}
                  onSelectTicket={setSelectedTicketId}
                />
              </div>
              <div className="xl:col-span-7">
                <TicketQueue
                  tickets={tickets}
                  selectedTicketId={selectedTicketId}
                  onSelectTicket={setSelectedTicketId}
                  onOpenEmailModal={setEmailModalTicket}
                  onOpenPgModal={setPgModalTicket}
                  onOpenCallModal={setCallModalTicket}
                  onOpenEscalateModal={setHigherAuthModalTicket}
                  onOpenResolveModal={setResolveModalTicket}
                  onlyMine={onlyMine}
                  onToggleOnlyMine={() => {
                    if (!user?.email) {
                      setPdfNotice("Sign in first to filter My Complaints.");
                      setTimeout(() => setPdfNotice(null), 3500);
                      return;
                    }
                    setOnlyMine((prev) => !prev);
                  }}
                  signedInEmail={user?.email}
                />
              </div>
            </section>

            <AnalyticsCharts analytics={analytics} />
          </>
        )}
      </main>

      {/* Feature Modals */}
      <EmailComposerModal
        isOpen={Boolean(emailModalTicket)}
        onClose={() => setEmailModalTicket(null)}
        ticket={emailModalTicket}
        onSent={() => void loadDashboard(sector, true)}
      />

      <PgComplaintModal
        isOpen={Boolean(pgModalTicket)}
        onClose={() => setPgModalTicket(null)}
        ticket={pgModalTicket}
        onDispatched={() => void loadDashboard(sector, true)}
      />

      <CallHelplineModal
        isOpen={Boolean(callModalTicket)}
        onClose={() => setCallModalTicket(null)}
        ticket={callModalTicket}
        onLogged={() => void loadDashboard(sector, true)}
      />

      <HigherAuthorityModal
        isOpen={Boolean(higherAuthModalTicket)}
        onClose={() => setHigherAuthModalTicket(null)}
        ticket={higherAuthModalTicket}
        onReported={() => void loadDashboard(sector, true)}
      />

      <ResolveIssueModal
        isOpen={Boolean(resolveModalTicket)}
        onClose={() => setResolveModalTicket(null)}
        ticket={resolveModalTicket}
        onUpdated={() => void loadDashboard(sector, true)}
      />

      {analytics && (
        <EcoReportModal
          isOpen={ecoReportOpen}
          onClose={() => setEcoReportOpen(false)}
          analytics={analytics}
          tickets={tickets}
        />
      )}
    </div>
  );
}
