"use client";

import React, { useEffect, useRef } from "react";
import { HistogramData } from "@/types/editor";

interface HistogramProps {
  data: HistogramData | null;
}

export function Histogram({ data }: HistogramProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
    <div className="border-b border-white/[0.08] bg-[#111113] px-3 py-2">
      <div className="mb-1 flex items-center justify-between">
        <span className="font-mono text-[11px] font-normal tracking-[-0.006em] text-[#71717a] uppercase">
          Histograma
        </span>
        <span className="font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums text-[#a1a1aa]">
          RGB · Luma
        </span>
      </div>
      <canvas
        ref={canvasRef}
        className="block h-[54px] w-full"
        aria-label="Histograma RGB y luminancia de la imagen renderizada"
      />
    </div>
  );
}
