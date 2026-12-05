"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, LogIn, ShieldAlert, Sparkles, UserCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import PhotoTriageForm from "@/components/PhotoTriageForm";
import ThemeToggle from "@/components/ThemeToggle";

export default function ReportIssuePage() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </Link>

            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500">
                <ShieldAlert className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-white">
                  Report an Issue
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Snap a photo or pick a place — we find the right contact for you
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="hidden items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 sm:inline-flex dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
              Public: Civic &amp; Campus
            </span>
            <span className="hidden items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 sm:inline-flex dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              Private: Hostels, Malls &amp; Dining
            </span>
            <ThemeToggle />
            {user ? (
              <Link
                href="/login?next=/report"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span className="max-w-[140px] truncate">{user.email}</span>
              </Link>
            ) : (
              <Link
                href="/login?next=/report"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200/90 bg-white px-5 py-4 shadow-sm shadow-slate-200/60 dark:border-slate-800/80 dark:bg-slate-900/60 dark:shadow-none">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Report a Problem in Seconds — No Long Forms
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Upload a photo or share your location. EcoResolve automatically identifies the
              problem, looks up the official phone number and email, combines duplicate
              reports, and notifies the right team.
            </p>
          </div>
        </div>

        <PhotoTriageForm />
      </main>
    </div>
  );
}
