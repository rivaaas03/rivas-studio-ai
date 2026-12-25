"use client";

import React, { useState } from "react";
import { AlertCircle, Loader2, Sparkles, X } from "lucide-react";

const QUICK_PROMPTS = [
  "Limpiar fondo",
  "Quitar objeto",
  "Quitar arruga",
] as const;

interface GenerativeFillBarProps {
  visible: boolean;
  generating: boolean;
  error: string | null;
  onGenerate: (prompt: string) => void;
  onDismissError: () => void;
  onClose?: () => void;
}

export const GenerativeFillBar = React.memo(function GenerativeFillBar({
  visible,
  generating,
  error,
  onGenerate,
  onDismissError,
  onClose,
}: GenerativeFillBarProps) {
  const [prompt, setPrompt] = useState("");

  if (!visible) return null;

  const submitPrompt = (raw: string) => {
    const clean = raw.trim();
    if (!clean || generating) return;
    onDismissError();
    onGenerate(clean);
  };

  return (
    <div
      id="generative-fill-bar"
      role="region"
      aria-label="Relleno Generativo IA"
      className="absolute bottom-[56px] left-1/2 z-30 flex w-[min(560px,calc(100%-16px))] -translate-x-1/2 flex-col gap-1.5 rounded-[14px] border border-white/[0.12] bg-[#1a1a1a]/95 p-2 shadow-[0_6px_24px_rgba(0,0,0,0.45)] backdrop-blur-md lg:bottom-[64px]"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Quick 1-click chips */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className="inline-flex shrink-0 items-center gap-1 pr-1 font-mono text-[10px] font-normal uppercase tracking-[0.04em] text-[#fc5f2b]">
            <Sparkles className="h-2.5 w-2.5" strokeWidth={1.5} />
            Relleno IA
          </span>
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={generating}
              onClick={() => {
                setPrompt(chip);
                submitPrompt(chip);
              }}
              className="shrink-0 whitespace-nowrap rounded-full border border-white/[0.06] bg-[#121212] px-2.5 py-0.5 text-[10.5px] font-normal tracking-[-0.005em] text-[#d4d4d8] transition-colors hover:border-[#fc5f2b]/60 hover:bg-[#fc5f2b]/12 hover:text-[#f4f4f5] disabled:opacity-40"
            >
              {chip}
            </button>
          ))}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Ocultar barra de Relleno IA"
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-[#71717a] transition-colors hover:bg-white/[0.08] hover:text-[#f4f4f5]"
          >
            <X className="h-3 w-3" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {/* Prompt input + Generate button */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitPrompt(prompt);
        }}
        className="flex items-center gap-1.5"
      >
        <input
          id="input-generative-prompt"
          type="text"
          value={prompt}
          disabled={generating}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (error) onDismissError();
          }}
          placeholder="Describe qué quitar o limpiar..."
          maxLength={500}
          className="h-8 min-w-0 flex-1 rounded-[8px] border border-white/[0.06] bg-[#121212] px-2.5 text-[12px] font-normal tracking-[-0.005em] text-[#f4f4f5] placeholder:text-[#71717a] focus:border-[#fc5f2b]/70 focus:outline-none disabled:opacity-50"
        />
        <button
          id="btn-generative-fill-submit"
          type="submit"
          disabled={generating || !prompt.trim()}
          className="studio-press flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] bg-[#fc5f2b] px-3 text-[12px] font-medium tracking-[-0.005em] text-white transition-colors hover:bg-[#ff7142] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {generating ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Generando…</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              <span>Generar</span>
            </>
          )}
        </button>
      </form>

      {/* Clear inline error message */}
      {error && (
        <div
          role="alert"
          id="generative-fill-error"
          className="flex items-start justify-between gap-2 rounded-[7px] border border-[#ef4444]/35 bg-[#ef4444]/10 px-2.5 py-1.5 text-[11px] leading-[1.35] text-[#fca5a5]"
        >
          <span className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-[#f87171]" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Cerrar aviso"
            className="shrink-0 text-[#f87171]/80 hover:text-[#fecaca]"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
});
