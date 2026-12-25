"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
  onDragStateChange?: (dragging: boolean) => void;
}

const WHEEL_META: { id: ColorWheelId; label: string; hint: string }[] = [
  { id: "shadows", label: "Lift", hint: "Sombras" },
  { id: "midtones", label: "Gamma", hint: "Medios" },
  { id: "highlights", label: "Gain", hint: "Altas" },
  { id: "offset", label: "Offset", hint: "Global" },
];

const ZERO_WHEEL: ColorWheelValue = { x: 0, y: 0, luminance: 0 };
const WHEEL_PX = 96;

/**
 * Guarantees a wheel value always sits inside the unit disk (r <= 1)
 * with finite numbers and luminance in [-100, 100].
 */
function sanitizeWheel(v?: Partial<ColorWheelValue>): ColorWheelValue {
  const rx = typeof v?.x === "number" && Number.isFinite(v.x) ? v.x : 0;
  const ry = typeof v?.y === "number" && Number.isFinite(v.y) ? v.y : 0;
  const mag = Math.hypot(rx, ry);
  const scale = mag > 1 ? 1 / mag : 1;
  const lum =
    typeof v?.luminance === "number" && Number.isFinite(v.luminance)
      ? clamp(v.luminance, -100, 100)
      : 0;
  return {
    x: Number((rx * scale).toFixed(4)),
    y: Number((ry * scale).toFixed(4)),
    luminance: lum,
  };
}

