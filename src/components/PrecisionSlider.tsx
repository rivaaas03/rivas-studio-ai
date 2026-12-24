"use client";

import React from "react";
import { RotateCcw } from "lucide-react";
import { formatSigned } from "@/lib/utils";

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
}: PrecisionSliderProps) {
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
              onChange(defaultValue);
              onCommit?.(defaultValue);
            }
          }}
          title="Doble clic para restablecer"
          className="cursor-default text-[10.5px] font-normal tracking-[0.01em] text-[#a0a0a8] transition-colors group-hover:text-[#efece6]"
        >
          {label}
        </label>
        <div className="flex items-center gap-1">
          {isModified && (
            <button
              type="button"
              onClick={() => {
                onChange(defaultValue);
                onCommit?.(defaultValue);
              }}
              aria-label={`Restablecer ${label}`}
              title={`Restablecer ${label}`}
              className="flex h-3.5 w-3.5 items-center justify-center rounded-[2px] text-[#6b6b73] opacity-0 transition-opacity hover:text-[#efece6] group-hover:opacity-100 focus-visible:opacity-100"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
          <span
            className={`font-mono text-[10px] tabular-nums leading-none ${
              isModified ? "text-[#c6a87c]" : "text-[#7c7c85]"
            }`}
          >
            {formatted}
          </span>
        </div>
      </div>

      <div className="relative flex h-3.5 items-center">
        {/* Track background */}
        <div
          className="pointer-events-none absolute inset-x-0 h-[2px]"
          style={{
            background: trackGradient ?? "#26262a",
          }}
        />
        {/* Active range segment anchored from zero */}
        {!trackGradient && (
          <div
            className="pointer-events-none absolute h-[2px] transition-colors"
            style={{
              left: `${fillLeft}%`,
              width: `${fillWidth}%`,
              backgroundColor: isModified ? "#c6a87c" : "#52525b",
            }}
          />
        )}
        {/* Bipolar center tick */}
        {bipolar && (
          <div
            className="pointer-events-none absolute h-2 w-[1px] bg-[#45454d]"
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
          onChange={(e) => onChange(parseFloat(e.target.value))}
          onMouseUp={(e) => onCommit?.(parseFloat((e.target as HTMLInputElement).value))}
          onTouchEnd={(e) => onCommit?.(parseFloat((e.target as HTMLInputElement).value))}
          onDoubleClick={() => {
            onChange(defaultValue);
            onCommit?.(defaultValue);
          }}
          className="c1-range relative z-10"
        />
      </div>
    </div>
  );
}
