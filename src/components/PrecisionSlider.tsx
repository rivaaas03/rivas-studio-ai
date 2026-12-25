"use client";

import React, { createContext, useContext, useState } from "react";
import { RotateCcw } from "lucide-react";
import { formatSigned } from "@/lib/utils";

/** Optional context allowing any PrecisionSlider inside StudioEditor to trigger fast proxy drag mode. */
export const StudioInteractionContext = createContext<((dragging: boolean) => void) | null>(
  null
);

interface PrecisionSliderProps {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  decimals?: number;
  suffix?: string;
  bipolar?: boolean;
  signed?: boolean;
  disabled?: boolean;
  trackGradient?: string;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

export function PrecisionSlider({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  defaultValue = 0,
  decimals = 0,
  suffix = "",
  bipolar = false,
  signed = false,
  disabled = false,
  trackGradient,
  onChange,
  onCommit,
  onDragStateChange,
}: PrecisionSliderProps) {
  const ctxNotify = useContext(StudioInteractionContext);
  const notifyDrag = onDragStateChange ?? ctxNotify;
  const [dragValue, setDragValue] = useState<number | null>(null);

  const endDrag = (finalValue?: number) => {
    setDragValue(null);
    if (finalValue !== undefined && Number.isFinite(finalValue)) {
      onCommit?.(finalValue);
    }
    notifyDrag?.(false);
  };

  const propValue = Number.isFinite(value) ? value : defaultValue;
  const safeValue = dragValue !== null && Number.isFinite(dragValue) ? dragValue : propValue;
  const range = max - min || 1;
  const pct = ((safeValue - min) / range) * 100;
  const zeroPct = ((0 - min) / range) * 100;
  const isModified = Math.abs(safeValue - defaultValue) > (step < 1 ? 0.005 : 0.05);

  const fillLeft = bipolar ? Math.min(pct, zeroPct) : 0;
  const fillWidth = bipolar ? Math.abs(pct - zeroPct) : pct;

  const formatted = signed
    ? formatSigned(safeValue, decimals, suffix)
    : `${safeValue.toFixed(decimals)}${suffix}`;

  return (
    <div className={`group select-none ${disabled ? "pointer-events-none opacity-40" : ""}`}>
      <div className="mb-0.5 flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          onDoubleClick={() => {
            if (isModified) {
              setDragValue(null);
              onChange(defaultValue);
              onCommit?.(defaultValue);
            }
          }}
          className="cursor-default text-[11.5px] font-normal tracking-[-0.005em] text-[#a1a1aa] transition-colors group-hover:text-[#f4f4f5]"
        >
          {label}
        </label>
        <div className="flex items-center gap-1">
          {isModified && (
            <button
              type="button"
              onClick={() => {
                setDragValue(null);
                onChange(defaultValue);
                onCommit?.(defaultValue);
              }}
              aria-label={`Restablecer ${label}`}
              title={`Restablecer ${label}`}
              className="flex h-3.5 w-3.5 items-center justify-center rounded-[4px] text-[#71717a] opacity-0 transition-opacity hover:text-[#f4f4f5] group-hover:opacity-100 focus-visible:opacity-100"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
          <span
            onDoubleClick={() => {
              setDragValue(null);
              onChange(defaultValue);
              onCommit?.(defaultValue);
              notifyDrag?.(false);
            }}
            title={`Doble clic para restablecer (${defaultValue})`}
            className={`cursor-default font-mono text-[11px] font-normal leading-none tracking-[-0.006em] tabular-nums ${
              isModified ? "text-[#f0f0f0]" : "text-[#737373]"
            }`}
          >
            {formatted}
          </span>
        </div>
      </div>

      <div className="relative flex h-4 items-center">
        {/* Track background (hairline 2px neutral gray) */}
        <div
          className="pointer-events-none absolute inset-x-0 h-[2px] rounded-full"
          style={{
            background: trackGradient ?? "rgba(255,255,255,0.12)",
          }}
        />
        {/* Subtle endpoint ticks */}
        <div className="pointer-events-none absolute left-0 h-1.5 w-[1px] bg-white/[0.12]" />
        <div className="pointer-events-none absolute right-0 h-1.5 w-[1px] bg-white/[0.12]" />
        {/* Active range segment anchored from zero (restrained neutral bone-white) */}
        {!trackGradient && (
          <div
            className="pointer-events-none absolute h-[2px] rounded-full transition-colors"
            style={{
              left: `${fillLeft}%`,
              width: `${fillWidth}%`,
              backgroundColor: isModified ? "#d4d4d4" : "#525252",
            }}
          />
        )}
        {/* Bipolar center tick */}
        {bipolar && (
          <div
            className="pointer-events-none absolute h-2.5 w-[1px] bg-white/[0.38]"
            style={{ left: `${zeroPct}%` }}
          />
        )}
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={safeValue}
          onPointerDown={() => {
            setDragValue(propValue);
            notifyDrag?.(true);
          }}
          onPointerUp={(e) => endDrag(parseFloat((e.target as HTMLInputElement).value))}
          onPointerCancel={() => endDrag()}
          onLostPointerCapture={() => endDrag()}
          onTouchEnd={(e) => endDrag(parseFloat((e.target as HTMLInputElement).value))}
          onChange={(e) => {
            const next = parseFloat(e.target.value);
            if (Number.isFinite(next)) {
              if (dragValue !== null) {
                setDragValue(next);
              }
              onChange(next);
            }
          }}
          onDoubleClick={() => {
            setDragValue(null);
            onChange(defaultValue);
            onCommit?.(defaultValue);
            notifyDrag?.(false);
          }}
          className="c1-range relative z-10 touch-pan-y"
        />
      </div>
    </div>
  );
}
