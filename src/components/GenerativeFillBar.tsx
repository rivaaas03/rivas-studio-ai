"use client";

import React, { useState } from "react";
import { AlertCircle, Brush, Eraser, Loader2, Sparkles, Trash2, X } from "lucide-react";

const QUICK_PROMPTS = [
  "Limpiar fondo",
  "Quitar objeto",
  "Quitar arruga",
] as const;

interface GenerativeFillBarProps {
  visible: boolean;
  generating: boolean;
  error: string | null;
  hasMask?: boolean;
  brushMode?: "paint" | "erase";
  brushSize?: number;
  onBrushModeChange?: (mode: "paint" | "erase") => void;
  onBrushSizeChange?: (size: number) => void;
  onClearMask?: () => void;
  onGenerate: (prompt: string) => void;
  onDismissError: () => void;
  onClose?: () => void;
}

export const GenerativeFillBar = React.memo(function GenerativeFillBar({
  visible,
  generating,
  error,
  hasMask = false,
  brushMode = "paint",
  brushSize = 0.08,
  onBrushModeChange,
  onBrushSizeChange,
  onClearMask,
  onGenerate,
  onDismissError,
  onClose,
}: GenerativeFillBarProps) {
  const [prompt, setPrompt] = useState("");
  const [localMaskHint, setLocalMaskHint] = useState<string | null>(null);

  if (!visible) return null;

  const activeError = error || (!hasMask ? localMaskHint : null);

  const submitPrompt = (raw: string) => {
    const clean = raw.trim();
    if (!clean || generating) return;
    if (!hasMask) {
      setLocalMaskHint("Pinta primero una zona con el Pincel.");
      return;
    }
    setLocalMaskHint(null);
    onDismissError();
    onGenerate(clean);
  };

  return (
    <div
      id="generative-fill-bar"
      role="region"
      aria-label="Relleno Generativo IA"
      className="absolute bottom-[56px] left-1/2 z-30 flex w-[min(580px,calc(100%-16px))] -translate-x-1/2 flex-col gap-1.5 rounded-[14px] border border-white/[0.12] bg-[#1a1a1a]/95 p-2 shadow-[0_6px_24px_rgba(0,0,0,0.45)] backdrop-blur-md lg:bottom-[64px]"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Quick 1-click chips + header */}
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
                if (!hasMask) {
                  setLocalMaskHint("Pinta primero una zona con el Pincel.");
                  return;
                }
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

      {/* Inline Brush Controls shared with Masks panel */}
      {(onBrushModeChange || onBrushSizeChange || onClearMask) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-1.5">
          <div className="flex items-center gap-1">
            {onBrushModeChange && (
              <>
                <button
                  type="button"
                  id="btn-genfill-brush-paint"
                  onClick={() => onBrushModeChange("paint")}
                  title="Añadir a la máscara (mantén Alt para alternar)"
                  className={`inline-flex h-6 items-center gap-1 rounded-[6px] border px-2 text-[10.5px] transition-colors ${
                    brushMode === "paint"
                      ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/14 text-[#f4f4f5]"
                      : "border-white/[0.06] bg-[#121212] text-[#8a8a8e] hover:text-[#f4f4f5]"
                  }`}
                >
                  <Brush className="h-2.5 w-2.5" strokeWidth={1.5} />
                  <span>Añadir +</span>
                </button>
                <button
                  type="button"
                  id="btn-genfill-brush-erase"
                  onClick={() => onBrushModeChange("erase")}
                  title="Borrar máscara (mantén Alt para alternar)"
                  className={`inline-flex h-6 items-center gap-1 rounded-[6px] border px-2 text-[10.5px] transition-colors ${
                    brushMode === "erase"
                      ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/14 text-[#fc5f2b]"
                      : "border-white/[0.06] bg-[#121212] text-[#8a8a8e] hover:text-[#f4f4f5]"
                  }`}
                >
                  <Eraser className="h-2.5 w-2.5" strokeWidth={1.5} />
                  <span>Borrar −</span>
                </button>
              </>
            )}
            {onClearMask && (
              <button
                type="button"
                id="btn-genfill-clear-mask"
                disabled={!hasMask || generating}
                onClick={() => {
                  setLocalMaskHint(null);
                  onClearMask();
                }}
                title="Limpiar máscara sin salir del pincel"
                className="inline-flex h-6 items-center gap-1 rounded-[6px] border border-white/[0.06] bg-[#121212] px-2 text-[10.5px] text-[#a1a1aa] transition-colors hover:border-white/[0.2] hover:text-[#f4f4f5] disabled:opacity-35"
              >
                <Trash2 className="h-2.5 w-2.5" strokeWidth={1.5} />
                <span>Limpiar</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onBrushSizeChange && (
              <label
                htmlFor="genfill-brush-size"
                title="Tamaño del pincel (atajos [ y ])"
                className="flex items-center gap-1.5 text-[10.5px] text-[#8a8a8e]"
              >
                <span>Tamaño</span>
                <input
                  id="genfill-brush-size"
                  type="range"
                  min={2}
                  max={24}
                  step={1}
                  value={Math.round(brushSize * 100)}
                  onChange={(e) => onBrushSizeChange(Number(e.target.value) / 100)}
                  className="h-1 w-20 cursor-pointer accent-[#fc5f2b]"
                />
                <span className="w-7 text-right font-mono text-[10px] tabular-nums text-[#d4d4d8]">
                  {Math.round(brushSize * 100)}%
                </span>
              </label>
            )}
            <span
              id="genfill-mask-status"
              className={`inline-flex items-center gap-1 font-mono text-[10px] ${
                hasMask ? "text-[#fc5f2b]" : "text-[#71717a]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  hasMask ? "bg-[#fc5f2b]" : "bg-[#52525b]"
                }`}
              />
              {hasMask ? "Máscara lista" : "Sin máscara"}
            </span>
          </div>
        </div>
      )}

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
            if (localMaskHint) setLocalMaskHint(null);
          }}
          placeholder="Describe qué quitar o limpiar..."
          maxLength={500}
          className="h-8 min-w-0 flex-1 rounded-[8px] border border-white/[0.06] bg-[#121212] px-2.5 text-[12px] font-normal tracking-[-0.005em] text-[#f4f4f5] placeholder:text-[#71717a] focus:border-[#fc5f2b]/70 focus:outline-none disabled:opacity-50"
        />
        <button
          id="btn-generative-fill-submit"
          type="submit"
          disabled={generating || !prompt.trim() || !hasMask}
          title={!hasMask ? "Pinta primero una zona con el Pincel" : "Generar relleno IA"}
          className="studio-press flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] bg-[#fc5f2b] px-3 text-[12px] font-medium tracking-[-0.005em] text-white transition-colors hover:bg-[#ff7142] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {generating ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Generando…</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Generar</span>
            </>
          )}
        </button>
      </form>

      {/* Clear inline error message */}
      {activeError && (
        <div
          role="alert"
          id="generative-fill-error"
          className="flex items-start justify-between gap-2 rounded-[7px] border border-[#ef4444]/35 bg-[#ef4444]/10 px-2.5 py-1.5 text-[11px] leading-[1.35] text-[#fca5a5]"
        >
          <span className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-[#f87171]" />
            <span>{activeError}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setLocalMaskHint(null);
              onDismissError();
            }}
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
