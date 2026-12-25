"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pipette, RotateCcw } from "lucide-react";
import {
  HueCurveChannel,
  HueCurvePoint,
  HueCurvesParams,
} from "@/types/editor";
import {
  buildHueCurveLut,
  isIdentityHueCurve,
} from "@/engine/hueCurveUtils";
import { clamp, formatSigned } from "@/lib/utils";

interface HueCurvesEditorProps {
  hueCurves: HueCurvesParams;
  activeChannel: HueCurveChannel;
  onActiveChannelChange: (channel: HueCurveChannel) => void;
  pickerActive: boolean;
  onTogglePicker: () => void;
  onChangeChannel: (channel: HueCurveChannel, nextPoints: HueCurvePoint[]) => void;
  onResetChannel: (channel: HueCurveChannel) => void;
  onResetAll: () => void;
  onDragStateChange?: (dragging: boolean) => void;
}

const CHANNEL_TABS: {
  id: HueCurveChannel;
  short: string;
  label: string;
  formatDelta: (v: number) => string;
}[] = [
  {
    id: "hueVsHue",
    short: "Hue vs Hue",
    label: "Desplazamiento de matiz (±30°)",
    formatDelta: (v) => `${formatSigned(v * 30, 0)}°`,
  },
  {
    id: "hueVsSat",
    short: "Hue vs Sat",
    label: "Saturación por matiz (±100%)",
    formatDelta: (v) => `${formatSigned(v * 100, 0)}%`,
  },
  {
    id: "hueVsLum",
    short: "Hue vs Lum",
    label: "Luminancia por matiz (±25%)",
    formatDelta: (v) => `${formatSigned(v * 25, 0)}%`,
  },
];

const VIEW_W = 280;
const VIEW_H = 112;
const PAD_Y = 12;
const PLOT_H = VIEW_H - PAD_Y * 2;
const RAINBOW_GRADIENT =
  "linear-gradient(90deg, #ff3b30 0%, #ff9500 16.6%, #ffcc00 25%, #34c759 38%, #00c7be 50%, #007aff 66.6%, #af52de 83.3%, #ff3b30 100%)";

