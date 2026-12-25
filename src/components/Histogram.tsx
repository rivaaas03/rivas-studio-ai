"use client";

import React, { useEffect, useRef } from "react";
import { HistogramData } from "@/types/editor";

interface HistogramProps {
  data: HistogramData | null;
  showShadowClipping?: boolean;
  showHighlightClipping?: boolean;
  onToggleShadowClipping?: () => void;
  onToggleHighlightClipping?: () => void;
}

export const Histogram = React.memo(function Histogram({
  data,
  showShadowClipping = false,
  showHighlightClipping = false,
  onToggleShadowClipping,
  onToggleHighlightClipping,
}: HistogramProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const hasShadowClip = Boolean(data && data.luma[0] > 0.18);
  const hasHighlightClip = Boolean(
    data && data.luma[data.luma.length - 1] > 0.18
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = 276;
    const h = 60;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Subtle exposure zone guide lines (25%, 50%, 75%)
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
  }, [data]);

  return (
    <div className="border-b border-white/[0.06] bg-[#121212] px-3 py-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] font-normal tracking-[0.06em] text-[#737373] uppercase tabular-nums">
          Histograma
        </span>
        <div className="flex items-center gap-1.5">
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
        </div>
      </div>
      <canvas
        ref={canvasRef}
        className="block h-[54px] w-full"
        aria-label="Histograma RGB y luminancia de la imagen renderizada"
      />
    </div>
  );
});
