"use client";

import React, { useEffect, useRef } from "react";
import { HistogramData, ScopeMode } from "@/types/editor";

interface HistogramProps {
  data: HistogramData | null;
  vectorscope?: Uint8Array | null;
  scopeMode?: ScopeMode;
  onScopeModeChange?: (mode: ScopeMode) => void;
  showShadowClipping?: boolean;
  showHighlightClipping?: boolean;
  onToggleShadowClipping?: () => void;
  onToggleHighlightClipping?: () => void;
}

// Standard Rec.709 color target boxes (normalized Cb, Cr coordinates)
const VEC_TARGETS: { label: string; r: number; g: number; b: number; color: string }[] = [
  { label: "R", r: 1, g: 0, b: 0, color: "rgba(239,68,68,0.65)" },
  { label: "Yl", r: 1, g: 1, b: 0, color: "rgba(234,179,8,0.65)" },
  { label: "G", r: 0, g: 1, b: 0, color: "rgba(34,197,94,0.65)" },
  { label: "Cy", r: 0, g: 1, b: 1, color: "rgba(6,182,212,0.65)" },
  { label: "B", r: 0, g: 0, b: 1, color: "rgba(59,130,246,0.65)" },
  { label: "Mg", r: 1, g: 0, b: 1, color: "rgba(217,70,239,0.65)" },
];