export function HueCurvesEditor({
  hueCurves,
  activeChannel,
  onActiveChannelChange,
  pickerActive,
  onTogglePicker,
  onChangeChannel,
  onResetChannel,
  onResetAll,
  onDragStateChange,
}: HueCurvesEditorProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [draftPoints, setDraftPoints] = useState<HueCurvePoint[] | null>(null);

  const draggingIdxRef = useRef<number | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const latestPointsRef = useRef<HueCurvePoint[]>([]);
  const pendingPointsRef = useRef<HueCurvePoint[] | null>(null);
  const rafRef = useRef<number | null>(null);

  const propPoints = useMemo(
    () => hueCurves[activeChannel] ?? [],
    [hueCurves, activeChannel]
  );
  const points = draftPoints ?? propPoints;

  useEffect(() => {
    if (draggingIdxRef.current === null && draftPoints === null) {
      latestPointsRef.current = propPoints;
    }
  }, [propPoints, draftPoints]);

  const cancelRaf = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pendingPointsRef.current = null;
  }, []);

  useEffect(() => cancelRaf, [cancelRaf]);

  const scheduleCommit = useCallback(
    (next: HueCurvePoint[]) => {
      latestPointsRef.current = next;
      pendingPointsRef.current = next;
      setDraftPoints(next);
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const pts = pendingPointsRef.current;
        pendingPointsRef.current = null;
        if (pts) {
          onChangeChannel(activeChannel, pts);
        }
      });
    },
    [activeChannel, onChangeChannel]
  );

  const activeTabMeta =
    CHANNEL_TABS.find((t) => t.id === activeChannel) ?? CHANNEL_TABS[0];

  const activeDirty = !isIdentityHueCurve(propPoints);
  const anyDirty =
    !isIdentityHueCurve(hueCurves.hueVsHue) ||
    !isIdentityHueCurve(hueCurves.hueVsSat) ||
    !isIdentityHueCurve(hueCurves.hueVsLum);

  // Build smooth SVG polyline path from 96-entry periodic LUT
  const curvePath = useMemo(() => {
    const lut = buildHueCurveLut(points, 96);
    const cmds: string[] = [];
    for (let i = 0; i <= 96; i++) {
      const idx = i % 96;
      const x = (i / 96) * VIEW_W;
      const y = PAD_Y + (0.5 - lut[idx] * 0.5) * PLOT_H;
      cmds.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return cmds.join(" ");
  }, [points]);

  const areaPath = useMemo(() => {
    const midY = PAD_Y + PLOT_H * 0.5;
    return `${curvePath} L${VIEW_W},${midY.toFixed(1)} L0,${midY.toFixed(1)} Z`;
  }, [curvePath]);

  const pointerToHV = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = clamp((clientX - rect.left) / rect.width, 0, 1);
    const nyPx = ((clientY - rect.top) / rect.height) * VIEW_H;
    const v = clamp(((0.5 - (nyPx - PAD_Y) / PLOT_H) * 2), -1, 1);
    return {
      h: Number(nx.toFixed(4)),
      v: Number(v.toFixed(4)),
    };
  };

  const finishDrag = useCallback(
    (el: SVGSVGElement | null, pointerId: number | null) => {
      if (draggingIdxRef.current === null) return;
      draggingIdxRef.current = null;
      pointerIdRef.current = null;
      setDraggingIdx(null);
      if (el && pointerId !== null) {
        try {
          if (el.hasPointerCapture(pointerId)) {
            el.releasePointerCapture(pointerId);
          }
        } catch {
          // ignore
        }
      }
      const pending = pendingPointsRef.current;
      cancelRaf();
      if (pending) {
        onChangeChannel(activeChannel, pending);
      }
      setDraftPoints(null);
      onDragStateChange?.(false);
    },
    [activeChannel, cancelRaf, onChangeChannel, onDragStateChange]
  );

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const hv = pointerToHV(e.clientX, e.clientY);
    if (!hv) return;

    // Check hit against existing points first
    const hitIdx = points.findIndex((p) => {
      const dx = (p.h - hv.h) * VIEW_W;
      const dy = (0.5 - p.v * 0.5) * PLOT_H - (0.5 - hv.v * 0.5) * PLOT_H;
      return Math.hypot(dx, dy) < 12;
    });

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pointerIdRef.current = e.pointerId;

    if (hitIdx >= 0) {
      if (e.detail >= 2) {
        // Double-click deletes the control point
        const next = points.filter((_, idx) => idx !== hitIdx);
        setSelectedIdx(null);
        latestPointsRef.current = next;
        onChangeChannel(activeChannel, next);
        return;
      }
      draggingIdxRef.current = hitIdx;
      setDraggingIdx(hitIdx);
      setSelectedIdx(hitIdx);
      onDragStateChange?.(true);
      latestPointsRef.current = points;
      return;
    }

    // Add a new control point right where clicked and start dragging it immediately
    const newPt: HueCurvePoint = { h: hv.h, v: hv.v };
    const next = [...points, newPt].sort((a, b) => a.h - b.h);
    const idx = next.findIndex((p) => p.h === newPt.h && p.v === newPt.v);
    draggingIdxRef.current = idx >= 0 ? idx : 0;
    setDraggingIdx(draggingIdxRef.current);
    setSelectedIdx(draggingIdxRef.current);
    onDragStateChange?.(true);
    scheduleCommit(next);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const idx = draggingIdxRef.current;
    if (idx === null || pointerIdRef.current !== e.pointerId) return;
    const hv = pointerToHV(e.clientX, e.clientY);
    if (!hv) return;

    const current = latestPointsRef.current;
    const prevPt = current[idx];
    if (!prevPt) return;

    // Hold Shift to lock hue strictly horizontally (vertical-only fine adjustment)
    const updated: HueCurvePoint = {
      h: e.shiftKey ? prevPt.h : hv.h,
      v: hv.v,
    };
    const next = current.map((p, i) => (i === idx ? updated : p));
    scheduleCommit(next);
  };

  const handleSvgPointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointerIdRef.current !== null && pointerIdRef.current !== e.pointerId) return;
    finishDrag(e.currentTarget, e.pointerId);
  };

  const activePoint =
    selectedIdx !== null && points[selectedIdx] ? points[selectedIdx] : null;

  return (
    <div className="space-y-2">
      {/* Compact channel tab switcher + eyedropper picker */}
      <div className="flex items-center gap-1">
        <div className="grid flex-1 grid-cols-3 gap-0.5 rounded-[7px] border border-white/[0.06] bg-[#0e0e10] p-0.5">
          {CHANNEL_TABS.map((tab) => {
            const active = tab.id === activeChannel;
            const dirty = !isIdentityHueCurve(hueCurves[tab.id]);
            return (
              <button
                key={tab.id}
                type="button"
                id={`hue-curve-tab-${tab.id}`}
                onClick={() => {
                  setSelectedIdx(null);
                  setDraftPoints(null);
                  onActiveChannelChange(tab.id);
                }}
                title={tab.label}
                className={`relative flex h-6 items-center justify-center gap-1 rounded-[5px] px-1 text-[10px] font-medium tracking-[-0.01em] whitespace-nowrap transition-colors ${
                  active
                    ? "bg-[#1f1f22] text-[#f5f5f5]"
                    : "text-[#737373] hover:text-[#d4d4d4]"
                }`}
              >
                <span>{tab.short}</span>
                {dirty && (
                  <span className="h-1 w-1 rounded-full bg-[#fc5f2b]" />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          id="btn-hue-curve-picker"
          onClick={onTogglePicker}
          aria-pressed={pickerActive}
          title="Cuentagotas: haz clic en un color de la foto para añadir su punto exacto"
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border transition-colors ${
            pickerActive
              ? "border-[#fc5f2b]/80 bg-[#fc5f2b]/18 text-[#fc5f2b]"
              : "border-white/[0.06] bg-[#1a1a1a] text-[#a3a3a3] hover:border-white/[0.2] hover:text-[#f5f5f5]"
          }`}
        >
          <Pipette className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>

      {/* Curve canvas with rainbow hue axis */}
      <div className="relative overflow-hidden rounded-[7.5px] border border-white/[0.06] bg-[#0e0e10]">
        {/* Subtle rainbow spectrum band along zero baseline */}
        <div
          className="pointer-events-none absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 opacity-85"
          style={{ background: RAINBOW_GRADIENT }}
        />

        <svg
          ref={svgRef}
          id="hue-curve-svg"
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerEnd}
          onPointerCancel={handleSvgPointerEnd}
          onLostPointerCapture={() =>
            finishDrag(svgRef.current, pointerIdRef.current)
          }
          className="relative z-10 block h-[112px] w-full touch-none cursor-crosshair select-none"
          aria-label={`Curva vectorial ${activeTabMeta.short}. Clic para añadir punto, arrastra para ajustar, doble clic para eliminar.`}
        >
          {/* Vertical reference lines (0°, 60°, 120°, 180°, 240°, 300°, 360°) */}
          {[1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6].map((f) => (
            <line
              key={f}
              x1={f * VIEW_W}
              y1={0}
              x2={f * VIEW_W}
              y2={VIEW_H}
              stroke="rgba(255,255,255,0.05)"
              strokeWidth={1}
            />
          ))}
          {/* Quarter horizontal guides */}
          <line
            x1={0}
            y1={PAD_Y + PLOT_H * 0.25}
            x2={VIEW_W}
            y2={PAD_Y + PLOT_H * 0.25}
            stroke="rgba(255,255,255,0.04)"
            strokeWidth={1}
            strokeDasharray="2 3"
          />
          <line
            x1={0}
            y1={PAD_Y + PLOT_H * 0.75}
            x2={VIEW_W}
            y2={PAD_Y + PLOT_H * 0.75}
            stroke="rgba(255,255,255,0.04)"
            strokeWidth={1}
            strokeDasharray="2 3"
          />

          {/* Subtle filled deviation from centerline */}
          <path d={areaPath} fill="rgba(252,95,43,0.12)" />

          {/* Main interpolated periodic curve */}
          <path
            d={curvePath}
            fill="none"
            stroke={activeDirty ? "#fc5f2b" : "rgba(244,244,245,0.8)"}
            strokeWidth={1.6}
          />

          {/* Control points */}
          {points.map((pt, idx) => {
            const cx = pt.h * VIEW_W;
            const cy = PAD_Y + (0.5 - pt.v * 0.5) * PLOT_H;
            const isSelected = idx === selectedIdx || idx === draggingIdx;
            const hueDeg = Math.round(pt.h * 360);
            return (
              <g key={`${idx}-${pt.h}`}>
                <line
                  x1={cx}
                  y1={PAD_Y + PLOT_H * 0.5}
                  x2={cx}
                  y2={cy}
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth={0.8}
                  strokeDasharray="2 2"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 5 : 4}
                  fill={`hsl(${hueDeg}, 85%, 56%)`}
                  stroke={isSelected ? "#ffffff" : "#121212"}
                  strokeWidth={1.5}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Footer readout + compact reset actions */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="truncate font-mono text-[10px] tracking-[-0.006em] tabular-nums text-[#737373]">
          {pickerActive ? (
            <span className="text-[#fc5f2b]">Haz clic en un color de la foto…</span>
          ) : activePoint ? (
            <>
              <span className="text-[#e5e5e5]">{Math.round(activePoint.h * 360)}°</span>
              {" · "}
              <span className="text-[#fc5f2b]">
                {activeTabMeta.formatDelta(activePoint.v)}
              </span>
            </>
          ) : (
            "Clic añade · doble clic borra"
          )}
        </span>

        <div className="flex shrink-0 items-center gap-1">
          {activeDirty && (
            <button
              type="button"
              id="btn-reset-active-hue-curve"
              onClick={() => {
                setSelectedIdx(null);
                setDraftPoints(null);
                onResetChannel(activeChannel);
              }}
              className="inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[10px] text-[#a3a3a3] hover:bg-white/[0.06] hover:text-[#fc5f2b]"
            >
              <RotateCcw className="h-2.5 w-2.5" strokeWidth={1.5} />
              <span>Curva</span>
            </button>
          )}
          {anyDirty && (
            <button
              type="button"
              id="btn-reset-all-hue-curves"
              onClick={() => {
                setSelectedIdx(null);
                setDraftPoints(null);
                onResetAll();
              }}
              className="inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[10px] text-[#737373] hover:bg-white/[0.06] hover:text-[#fc5f2b]"
            >
              Todo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
