"use client";

import React, { createContext, useContext, useEffect, useRef } from "react";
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
  const rafRef = useRef<number | null>(null);
  const pendingRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const scheduleChange = (next: number) => {
    pendingRef.current = next;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const val = pendingRef.current;
      pendingRef.current = null;
      if (val !== null) onChange(val);
    });
  };

  const endDrag = (finalValue?: number) => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const val = pendingRef.current ?? finalValue;
    pendingRef.current = null;
    if (val !== undefined) {
      onChange(val);
      onCommit?.(val);
    }
    notifyDrag?.(false);
  };

  const range = max - min || 1;
  const pct = ((value - min) / range) * 100;
  const zeroPct = ((0 - min) / range) * 100;
  const isModified = Math.abs(value - defaultValue) > (step < 1 ? 0.005 : 0.05);

  const fillLeft = bipolar ? Math.min(pct, zeroPct) : 0;
  const fillWidth = bipolar ? Math.abs(pct - zeroPct) : pct;

  const formatted = signed
    ? formatSigned(value, decimals, suffix)
    : `${value.toFixed(decimals)}${suffix}`;

  return (
    <div className={`group select-none ${disabled ? "pointer-events-none opacity-40" : ""}`}>
      <div className="mb-0.5 flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          onDoubleClick={() => {
            if (isModified) {
              if (rafRef.current !== null) {
                window.cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
              }
              pendingRef.current = null;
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
                if (rafRef.current !== null) {
                  window.cancelAnimationFrame(rafRef.current);
                  rafRef.current = null;
                }
                pendingRef.current = null;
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
            className={`font-mono text-[11px] font-normal leading-none tracking-[-0.006em] tabular-nums ${
              isModified ? "text-[#fc5f2b]" : "text-[#71717a]"
            }`}
          >
            {formatted}
          </span>
        </div>
      </div>

      <div className="relative flex h-3.5 items-center">
        {/* Track background */}
        <div
          className="pointer-events-none absolute inset-x-0 h-[2px] rounded-full"
          style={{
            background: trackGradient ?? "#27272a",
          }}
        />
        {/* Active range segment anchored from zero */}
        {!trackGradient && (
          <div
            className="pointer-events-none absolute h-[2px] rounded-full transition-colors"
            style={{
              left: `${fillLeft}%`,
              width: `${fillWidth}%`,
              backgroundColor: isModified ? "#fc5f2b" : "#52525b",
            }}
          />
        )}
        {/* Bipolar center tick */}
        {bipolar && (
          <div
            className="pointer-events-none absolute h-2 w-[1px] bg-[#3f3f46]"
            style={{ left: `${zeroPct}%` }}
          />
        )}
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onPointerDown={() => notifyDrag?.(true)}
          onPointerUp={(e) => endDrag(parseFloat((e.target as HTMLInputElement).value))}
          onPointerCancel={() => endDrag()}
          onTouchEnd={(e) => endDrag(parseFloat((e.target as HTMLInputElement).value))}
          onChange={(e) => scheduleChange(parseFloat(e.target.value))}
          onDoubleClick={() => {
            if (rafRef.current !== null) {
              window.cancelAnimationFrame(rafRef.current);
              rafRef.current = null;
            }
            pendingRef.current = null;
            onChange(defaultValue);
            onCommit?.(defaultValue);
            notifyDrag?.(false);
          }}
          className="c1-range relative z-10"
        />
      </div>
    </div>
  );
}