export const Histogram = React.memo(function Histogram({
  data,
  vectorscope = null,
  scopeMode = "histogram",
  onScopeModeChange,
  showShadowClipping = false,
  showHighlightClipping = false,
  onToggleShadowClipping,
  onToggleHighlightClipping,
}: HistogramProps) {
  const histCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vecCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const hasShadowClip = Boolean(data && data.luma[0] > 0.18);
  const hasHighlightClip = Boolean(
    data && data.luma[data.luma.length - 1] > 0.18
  );

  // Draw RGB + Luma Histogram
  useEffect(() => {
    if (scopeMode !== "histogram") return;
    const canvas = histCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 276;
    const h = 60;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach((f) => {
      const x = Math.round(f * w) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    });

    if (!data || data.luma.length === 0) return;

    const drawCurve = (values: number[], fill: string, stroke: string) => {
      const len = values.length;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < len; i++) {
        const x = (i / (len - 1)) * w;
        const y = h - Math.min(1, Math.pow(values[i], 0.75)) * (h - 6);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i < len; i++) {
        const x = (i / (len - 1)) * w;
        const y = h - Math.min(1, Math.pow(values[i], 0.75)) * (h - 6);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    ctx.globalCompositeOperation = "screen";
    drawCurve(data.r, "rgba(220,76,76,0.28)", "rgba(220,76,76,0.72)");
    drawCurve(data.g, "rgba(76,195,120,0.26)", "rgba(76,195,120,0.68)");
    drawCurve(data.b, "rgba(78,136,225,0.28)", "rgba(78,136,225,0.72)");
    ctx.globalCompositeOperation = "source-over";
    drawCurve(data.luma, "rgba(230,230,234,0.09)", "rgba(230,230,234,0.52)");
  }, [data, scopeMode]);

  // Draw Rec.709 Vectorscope with Skin Tone Line
  useEffect(() => {
    if (scopeMode !== "vectorscope") return;
    const canvas = vecCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 148;
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size * 0.5;
    const cy = size * 0.5;
    const radius = size * 0.44;

    // Circular graticule background
    ctx.fillStyle = "#0b0b0c";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Concentric saturation rings
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 0.8;
    [0.25, 0.5, 0.75, 1].forEach((f) => {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * f, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Crosshairs
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    // Skin Tone Indicator Line (classic ~123° I-line between R and Yl in Rec.709 YCbCr)
    const skinRad = (123 * Math.PI) / 180;
    const skinEndX = cx + Math.cos(skinRad) * radius;
    const skinEndY = cy - Math.sin(skinRad) * radius;
    ctx.save();
    ctx.strokeStyle = "rgba(252,95,43,0.78)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(skinEndX, skinEndY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "rgba(252,95,43,0.88)";
    ctx.font = "9px monospace";
    ctx.textAlign = "left";
    ctx.fillText("PIEL", skinEndX - 18, skinEndY - 3);

    // Rec.709 Target boxes (R, Yl, G, Cy, B, Mg)
    VEC_TARGETS.forEach((t) => {
      const cb = -0.114572 * t.r - 0.385428 * t.g + 0.5 * t.b;
      const cr = 0.5 * t.r - 0.454153 * t.g - 0.045847 * t.b;
      const tx = cx + cb * 1.85 * radius;
      const ty = cy - cr * 1.85 * radius;
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 0.9;
      ctx.strokeRect(tx - 3, ty - 3, 6, 6);
      ctx.fillStyle = t.color;
      ctx.font = "8px monospace";
      ctx.textAlign = "center";
      ctx.fillText(t.label, tx, ty - 5);
    });

    // Plot live chroma density trace
    if (vectorscope && vectorscope.length > 0) {
      const gridSize = Math.round(Math.sqrt(vectorscope.length));
      if (gridSize * gridSize === vectorscope.length) {
        const tmp = document.createElement("canvas");
        tmp.width = gridSize;
        tmp.height = gridSize;
        const tctx = tmp.getContext("2d");
        if (tctx) {
          const img = tctx.createImageData(gridSize, gridSize);
          const d = img.data;
          for (let i = 0; i < vectorscope.length; i++) {
            const v = vectorscope[i];
            if (v === 0) continue;
            const o = i * 4;
            const intensity = v / 255;
            // DaVinci-inspired warm-cream to emerald density trace
            d[o] = Math.round(135 + intensity * 120);
            d[o + 1] = Math.round(215 + intensity * 40);
            d[o + 2] = Math.round(195 + intensity * 45);
            d[o + 3] = Math.round(Math.min(255, intensity * 290));
          }
          tctx.putImageData(img, 0, 0);
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, radius - 0.5, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(tmp, cx - radius, cy - radius, radius * 2, radius * 2);
          ctx.restore();
        }
      }
    }
  }, [vectorscope, scopeMode]);

  return (
    <div className="border-b border-white/[0.06] bg-[#121212] px-3 py-2">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        {onScopeModeChange ? (
          <div className="flex items-center gap-0.5 rounded-[5px] border border-white/[0.06] bg-[#0e0e10] p-0.5">
            <button
              type="button"
              id="btn-scope-histogram"
              onClick={() => onScopeModeChange("histogram")}
              className={`rounded-[4px] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.04em] transition-colors ${
                scopeMode === "histogram"
                  ? "bg-[#1f1f22] text-[#f5f5f5]"
                  : "text-[#737373] hover:text-[#d4d4d4]"
              }`}
            >
              RGB
            </button>
            <button
              type="button"
              id="btn-scope-vectorscope"
              onClick={() => onScopeModeChange("vectorscope")}
              className={`rounded-[4px] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.04em] transition-colors ${
                scopeMode === "vectorscope"
                  ? "bg-[#1f1f22] text-[#fc5f2b]"
                  : "text-[#737373] hover:text-[#d4d4d4]"
              }`}
            >
              Vector
            </button>
          </div>
        ) : (
          <span className="font-mono text-[10.5px] font-normal tracking-[0.06em] text-[#737373] uppercase tabular-nums">
            Histograma
          </span>
        )}

        <div className="flex items-center gap-1.5">
          {scopeMode === "histogram" ? (
            <>
              {onToggleShadowClipping && (
                <button
                  type="button"
                  id="btn-clip-shadows"
                  onClick={onToggleShadowClipping}
                  aria-pressed={showShadowClipping}
                  title="Mostrar/ocultar aviso de sombras empastadas (azul)"
                  className={`flex h-4 w-4 items-center justify-center rounded-[4px] border transition-colors ${
                    showShadowClipping
                      ? "border-[#3b82f6]/75 bg-[#3b82f6]/20 text-[#60a5fa]"
                      : hasShadowClip
                        ? "border-white/[0.12] bg-[#1a1a1a] text-[#60a5fa]/85 hover:border-[#3b82f6]/50"
                        : "border-transparent text-[#525252] hover:bg-white/[0.06] hover:text-[#a3a3a3]"
                  }`}
                >
                  <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-current">
                    <polygon points="5,1.5 9,8.5 1,8.5" />
                  </svg>
                </button>
              )}
              <span className="font-mono text-[10px] font-normal tracking-[-0.006em] tabular-nums text-[#737373]">
                RGB
              </span>
              {onToggleHighlightClipping && (
                <button
                  type="button"
                  id="btn-clip-highlights"
                  onClick={onToggleHighlightClipping}
                  aria-pressed={showHighlightClipping}
                  title="Mostrar/ocultar aviso de altas luces quemadas (rojo)"
                  className={`flex h-4 w-4 items-center justify-center rounded-[4px] border transition-colors ${
                    showHighlightClipping
                      ? "border-[#ef4444]/75 bg-[#ef4444]/20 text-[#f87171]"
                      : hasHighlightClip
                        ? "border-white/[0.12] bg-[#1a1a1a] text-[#f87171]/85 hover:border-[#ef4444]/50"
                        : "border-transparent text-[#52525b] hover:bg-white/[0.06] hover:text-[#a1a1aa]"
                  }`}
                >
                  <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-current">
                    <polygon points="5,1.5 9,8.5 1,8.5" />
                  </svg>
                </button>
              )}
            </>
          ) : (
            <span className="font-mono text-[9.5px] tracking-[0.02em] text-[#fc5f2b]/85">
              Rec.709 · Skin Line
            </span>
          )}
        </div>
      </div>

      {scopeMode === "vectorscope" ? (
        <div className="flex justify-center py-0.5">
          <canvas
            ref={vecCanvasRef}
            id="vectorscope-canvas"
            className="block h-[148px] w-[148px]"
            aria-label="Vectorscopio Rec.709 con línea de tono de piel"
          />
        </div>
      ) : (
        <canvas
          ref={histCanvasRef}
          className="block h-[54px] w-full"
          aria-label="Histograma RGB y luminancia de la imagen renderizada"
        />
      )}
    </div>
  );
});