function ColorWheelControl({
  id,
  label,
  hint,
  value,
  onChange,
  onReset,
  onDragStateChange,
}: {
  id: ColorWheelId;
  label: string;
  hint: string;
  value: ColorWheelValue;
  onChange: (next: ColorWheelValue) => void;
  onReset: () => void;
  onDragStateChange?: (dragging: boolean) => void;
}) {
  const propValue = sanitizeWheel(value);
  const [dragValue, setDragValue] = useState<ColorWheelValue | null>(null);
  const safeValue = dragValue ?? propValue;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  // Refs for jitter-free 60 fps pointer capture + rAF coalescing (no stale closures)
  const draggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const latestValueRef = useRef<ColorWheelValue>(safeValue);
  const pendingValueRef = useRef<ColorWheelValue | null>(null);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!draggingRef.current && dragValue === null) {
      latestValueRef.current = propValue;
    }
  }, [propValue, dragValue]);

  const cancelPendingRaf = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    pendingValueRef.current = null;
  }, []);

  useEffect(() => cancelPendingRaf, [cancelPendingRaf]);

  const scheduleUpdate = useCallback(
    (next: ColorWheelValue) => {
      latestValueRef.current = next;
      pendingValueRef.current = next;
      setDragValue(next);
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        const val = pendingValueRef.current;
        pendingValueRef.current = null;
        if (val) {
          onChange(val);
        }
      });
    },
    [onChange]
  );

  // Draw matte Capture One / DaVinci Resolve chromatic disk once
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

        const alpha = dist > 0.96 ? clamp((1 - dist) / 0.04, 0, 1) : 1;
        const hue = wheelCoordsToHueDeg(dx, dy);
        const [ur, ug, ub] = hueDegToUnitRgb(hue);

        // Muted matte disk center (#1a1a1a) fading smoothly to chromatic rim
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

  const computeUnitCoords = (clientX: number, clientY: number, shiftKey: boolean) => {
    const el = surfaceRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const radius = Math.min(rect.width, rect.height) / 2;
    if (radius <= 0) return null;

    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let nx = (clientX - cx) / radius;
    let ny = (clientY - cy) / radius;

    if (shiftKey) {
      const prev = latestValueRef.current;
      nx = prev.x + (nx - prev.x) * 0.25;
      ny = prev.y + (ny - prev.y) * 0.25;
    }

    // Strict unit-disk clamp (r <= 1)
    const mag = Math.hypot(nx, ny);
    if (mag > 1) {
      nx /= mag;
      ny /= mag;
    }
    return {
      x: Number(nx.toFixed(4)),
      y: Number(ny.toFixed(4)),
    };
  };

  const resetExact = useCallback(() => {
    cancelPendingRaf();
    draggingRef.current = false;
    pointerIdRef.current = null;
    setDragging(false);
    setDragValue(null);
    latestValueRef.current = { ...ZERO_WHEEL };
    onReset();
    onDragStateChange?.(false);
  }, [cancelPendingRaf, onDragStateChange, onReset]);

  const finishDrag = useCallback(
    (el: HTMLDivElement | null, pointerId: number | null) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      pointerIdRef.current = null;
      setDragging(false);

      if (el && pointerId !== null) {
        try {
          if (el.hasPointerCapture(pointerId)) {
            el.releasePointerCapture(pointerId);
          }
        } catch {
          // ignore pointer capture release errors
        }
      }

      // Flush final queued frame immediately before signaling drag end
      const finalVal = pendingValueRef.current;
      cancelPendingRaf();
      if (finalVal) {
        onChange(finalVal);
      }
      setDragValue(null);
      onDragStateChange?.(false);
    },
    [cancelPendingRaf, onChange, onDragStateChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    // Double-click directly resets to (0, 0, 0) without jumping to click coordinates
    if (e.detail >= 2) {
      e.preventDefault();
      resetExact();
      return;
    }

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore environments without pointer capture support
    }
    pointerIdRef.current = e.pointerId;
    draggingRef.current = true;
    setDragging(true);
    onDragStateChange?.(true);

    const coords = computeUnitCoords(e.clientX, e.clientY, e.shiftKey);
    if (coords) {
      scheduleUpdate({
        ...latestValueRef.current,
        x: coords.x,
        y: coords.y,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || pointerIdRef.current !== e.pointerId) return;
    const coords = computeUnitCoords(e.clientX, e.clientY, e.shiftKey);
    if (coords) {
      scheduleUpdate({
        ...latestValueRef.current,
        x: coords.x,
        y: coords.y,
      });
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null && pointerIdRef.current !== e.pointerId) return;
    finishDrag(e.currentTarget, e.pointerId);
  };

  const mag = clamp(Math.hypot(safeValue.x, safeValue.y), 0, 1);
  const hueDeg = mag > 0.01 ? wheelCoordsToHueDeg(safeValue.x, safeValue.y) : 0;
  const [pr, pg, pb] = hueDegToUnitRgb(hueDeg);
  const puckColor =
    mag > 0.03
      ? `rgb(${Math.round(pr * 235)}, ${Math.round(pg * 235)}, ${Math.round(pb * 235)})`
      : "#f4f4f5";

  const isDirty = mag > 0.004 || Math.abs(safeValue.luminance) > 0.1;
  const lumPct = ((safeValue.luminance + 100) / 200) * 100;
  const lumFillLeft = Math.min(50, lumPct);
  const lumFillWidth = Math.abs(lumPct - 50);

  // Normalized puck SVG coordinates inside 0..100 box (43 max radius so ring stays inside border)
  const puckX = 50 + safeValue.x * 43;
  const puckY = 50 + safeValue.y * 43;

  return (
    <div className="flex flex-col items-center">
      {/* Label + numeric magnitude */}
      <div className="mb-1.5 flex w-full items-center justify-between px-0.5">
        <button
          type="button"
          onDoubleClick={resetExact}
          className={`flex items-baseline gap-1 text-[11px] font-medium tracking-[-0.005em] transition-colors ${
            isDirty ? "text-[#f4f4f5]" : "text-[#d4d4d8]"
          }`}
        >
          <span>{label}</span>
          <span className="text-[9.5px] font-normal text-[#52525b]">{hint}</span>
        </button>
        <span
          className={`font-mono text-[10.5px] font-normal tracking-[-0.006em] tabular-nums ${
            mag > 0.004 ? "text-[#fc5f2b]" : "text-[#52525b]"
          }`}
        >
          {Math.round(mag * 100)}
        </span>
      </div>

      {/* Circular Interactive Disk (no native title tooltip covering the puck) */}
      <div
        ref={surfaceRef}
        id={`color-wheel-${id}`}
        role="slider"
        tabIndex={0}
        aria-label={`Rueda primaria ${label} (${hint}). Arrastra para matizar, Shift para ajuste fino, doble clic o Supr para restablecer.`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(mag * 100)}
        aria-valuetext={`${Math.round(mag * 100)}% ${Math.round(hueDeg)}°`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={() => finishDrag(surfaceRef.current, pointerIdRef.current)}
        onDoubleClick={resetExact}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.02 : 0.06;
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            onChange(sanitizeWheel({ ...safeValue, x: safeValue.x - step }));
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            onChange(sanitizeWheel({ ...safeValue, x: safeValue.x + step }));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            onChange(sanitizeWheel({ ...safeValue, y: safeValue.y - step }));
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            onChange(sanitizeWheel({ ...safeValue, y: safeValue.y + step }));
          } else if (e.key === "Backspace" || e.key === "Delete") {
            e.preventDefault();
            resetExact();
          }
        }}
        className="relative aspect-square w-full max-w-[96px] touch-none cursor-crosshair select-none rounded-full border border-white/[0.1] bg-[#141414] outline-none transition-colors hover:border-white/[0.22] focus-visible:border-[#fc5f2b]"
      >
        <canvas
          ref={canvasRef}
          className="pointer-events-none block h-full w-full rounded-full"
        />

        {/* Hairline reticle + center tether + precision puck */}
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <circle
            cx={50}
            cy={50}
            r={23}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={0.75}
          />
          <line x1={50} y1={6} x2={50} y2={94} stroke="rgba(255,255,255,0.08)" strokeWidth={0.7} />
          <line x1={6} y1={50} x2={94} y2={50} stroke="rgba(255,255,255,0.08)" strokeWidth={0.7} />
          <circle cx={50} cy={50} r={1.2} fill="rgba(255,255,255,0.32)" />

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

          <circle
            cx={puckX}
            cy={puckY}
            r={dragging ? 4.4 : 3.8}
            fill={dragging ? puckColor : "#121212"}
            stroke={isDirty ? puckColor : "rgba(255,255,255,0.75)"}
            strokeWidth={1.4}
          />
        </svg>
      </div>

      {/* Horizontal Master Luminance Wheel / Slider */}
      <div className="mt-2 w-full px-0.5">
        <div className="mb-0.5 flex items-center justify-between">
          <span
            onDoubleClick={() => {
              cancelPendingRaf();
              const next = { ...latestValueRef.current, luminance: 0 };
              latestValueRef.current = next;
              onChange(next);
            }}
            className="cursor-default font-mono text-[9.5px] uppercase tracking-[0.04em] text-[#71717a]"
          >
            Master
          </span>
          <span
            className={`font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums ${
              Math.abs(safeValue.luminance) > 0.1 ? "text-[#fc5f2b]" : "text-[#52525b]"
            }`}
          >
            {formatSigned(safeValue.luminance, 0)}
          </span>
        </div>
        <div className="relative flex h-3.5 items-center">
          <div className="pointer-events-none absolute inset-x-0 h-[2px] rounded-full bg-[#27272a]" />
          <div
            className="pointer-events-none absolute h-[2px] rounded-full"
            style={{
              left: `${lumFillLeft}%`,
              width: `${lumFillWidth}%`,
              backgroundColor: Math.abs(safeValue.luminance) > 0.1 ? "#fc5f2b" : "#52525b",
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
            value={safeValue.luminance}
            aria-label={`Luminancia de ${label}`}
            onPointerDown={() => onDragStateChange?.(true)}
            onPointerUp={() => {
              const finalVal = pendingValueRef.current;
              cancelPendingRaf();
              if (finalVal) {
                onChange(finalVal);
              }
              onDragStateChange?.(false);
            }}
            onPointerCancel={() => {
              const finalVal = pendingValueRef.current;
              cancelPendingRaf();
              if (finalVal) {
                onChange(finalVal);
              }
              onDragStateChange?.(false);
            }}
            onChange={(e) => {
              const lum = parseFloat(e.target.value);
              scheduleUpdate({ ...latestValueRef.current, luminance: lum });
            }}
            onDoubleClick={() => {
              cancelPendingRaf();
              const next = { ...latestValueRef.current, luminance: 0 };
              latestValueRef.current = next;
              onChange(next);
            }}
            className="c1-range relative z-10 touch-pan-y"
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
  onDragStateChange,
}: ColorWheelsProps) {
  const anyDirty = WHEEL_META.some(({ id }) => {
    const w = sanitizeWheel(wheels?.[id]);
    return Math.hypot(w.x, w.y) > 0.004 || Math.abs(w.luminance) > 0.1;
  });

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        {WHEEL_META.map((meta) => (
          <ColorWheelControl
            key={meta.id}
            id={meta.id}
            label={meta.label}
            hint={meta.hint}
            value={wheels?.[meta.id] ?? ZERO_WHEEL}
            onChange={(next) => onChangeWheel(meta.id, next)}
            onReset={() => onChangeWheel(meta.id, { ...ZERO_WHEEL })}
            onDragStateChange={onDragStateChange}
          />
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-white/[0.06] pt-1.5">
        <span className="font-mono text-[10px] tracking-[-0.006em] text-[#52525b]">
          Doble clic resetea
        </span>
        {anyDirty && (
          <button
            type="button"
            id="btn-reset-color-wheels"
            onClick={onResetAll}
            className="inline-flex items-center gap-1 rounded-[7.5px] px-2 py-0.5 text-[10.5px] tracking-[-0.005em] text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#fc5f2b]"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>Reset</span>
          </button>
        )}
      </div>
    </div>
  );
}
