"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  ColorWheelId,
  ColorWheelValue,
  ColorWheelsParams,
} from "@/types/editor";
import { hueDegToUnitRgb, wheelCoordsToHueDeg } from "@/engine/colorWheelUtils";
import { clamp, formatSigned } from "@/lib/utils";

interface ColorWheelsProps {
  wheels: ColorWheelsParams;
  onChangeWheel: (id: ColorWheelId, next: ColorWheelValue) => void;
  onResetAll: () => void;
}

const WHEEL_META: { id: ColorWheelId; label: string; short: string }[] = [
  { id: "shadows", label: "Sombras", short: "LIFT" },
  { id: "midtones", label: "Medios", short: "GAMMA" },
  { id: "highlights", label: "Altas", short: "GAIN" },
];

const WHEEL_PX = 86;

function ColorWheelControl({
  id,
  label,
  value,
  onChange,
  onReset,
}: {
  id: ColorWheelId;
  label: string;
  value: ColorWheelValue;
  onChange: (next: ColorWheelValue) => void;
  onReset: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  // Draw matte Capture One / DaVinci Resolve chromatic wheel once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = WHEEL_PX;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = ctx.createImageData(canvas.width, canvas.height);
    const d = img.data;
    const half = canvas.width / 2;

    for (let py = 0; py < canvas.height; py++) {
      for (let px = 0; px < canvas.width; px++) {
        const dx = (px - half + 0.5) / half;
        const dy = (py - half + 0.5) / half;
        const dist = Math.hypot(dx, dy);
        const idx = (py * canvas.width + px) * 4;

        if (dist > 1) {
          d[idx + 3] = 0;
          continue;
        }

        // Smooth edge anti-aliasing on outer circumference
        const alpha = dist > 0.96 ? clamp((1 - dist) / 0.04, 0, 1) : 1;
        const hue = wheelCoordsToHueDeg(dx, dy);
        const [ur, ug, ub] = hueDegToUnitRgb(hue);

        // Industrial low-glare base (#1a1a1d) fading softly into muted chroma toward rim
        const chromaMix = Math.pow(dist, 1.35) * 0.52;
        const rimBoost = dist > 0.87 ? ((dist - 0.87) / 0.13) * 0.28 : 0;
        const sat = clamp(chromaMix + rimBoost, 0, 0.78);
        const base = 24;

        d[idx] = Math.round(base + (ur * 235 - base) * sat);
        d[idx + 1] = Math.round(base + (ug * 235 - base) * sat);
        d[idx + 2] = Math.round(base + (ub * 235 - base) * sat);
        d[idx + 3] = Math.round(alpha * 255);
      }
    }

    ctx.putImageData(img, 0, 0);
  }, []);

  const updateFromPointer = (clientX: number, clientY: number, shiftKey: boolean) => {
    const el = surfaceRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2 - 4;
    if (radius <= 0) return;

    let nx = (clientX - cx) / radius;
    let ny = (clientY - cy) / radius;
    if (shiftKey) {
      // Fine-grain damping when holding Shift
      nx = value.x + (nx - value.x) * 0.25;
      ny = value.y + (ny - value.y) * 0.25;
    }

    const mag = Math.hypot(nx, ny);
    if (mag > 1) {
      nx /= mag;
      ny /= mag;
    }
    onChange({
      ...value,
      x: Number(nx.toFixed(4)),
      y: Number(ny.toFixed(4)),
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromPointer(e.clientX, e.clientY, e.shiftKey);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromPointer(e.clientX, e.clientY, e.shiftKey);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore pointer release errors
    }
    setDragging(false);
  };

  const mag = clamp(Math.hypot(value.x, value.y), 0, 1);
  const hueDeg = mag > 0.01 ? wheelCoordsToHueDeg(value.x, value.y) : 0;
  const [pr, pg, pb] = hueDegToUnitRgb(hueDeg);
  const puckColor =
    mag > 0.03
      ? `rgb(${Math.round(pr * 235)}, ${Math.round(pg * 235)}, ${Math.round(pb * 235)})`
      : "#efece6";

  const isDirty = mag > 0.004 || Math.abs(value.luminance) > 0.1;
  const lumPct = ((value.luminance + 100) / 200) * 100;
  const lumFillLeft = Math.min(50, lumPct);
  const lumFillWidth = Math.abs(lumPct - 50);

  // Normalized puck SVG coordinates inside 0..100 box (46 max radius so ring stays inside border)
  const puckX = 50 + value.x * 43;
  const puckY = 50 + value.y * 43;

  return (
    <div className="flex flex-col items-center">
      {/* Header label */}
      <div className="mb-1.5 flex w-full items-center justify-between px-0.5">
        <button
          type="button"
          onDoubleClick={onReset}
          title={`Doble clic para restablecer ${label}`}
          className={`text-[11px] font-normal tracking-[-0.005em] transition-colors ${
            isDirty ? "text-[#f4f4f5]" : "text-[#a1a1aa]"
          }`}
        >
          {label}
        </button>
        <span
          className={`font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums ${
            mag > 0.004 ? "text-[#fc5f2b]" : "text-[#52525b]"
          }`}
        >
          {Math.round(mag * 100)}
        </span>
      </div>

      {/* Circular Interactive Wheel */}
      <div
        ref={surfaceRef}
        id={`color-wheel-${id}`}
        role="slider"
        tabIndex={0}
        aria-label={`Rueda de color ${label}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(mag * 100)}
        aria-valuetext={`${Math.round(mag * 100)}% ${Math.round(hueDeg)}°`}
        title="Arrastra para matizar · Shift fino · Doble clic resetea"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={onReset}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.02 : 0.06;
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            onChange({ ...value, x: clamp(value.x - step, -1, 1) });
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            onChange({ ...value, x: clamp(value.x + step, -1, 1) });
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            onChange({ ...value, y: clamp(value.y - step, -1, 1) });
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            onChange({ ...value, y: clamp(value.y + step, -1, 1) });
          } else if (e.key === "Backspace" || e.key === "Delete") {
            e.preventDefault();
            onReset();
          }
        }}
        className="relative aspect-square w-full max-w-[86px] touch-none cursor-crosshair rounded-full border border-white/[0.1] bg-[#18181b] outline-none transition-colors hover:border-white/[0.2] focus-visible:border-[#fc5f2b]"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full rounded-full"
        />

        {/* Hairline reticle + center tether + precision puck */}
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {/* Subtle inner guide ring */}
          <circle
            cx={50}
            cy={50}
            r={23}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={0.75}
          />
          {/* Crosshair ticks */}
          <line x1={50} y1={6} x2={50} y2={94} stroke="rgba(255,255,255,0.08)" strokeWidth={0.7} />
          <line x1={6} y1={50} x2={94} y2={50} stroke="rgba(255,255,255,0.08)" strokeWidth={0.7} />
          {/* Center anchor dot */}
          <circle cx={50} cy={50} r={1.2} fill="rgba(255,255,255,0.32)" />

          {/* Vector line from center to puck */}
          {mag > 0.01 && (
            <line
              x1={50}
              y1={50}
              x2={puckX}
              y2={puckY}
              stroke="rgba(255,255,255,0.55)"
              strokeWidth={0.9}
            />
          )}

          {/* Crisp minimalist puck */}
          <circle
            cx={puckX}
            cy={puckY}
            r={dragging ? 4.4 : 3.8}
            fill={dragging ? puckColor : "#111113"}
            stroke={isDirty ? puckColor : "rgba(255,255,255,0.75)"}
            strokeWidth={1.4}
          />
        </svg>
      </div>

      {/* Fine Luminance / Gain Hairline Slider */}
      <div className="mt-2 w-full px-0.5">
        <div className="mb-0.5 flex items-center justify-between">
          <span
            onDoubleClick={() => onChange({ ...value, luminance: 0 })}
            title="Doble clic para restablecer luminancia"
            className="cursor-default text-[10.5px] tracking-[-0.005em] text-[#71717a]"
          >
            Lum
          </span>
          <span
            className={`font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums ${
              Math.abs(value.luminance) > 0.1 ? "text-[#fc5f2b]" : "text-[#52525b]"
            }`}
          >
            {formatSigned(value.luminance, 0)}
          </span>
        </div>
        <div className="relative flex h-3.5 items-center">
          <div className="pointer-events-none absolute inset-x-0 h-[2px] rounded-full bg-[#27272a]" />
          <div
            className="pointer-events-none absolute h-[2px] rounded-full"
            style={{
              left: `${lumFillLeft}%`,
              width: `${lumFillWidth}%`,
              backgroundColor: Math.abs(value.luminance) > 0.1 ? "#fc5f2b" : "#52525b",
            }}
          />
          <div
            className="pointer-events-none absolute h-2 w-[1px] bg-[#3f3f46]"
            style={{ left: "50%" }}
          />
          <input
            id={`color-wheel-lum-${id}`}
            type="range"
            min={-100}
            max={100}
            step={1}
            value={value.luminance}
            aria-label={`Luminancia de ${label}`}
            onChange={(e) =>
              onChange({ ...value, luminance: parseFloat(e.target.value) })
            }
            onDoubleClick={() => onChange({ ...value, luminance: 0 })}
            className="c1-range relative z-10"
          />
        </div>
      </div>
    </div>
  );
}

export function ColorWheels({
  wheels,
  onChangeWheel,
  onResetAll,
}: ColorWheelsProps) {
  const anyDirty = WHEEL_META.some(({ id }) => {
    const w = wheels[id];
    return Math.hypot(w.x, w.y) > 0.004 || Math.abs(w.luminance) > 0.1;
  });

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-3 gap-2">
        {WHEEL_META.map((meta) => (
          <ColorWheelControl
            key={meta.id}
            id={meta.id}
            label={meta.label}
            value={wheels[meta.id]}
            onChange={(next) => onChangeWheel(meta.id, next)}
            onReset={() => onChangeWheel(meta.id, { x: 0, y: 0, luminance: 0 })}
          />
        ))}
      </div>

      {anyDirty && (
        <div className="flex justify-end border-t border-white/[0.08] pt-1.5">
          <button
            type="button"
            id="btn-reset-color-wheels"
            onClick={onResetAll}
            className="inline-flex items-center gap-1 rounded-[7.5px] px-2 py-0.5 text-[10.5px] tracking-[-0.005em] text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#fc5f2b]"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>Resetear ruedas</span>
          </button>
        </div>
      )}
    </div>
  );
}
