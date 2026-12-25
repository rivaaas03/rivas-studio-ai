"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Sparkles, X } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabaseClient";

interface AuthModalProps {
  open: boolean;
  configured: boolean;
  reason?: string | null;
  onClose: () => void;
  onSuccess?: () => void;
}

function mapSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Correo o contraseña incorrectos.";
  }
  if (lower.includes("email not confirmed")) {
    return "Confirma tu correo electrónico antes de iniciar sesión.";
  }
  if (lower.includes("user already registered")) {
    return "Ya existe una cuenta registrada con ese correo.";
  }
  if (lower.includes("password should be at least")) {
    return "La contraseña debe tener al menos 6 caracteres.";
  }
  if (lower.includes("rate limit")) {
    return "Demasiados intentos. Espera unos segundos e inténtalo de nuevo.";
  }
  return message || "No se pudo completar la autenticación.";
}

export function AuthModal({
  open,
  configured,
  reason,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(
        "Falta configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en el entorno."
      );
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Completa tu correo y contraseña.");
      return;
    }
    if (mode === "signup" && password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }

    setLoading(true);
    try {
      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInError) {
          setError(mapSupabaseAuthError(signInError.message));
          return;
        }
        setPassword("");
        onSuccess?.();
        onClose();
      } else {
        const redirectTo =
          typeof window !== "undefined" ? `${window.location.origin}/studio` : undefined;
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (signUpError) {
          setError(mapSupabaseAuthError(signUpError.message));
          return;
        }
        if (data.session) {
          setPassword("");
          onSuccess?.();
          onClose();
        } else {
          setNotice(
            "Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión."
          );
          setMode("signin");
        }
      }
    } catch {
      setError("Error de conexión con Supabase. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(
        "Falta configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en el entorno."
      );
      return;
    }

    setOauthLoading(true);
    try {
      const redirectTo =
        typeof window !== "undefined" ? `${window.location.origin}/studio` : undefined;
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (oauthErr) {
        setError(mapSupabaseAuthError(oauthErr.message));
        setOauthLoading(false);
      }
    } catch {
      setError("No se pudo iniciar sesión con Google.");
      setOauthLoading(false);
    }
  };

  return (
    <div
      id="auth-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[390px] rounded-[15px] border border-white/[0.08] bg-[#141414] p-5 text-[#f4f4f5] shadow-[0_16px_48px_rgba(0,0,0,0.6)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[#fc5f2b]">
              <Sparkles className="h-3 w-3" strokeWidth={1.5} />
              Rivas Studio AI · Créditos
            </div>
            <h2
              id="auth-modal-title"
              className="text-[19px] font-medium tracking-[-0.02em] text-[#f5f5f5]"
            >
              {mode === "signin" ? "Iniciar sesión" : "Crear cuenta"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de acceso"
            className="flex h-7 w-7 items-center justify-center rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] text-[#a3a3a3] transition-colors hover:border-white/[0.18] hover:text-white"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>

        {/* Reason banner when triggered by an AI action */}
        {reason && (
          <div className="mt-3 rounded-[8px] border border-[#fc5f2b]/30 bg-[#fc5f2b]/10 px-3 py-2 text-[11.5px] leading-[1.4] text-[#fdba74]">
            {reason}
          </div>
        )}

        {!configured && (
          <div className="mt-3 flex items-start gap-2 rounded-[8px] border border-[#f59e0b]/35 bg-[#f59e0b]/10 px-3 py-2 text-[11px] leading-[1.4] text-[#fcd34d]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            <span>
              Supabase aún no está configurado en este entorno. Añade{" "}
              <code className="font-mono text-[10.5px]">NEXT_PUBLIC_SUPABASE_URL</code> y{" "}
              <code className="font-mono text-[10.5px]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
              en Vercel para activar login y créditos.
            </span>
          </div>
        )}

        {/* Mode switch */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-[8px] border border-white/[0.06] bg-[#0e0e10] p-1">
          <button
            type="button"
            id="auth-tab-signin"
            onClick={() => {
              setMode("signin");
              setError(null);
              setNotice(null);
            }}
            className={`h-7 rounded-[6px] text-[12px] font-medium tracking-[-0.01em] transition-colors ${
              mode === "signin"
                ? "bg-[#1f1f22] text-[#f5f5f5]"
                : "text-[#737373] hover:text-[#d4d4d4]"
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            id="auth-tab-signup"
            onClick={() => {
              setMode("signup");
              setError(null);
              setNotice(null);
            }}
            className={`h-7 rounded-[6px] text-[12px] font-medium tracking-[-0.01em] transition-colors ${
              mode === "signup"
                ? "bg-[#1f1f22] text-[#f5f5f5]"
                : "text-[#737373] hover:text-[#d4d4d4]"
            }`}
          >
            Registrarme
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="auth-email"
              className="mb-1 block text-[11px] font-normal text-[#a3a3a3]"
            >
              Correo electrónico
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@estudio.com"
              className="h-9 w-full rounded-[8px] border border-white/[0.08] bg-[#1a1a1a] px-3 text-[12.5px] text-[#f5f5f5] placeholder:text-[#52525b] focus:border-[#fc5f2b]/70 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1 block text-[11px] font-normal text-[#a3a3a3]"
            >
              Contraseña
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="h-9 w-full rounded-[8px] border border-white/[0.08] bg-[#1a1a1a] px-3 text-[12.5px] text-[#f5f5f5] placeholder:text-[#52525b] focus:border-[#fc5f2b]/70 focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[8px] border border-[#ef4444]/35 bg-[#ef4444]/10 px-2.5 py-2 text-[11.5px] leading-[1.35] text-[#fca5a5]"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f87171]" strokeWidth={1.5} />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-[8px] border border-[#3fa174]/35 bg-[#3fa174]/10 px-2.5 py-2 text-[11.5px] leading-[1.35] text-[#86efac]">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span>{notice}</span>
            </div>
          )}

          <button
            id="auth-submit-button"
            type="submit"
            disabled={loading || oauthLoading || !configured}
            className="studio-press flex h-9 w-full items-center justify-center gap-2 rounded-[8px] bg-[#fc5f2b] text-[12.5px] font-medium tracking-[-0.01em] text-white transition-colors hover:bg-[#ff7142] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{mode === "signin" ? "Iniciar sesión" : "Crear cuenta"}</span>
          </button>
        </form>

        {/* Optional Google OAuth */}
        <div className="my-3.5 flex items-center gap-2.5">
          <div className="h-[1px] flex-1 bg-white/[0.06]" />
          <span className="font-mono text-[10px] uppercase text-[#52525b]">o</span>
          <div className="h-[1px] flex-1 bg-white/[0.06]" />
        </div>

        <button
          type="button"
          id="auth-google-button"
          disabled={loading || oauthLoading || !configured}
          onClick={handleGoogleSignIn}
          className="studio-press flex h-9 w-full items-center justify-center gap-2 rounded-[8px] border border-white/[0.08] bg-[#1a1a1a] text-[12px] font-normal text-[#e5e5e5] transition-colors hover:border-white/[0.2] hover:bg-[#222225] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {oauthLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.4c-.2 1.2-1.5 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.6 0 9.4-4 9.4-9.5 0-.6-.1-1.1-.1-1.6H12z"
              />
            </svg>
          )}
          <span>Continuar con Google</span>
        </button>

        {/* Free local editor note */}
        <p className="mt-4 text-center text-[11px] leading-[1.45] text-[#737373]">
          El editor local (revelado, capas, máscaras y galería) es siempre gratuito y
          no requiere cuenta. Los créditos solo se usan en funciones de IA en la nube.
        </p>
      </div>
    </div>
  );
}
