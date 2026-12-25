"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabaseClient";
import { AuthModal } from "./AuthModal";

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  user: User | null;
  session: Session | null;
  accessToken: string | null;
  credits: number | null;
  openAuthModal: (reason?: string) => void;
  closeAuthModal: () => void;
  refreshCredits: () => Promise<number | null>;
  setCredits: (next: number | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [loading, setLoading] = useState(configured);
  const [session, setSession] = useState<Session | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);

  const user = session?.user ?? null;
  const accessToken = session?.access_token ?? null;

  const fetchCreditsForUser = useCallback(async (userId: string): Promise<number | null> => {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("credits_balance")
        .eq("id", userId)
        .maybeSingle();
      if (error || !data) return 0;
      const balance =
        typeof data.credits_balance === "number" && Number.isFinite(data.credits_balance)
          ? data.credits_balance
          : 0;
      setCredits(balance);
      return balance;
    } catch {
      return null;
    }
  }, []);

  const userId = user?.id ?? null;

  const refreshCredits = useCallback(async (): Promise<number | null> => {
    if (!userId) return null;
    return fetchCreditsForUser(userId);
  }, [fetchCreditsForUser, userId]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    let mounted = true;
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const activeSession = data.session ?? null;
        setSession(activeSession);
        if (activeSession?.user?.id) {
          void fetchCreditsForUser(activeSession.user.id);
        } else {
          setCredits(null);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession ?? null);
      if (nextSession?.user?.id) {
        void fetchCreditsForUser(nextSession.user.id);
      } else {
        setCredits(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [fetchCreditsForUser]);

  const openAuthModal = useCallback((reason?: string) => {
    setAuthModalReason(reason ?? null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalReason(null);
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setCredits(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured,
      loading,
      user,
      session,
      accessToken,
      credits,
      openAuthModal,
      closeAuthModal,
      refreshCredits,
      setCredits,
      signOut,
    }),
    [
      accessToken,
      closeAuthModal,
      configured,
      credits,
      loading,
      openAuthModal,
      refreshCredits,
      session,
      signOut,
      user,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <AuthModal
        open={authModalOpen}
        configured={configured}
        reason={authModalReason}
        onClose={closeAuthModal}
        onSuccess={() => {
          void refreshCredits();
        }}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe utilizarse dentro de <AuthProvider>.");
  }
  return ctx;
}
