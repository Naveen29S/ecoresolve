"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  setStoredAuthToken,
  syncSupabaseProfile,
  type AuthSession,
  type LoginPayload,
} from "@/lib/api";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

interface SupabaseAuthResult {
  session: AuthSession | null;
  needsEmailVerification: boolean;
}

interface AuthContextValue {
  user: AuthSession | null;
  isLoadingAuth: boolean;
  supabaseEnabled: boolean;
  login: (payload: LoginPayload) => Promise<AuthSession>;
  signInWithSupabase: (email: string, password: string) => Promise<AuthSession>;
  signUpWithSupabase: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: string;
    phone?: string;
  }) => Promise<SupabaseAuthResult>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoadingAuth: true,
  supabaseEnabled: false,
  login: async () => {
    throw new Error("AuthProvider not initialized");
  },
  signInWithSupabase: async () => {
    throw new Error("AuthProvider not initialized");
  },
  signUpWithSupabase: async () => {
    throw new Error("AuthProvider not initialized");
  },
  logout: async () => {},
  refreshUser: async () => {},
});

function supabaseSessionToAuth(supaSession: {
  access_token: string;
  user: {
    id: string;
    email?: string;
    created_at?: string;
    user_metadata?: Record<string, unknown>;
  };
}): AuthSession {
  const email = supaSession.user.email || "";
  const meta = supaSession.user.user_metadata || {};
  const fullName =
    String(meta.full_name || meta.name || "").trim() ||
    email.split("@")[0].replace(".", " ");
  const role = String(meta.role || "Citizen / Student").trim() || "Citizen / Student";

  return {
    token: supaSession.access_token,
    email,
    name: fullName,
    role,
    smtp_host: null,
    smtp_port: 587,
    has_smtp_credentials: false,
    created_at: supaSession.user.created_at || new Date().toISOString(),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthSession | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const supabaseEnabled = isSupabaseConfigured();

  const refreshUser = useCallback(async () => {
    setIsLoadingAuth(true);
    try {
      const supabase = getSupabaseClient();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user?.email) {
          setStoredAuthToken(data.session.access_token);
          const mapped = supabaseSessionToAuth(data.session);
          setUser(mapped);
          await syncSupabaseProfile({
            id: data.session.user.id,
            email: mapped.email,
            full_name: mapped.name,
            role: mapped.role,
          });
          setIsLoadingAuth(false);
          return;
        }
      }
      const session = await fetchCurrentUser();
      setUser(session);
    } finally {
      setIsLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user?.email) {
        setStoredAuthToken(session.access_token);
        const mapped = supabaseSessionToAuth(session);
        setUser(mapped);
        void syncSupabaseProfile({
          id: session.user.id,
          email: mapped.email,
          full_name: mapped.name,
          role: mapped.role,
        });
      }
    });
    return () => subscription.unsubscribe();
  }, [refreshUser]);

  const login = async (payload: LoginPayload) => {
    const session = await loginUser(payload);
    setUser(session);
    return session;
  };

  const signInWithSupabase = async (email: string, password: string): Promise<AuthSession> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error("Supabase login keys are not set in environment.");
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      throw new Error(error?.message || "Invalid email or password.");
    }
    setStoredAuthToken(data.session.access_token);
    const mapped = supabaseSessionToAuth(data.session);
    setUser(mapped);
    await syncSupabaseProfile({
      id: data.session.user.id,
      email: mapped.email,
      full_name: mapped.name,
      role: mapped.role,
    });
    return mapped;
  };

  const signUpWithSupabase = async (payload: {
    email: string;
    password: string;
    fullName: string;
    role: string;
    phone?: string;
  }): Promise<SupabaseAuthResult> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error("Supabase signup keys are not set in environment.");
    }
    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        data: {
          full_name: payload.fullName,
          role: payload.role,
          phone: payload.phone || "",
        },
      },
    });
    if (error) {
      throw new Error(error.message || "Could not create Supabase account.");
    }
    if (data.session?.user?.email) {
      setStoredAuthToken(data.session.access_token);
      const mapped = supabaseSessionToAuth(data.session);
      setUser(mapped);
      await syncSupabaseProfile({
        id: data.session.user.id,
        email: mapped.email,
        full_name: payload.fullName,
        role: payload.role,
        phone: payload.phone,
      });
      return { session: mapped, needsEmailVerification: false };
    }
    if (data.user?.email) {
      await syncSupabaseProfile({
        id: data.user.id,
        email: data.user.email,
        full_name: payload.fullName,
        role: payload.role,
        phone: payload.phone,
      });
    }
    return { session: null, needsEmailVerification: true };
  };

  const logout = async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    await logoutUser();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoadingAuth,
        supabaseEnabled,
        login,
        signInWithSupabase,
        signUpWithSupabase,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
