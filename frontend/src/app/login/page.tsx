"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
  Mail,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import ThemeToggle from "@/components/ThemeToggle";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const { user, login, logout } = useAuth();

  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [role, setRole] = useState(user?.role || "Citizen");
  const [showSmtp, setShowSmtp] = useState(false);
  const [smtpPassword, setSmtpPassword] = useState("");
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const session = await login({
        email: email.trim(),
        name: name.trim(),
        role,
        smtp_password: smtpPassword.trim() || undefined,
        smtp_host: smtpHost.trim() || undefined,
        smtp_port: Number(smtpPort) || 587,
      });
      const targetNext =
        searchParams.get("next") ||
        (session.role === "Venue Owner" ? "/venue-shield" : "/");
      setSuccessMsg(`Signed in as ${session.email} (${session.role}).`);
      setTimeout(() => {
        router.push(targetNext);
      }, 450);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = async (
    presetRole: "Citizen" | "Campus Admin" | "Venue Owner" = "Citizen"
  ) => {
    setLoading(true);
    setError(null);
    const profiles = {
      Citizen: {
        email: "maya.sharma@gmail.com",
        name: "Maya Sharma",
        next: nextPath,
      },
      "Campus Admin": {
        email: "admin@greenvalley-campus.edu.in",
        name: "Dr. Aravind Nair",
        next: nextPath,
      },
      "Venue Owner": {
        email: "owner@sunrisepg-demo.in",
        name: "Karthik Sundaram",
        next: searchParams.get("next") || "/venue-shield",
      },
    };
    const chosen = profiles[presetRole];
    try {
      const session = await login({
        email: chosen.email,
        name: chosen.name,
        role: presetRole,
      });
      setSuccessMsg(`Signed in as ${session.email} (${session.role}).`);
      setTimeout(() => {
        router.push(chosen.next);
      }, 350);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>

          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500">
              <ShieldAlert className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              EcoResolve Account
            </span>
          </div>

          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-[560px] px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-200/60 sm:p-8 dark:border-slate-800 dark:bg-slate-900/85 dark:shadow-black/30">
          <div className="mb-6">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              <Mail className="h-3.5 w-3.5" />
              Sender Email Sign-In
            </span>
            <h1 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">
              Sign In to Send Complaint Emails
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Your signed-in email appears as the sender when EcoResolve writes and sends
              photo-backed complaint notices to campus teams, businesses, or city departments.
            </p>
          </div>

          {user && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs dark:border-emerald-500/30 dark:bg-emerald-950/30">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="font-bold text-emerald-950 dark:text-emerald-200">
                    Signed in as {user.name}
                  </p>
                  <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                    {user.email}{" "}
                    {user.has_smtp_credentials ? "· Direct Inbox Sending Enabled" : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="rounded-xl border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-300"
              >
                Sign Out
              </button>
            </div>
          )}

          <form onSubmit={handleSignIn} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Your Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Maya Sharma"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Email Address (used to send complaint mails)
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com or you@college.edu"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Your Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              >
                <option value="Citizen">Citizen (Report &amp; Send Complaint Emails)</option>
                <option value="Campus Admin">Campus Admin (Manage Campus &amp; NAAC Audit PDF)</option>
                <option value="Venue Owner">Venue Owner (Reputation Shield Dashboard)</option>
              </select>
            </div>

            {/* Optional Direct Inbox Mail Credentials */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
              <button
                type="button"
                onClick={() => setShowSmtp((prev) => !prev)}
                className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <span className="flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  Connect Email App Password for Direct Sending (Optional)
                </span>
                {showSmtp ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {showSmtp && (
                <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    Enter a Gmail or Outlook App Password if you want EcoResolve to send real
                    emails with photo attachments straight from your email address. Leave blank
                    to send via the built-in relay or open your email app in one click.
                  </p>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Email App Password
                    </label>
                    <input
                      type="password"
                      value={smtpPassword}
                      onChange={(e) => setSmtpPassword(e.target.value)}
                      placeholder="16-character app password"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Mail Server (Auto-filled for Gmail/Outlook)
                      </label>
                      <input
                        type="text"
                        value={smtpHost}
                        onChange={(e) => setSmtpHost(e.target.value)}
                        placeholder="smtp.gmail.com"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Port
                      </label>
                      <input
                        type="number"
                        value={smtpPort}
                        onChange={(e) => setSmtpPort(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </p>
            )}

            {successMsg && (
              <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>{successMsg}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Mail className="h-4 w-4" />
              )}
              <span>Sign In &amp; Use This Email</span>
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <p className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              1-Click Role Sign-In
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleQuickDemoLogin("Citizen")}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Sparkles className="h-3.5 w-3.5 text-blue-500" />
                <span>Citizen</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleQuickDemoLogin("Campus Admin")}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                <span>Campus Admin</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleQuickDemoLogin("Venue Owner")}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                <span>Venue Owner</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
          Loading sign-in...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
