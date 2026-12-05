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
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import ThemeToggle from "@/components/ThemeToggle";

const ROLES = [
  "Citizen / Student",
  "PG / Shop Owner",
  "Campus / City Officer",
] as const;

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const {
    user,
    supabaseEnabled,
    login,
    signInWithSupabase,
    signUpWithSupabase,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<string>(user?.role || "Citizen / Student");

  const [showSmtp, setShowSmtp] = useState(false);
  const [smtpPassword, setSmtpPassword] = useState("");
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const destinationForRole = (chosenRole: string) => {
    if (nextParam) return nextParam;
    if (chosenRole === "PG / Shop Owner" || chosenRole === "Venue Owner") {
      return "/venue-shield";
    }
    return "/";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      if (supabaseEnabled && password.trim()) {
        if (mode === "signup") {
          const res = await signUpWithSupabase({
            email: email.trim(),
            password,
            fullName: name.trim(),
            role,
            phone: phone.trim(),
          });
          if (res.needsEmailVerification) {
            setSuccessMsg(
              "Account created! Please check your email inbox to confirm your link, then sign in."
            );
            setMode("signin");
            return;
          }
          setSuccessMsg(`Welcome ${res.session?.name}! Account created and signed in.`);
          setTimeout(() => router.push(destinationForRole(role)), 450);
          return;
        }

        const session = await signInWithSupabase(email.trim(), password);
        setSuccessMsg(`Signed in via Supabase as ${session.email} (${session.role}).`);
        setTimeout(() => router.push(destinationForRole(session.role)), 450);
        return;
      }

      // Direct session login fallback (works offline or with optional personal inbox app password)
      const session = await login({
        email: email.trim(),
        name: name.trim(),
        role,
        smtp_password: smtpPassword.trim() || undefined,
        smtp_host: smtpHost.trim() || undefined,
        smtp_port: Number(smtpPort) || 587,
      });
      setSuccessMsg(`Signed in as ${session.email} (${session.role}).`);
      setTimeout(() => router.push(destinationForRole(session.role)), 450);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = async (
    presetRole: "Citizen / Student" | "PG / Shop Owner" | "Campus / City Officer"
  ) => {
    setLoading(true);
    setError(null);
    const profiles = {
      "Citizen / Student": {
        email: "maya.sharma@gmail.com",
        name: "Maya Sharma",
      },
      "PG / Shop Owner": {
        email: "owner@sunrisepg-demo.in",
        name: "Karthik Sundaram",
      },
      "Campus / City Officer": {
        email: "admin@greenvalley-campus.edu.in",
        name: "Dr. Aravind Nair",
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
      setTimeout(() => router.push(destinationForRole(session.role)), 350);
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
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              <Mail className="h-3.5 w-3.5" />
              {supabaseEnabled ? "Supabase Account Sign-In" : "EcoResolve Sign-In"}
            </span>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                }}
                className={`rounded-lg px-3 py-1 font-semibold transition ${
                  mode === "signin"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-semibold transition ${
                  mode === "signup"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <UserPlus className="h-3 w-3" />
                <span>Sign Up</span>
              </button>
            </div>
          </div>

          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {mode === "signup"
              ? "Create Your EcoResolve Account"
              : "Sign In to Report & Track Issues"}
          </h1>
          <p className="mt-1 mb-5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Track your personal reports under <strong>My Complaints</strong> and send photo-backed
            emails directly to PG owners, businesses, or city officers.
          </p>

          {user && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs dark:border-emerald-500/30 dark:bg-emerald-950/30">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="font-bold text-emerald-950 dark:text-emerald-200">
                    Signed in as {user.name} ({user.role})
                  </p>
                  <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                    {user.email}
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

          <form onSubmit={handleSubmit} className="space-y-4">
            {(mode === "signup" || !supabaseEnabled) && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  type="text"
                  required={mode === "signup"}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Maya Sharma"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Email Address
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

            {supabaseEnabled && (
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                  <span>Password</span>
                </label>
                <input
                  type="password"
                  required={mode === "signup"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "signup" ? "Minimum 6 characters" : "Your password"}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>
            )}

            {mode === "signup" && (
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span>Phone Number (Optional)</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98400 12345"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Choose Your Role
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      role === r
                        ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-200"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {!supabaseEnabled && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
                <button
                  type="button"
                  onClick={() => setShowSmtp((prev) => !prev)}
                  className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    Optional: Personal Email App Password
                  </span>
                  {showSmtp ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                {showSmtp && (
                  <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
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
                          Mail Server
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
            )}

            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </p>
            )}

            {successMsg && (
              <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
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
              ) : mode === "signup" ? (
                <UserPlus className="h-4 w-4" />
              ) : (
                <Mail className="h-4 w-4" />
              )}
              <span>
                {mode === "signup"
                  ? "Create Account & Continue"
                  : "Sign In & Track Complaints"}
              </span>
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <p className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Quick Demo Sign-In (No Password Needed)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={loading}
                  onClick={() => void handleQuickDemoLogin(r)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Sparkles className="h-3 w-3 text-blue-500" />
                  <span>{r}</span>
                </button>
              ))}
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
