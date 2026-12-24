"use client";

import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  CurveChannel,
  CurvePoint,
  CurvesParams,
  HistogramData,
} from "@/types/editor";
import {
  buildCurveEvaluator,
  createIdentityCurve,
  isIdentityCurve,
  sortCurvePoints,
} from "@/engine/curveUtils";
import { clamp } from "@/lib/utils";
import { StudioInteractionContext } from "./PrecisionSlider";

interface CurveEditorProps {
  curves: CurvesParams;
  histogram: HistogramData | null;
  onChangeChannel: (channel: CurveChannel, points: CurvePoint[]) => void;
  onResetAll: () => void;
}

const CHANNELS: {
  id: CurveChannel;
  label: string;
  stroke: string;
  histFill: string;
  activeBg: string;
}[] = [
  {
    id: "luma",
    label: "Luma",
    stroke: "#fc5f2b",
    histFill: "rgba(252, 95, 43, 0.14)",
    activeBg: "bg-[#fc5f2b]/14 text-[#fc5f2b] border-[#fc5f2b]/50",
  },
  {
    id: "rgb",
    label: "RGB",
    stroke: "#f4f4f5",
    histFill: "rgba(244, 244, 245, 0.12)",
    activeBg: "bg-white/[0.1] text-[#f4f4f5] border-white/[0.24]",
  },
  {
    id: "r",
    label: "R",
    stroke: "#df5f5f",
    histFill: "rgba(223, 95, 95, 0.18)",
    activeBg: "bg-[#df5f5f]/20 text-[#f2a2a2] border-[#df5f5f]/50",
  },
  {
    id: "g",
    label: "G",
    stroke: "#5ec285",
    histFill: "rgba(94, 194, 133, 0.18)",
    activeBg: "bg-[#5ec285]/20 text-[#a5e2bc] border-[#5ec285]/50",
  },
  {
    id: "b",
    label: "B",
    stroke: "#6198e6",
    histFill: "rgba(97, 152, 230, 0.18)",
    activeBg: "bg-[#6198e6]/20 text-[#adc9f2] border-[#6198e6]/50",
  },
];

const VIEW = 200;

export function CurveEditor({
  curves,
  histogram,
  onChangeChannel,
  onResetAll,
}: CurveEditorProps) {
  const notifyDrag = useContext(StudioInteractionContext);
  const [channel, setChannel] = useState<CurveChannel>("rgb");
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingPointsRef = useRef<CurvePoint[] | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const activeMeta = CHANNELS.find((c) => c.id === channel) ?? CHANNELS[1];
  const points = useMemo(
    () => sortCurvePoints(curves[channel] ?? createIdentityCurve()),
    [curves, channel]
  );

  // Build SVG path from monotone spline evaluator
  const curvePath = useMemo(() => {
    const evalFn = buildCurveEvaluator(points);
    const steps = 64;
    let d = "";
    for (let i = 0; i <= steps; i++) {
      const x = i / steps;
      const y = evalFn(x);
      const sx = x * VIEW;
      const sy = (1 - y) * VIEW;
      d += `${i === 0 ? "M" : "L"}${sx.toFixed(1)},${sy.toFixed(1)} `;
    }
    return d.trim();
  }, [points]);

  // Background histogram polygon path for selected channel
  const histPath = useMemo(() => {
    if (!histogram) return "";
    const values =
      channel === "rgb" || channel === "luma"
        ? histogram.luma
        : channel === "r"
          ? histogram.r
          : channel === "g"
            ? histogram.g
            : histogram.b;
    if (!values || values.length === 0) return "";
    let d = `M0,${VIEW} `;
    for (let i = 0; i < values.length; i++) {
      const x = (i / (values.length - 1)) * VIEW;
      const y = VIEW - Math.min(1, Math.pow(values[i], 0.72)) * (VIEW - 10);
      d += `L${x.toFixed(1)},${y.toFixed(1)} `;
    }
    d += `L${VIEW},${VIEW} Z`;
    return d;
  }, [histogram, channel]);

  const toNormalized = (clientX: number, clientY: number) => {
    const el = svgRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: clamp((clientX - rect.left) / rect.width, 0, 1),
      y: clamp(1 - (clientY - rect.top) / rect.height, 0, 1),
    };
  };

  const handlePointerDownSvg = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const { x, y } = toNormalized(e.clientX, e.clientY);

    const hitIdx = points.findIndex(
      (p) => Math.hypot(p.x - x, p.y - y) < 0.065
    );
    if (hitIdx >= 0) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraggingIdx(hitIdx);
      setSelectedIdx(hitIdx);
      notifyDrag?.(true);
      return;
    }

    const next = sortCurvePoints([...points, { x, y }]);
    const createdIdx = next.findIndex((p) => Math.abs(p.x - x) < 0.008 && Math.abs(p.y - y) < 0.008);
    onChangeChannel(channel, next);
    e.currentTarget.setPointerCapture(e.pointerId);
    const idx = createdIdx >= 0 ? createdIdx : null;
    setDraggingIdx(idx);
    setSelectedIdx(idx);
    notifyDrag?.(true);
  };

  const handlePointerMoveSvg = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null) return;
    const { x, y } = toNormalized(e.clientX, e.clientY);
    const next = points.map((p) => ({ ...p }));
    const lastIdx = next.length - 1;
    if (draggingIdx === 0) {
      next[0] = {
        x: clamp(x, 0, Math.max(0, next[1].x - 0.03)),
        y,
      };
    } else if (draggingIdx === lastIdx) {
      next[lastIdx] = {
        x: clamp(x, Math.min(1, next[lastIdx - 1].x + 0.03), 1),
        y,
      };
    } else {
      const minX = next[draggingIdx - 1].x + 0.025;
      const maxX = next[draggingIdx + 1].x - 0.025;
      next[draggingIdx] = {
        x: clamp(x, minX, maxX),
        y,
      };
    }
    pendingPointsRef.current = next;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const pts = pendingPointsRef.current;
      pendingPointsRef.current = null;
      if (pts) onChangeChannel(channel, pts);
    });
  };

  const handlePointerUpSvg = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx !== null) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const finalPts = pendingPointsRef.current;
      pendingPointsRef.current = null;
      if (finalPts) onChangeChannel(channel, finalPts);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore release error
      }
      setDraggingIdx(null);
      notifyDrag?.(false);
    }
  };

  const removePointAt = (idx: number) => {
    if (idx <= 0 || idx >= points.length - 1 || points.length <= 2) return;
    const next = points.filter((_, i) => i !== idx);
    onChangeChannel(channel, next);
    setSelectedIdx(null);
    setDraggingIdx(null);
  };

  const activePoint =
    selectedIdx !== null && points[selectedIdx] ? points[selectedIdx] : null;
  const channelModified = !isIdentityCurve(points);
  const anyModified = CHANNELS.some((c) => !isIdentityCurve(curves[c.id]));

  return (
    <div className="space-y-2">
      {/* Channel selector bar */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5">
          {CHANNELS.map((c) => {
            const isActive = channel === c.id;
            const modified = !isIdentityCurve(curves[c.id]);
            return (
              <button
                key={c.id}
                type="button"
                id={`curve-channel-${c.id}`}
                onClick={() => {
                  setChannel(c.id);
                  setSelectedIdx(null);
                }}
                className={`relative flex h-6 items-center gap-1 rounded-[7.5px] border px-2 font-mono text-[11px] font-normal tracking-[-0.006em] transition-colors ${
                  isActive
                    ? c.activeBg
                    : "border-transparent bg-transparent text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
                }`}
              >
                <span>{c.label}</span>
                {modified && (
                  <span
                    className="h-1 w-1 rounded-full"
                    style={{ backgroundColor: c.stroke }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!channelModified}
            onClick={() => {
              onChangeChannel(channel, createIdentityCurve());
              setSelectedIdx(null);
            }}
            title={`Restablecer canal ${activeMeta.label}`}
            className="flex h-6 items-center gap-1 rounded-[7.5px] px-1.5 text-[10.5px] text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f4f4f5] disabled:opacity-30"
          >
            <RotateCcw className="h-2.5 w-2.5" />
          </button>
          {anyModified && (
            <button
              type="button"
              onClick={() => {
                onResetAll();
                setSelectedIdx(null);
              }}
              title="Restablecer todas las curvas"
              className="rounded-[7.5px] px-1.5 py-0.5 text-[10.5px] text-[#fc5f2b] hover:bg-white/[0.06]"
            >
              Todo
            </button>
          )}
        </div>
      </div>

      {/* Interactive Spline Graph */}
      <div className="relative overflow-hidden rounded-[7.5px] border border-white/[0.08] bg-[#111113]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW} ${VIEW}`}
          tabIndex={0}
          aria-label={`Editor de curva canal ${activeMeta.label}`}
          onPointerDown={handlePointerDownSvg}
          onPointerMove={handlePointerMoveSvg}
          onPointerUp={handlePointerUpSvg}
          onPointerCancel={handlePointerUpSvg}
          onLostPointerCapture={handlePointerUpSvg}
          onKeyDown={(e) => {
            if (
              (e.key === "Delete" || e.key === "Backspace") &&
              selectedIdx !== null
            ) {
              e.preventDefault();
              removePointAt(selectedIdx);
            }
          }}
          className="block aspect-square w-full touch-none cursor-crosshair select-none outline-none"
        >
          {[0.25, 0.5, 0.75].map((f) => (
            <React.Fragment key={f}>
              <line
                x1={f * VIEW}
                y1={0}
                x2={f * VIEW}
                y2={VIEW}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth={0.8}
              />
              <line
                x1={0}
                y1={f * VIEW}
                x2={VIEW}
                y2={f * VIEW}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth={0.8}
              />
            </React.Fragment>
          ))}

          {histPath && <path d={histPath} fill={activeMeta.histFill} />}

          <line
            x1={0}
            y1={VIEW}
            x2={VIEW}
            y2={0}
            stroke="rgba(255,255,255,0.16)"
            strokeWidth={0.9}
            strokeDasharray="3 3"
          />

          <path
            d={curvePath}
            fill="none"
            stroke={activeMeta.stroke}
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {points.map((pt, idx) => {
            const cx = pt.x * VIEW;
            const cy = (1 - pt.y) * VIEW;
            const isSel = selectedIdx === idx;
            const isEnd = idx === 0 || idx === points.length - 1;
            return (
              <circle
                key={`${idx}-${pt.x.toFixed(3)}`}
                cx={cx}
                cy={cy}
                r={isSel ? 4.6 : 3.6}
                fill={isSel ? activeMeta.stroke : "#111113"}
                stroke={activeMeta.stroke}
                strokeWidth={1.5}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (!isEnd) removePointAt(idx);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isEnd) removePointAt(idx);
                }}
                className="cursor-grab active:cursor-grabbing"
              />
            );
          })}
        </svg>
      </div>

      {/* Numeric IN / OUT readout */}
      <div className="flex items-center justify-between font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums text-[#71717a]">
        <span className="truncate">
          {activePoint ? "Supr / doble clic" : `${points.length} nodos`}
        </span>
        <span className="text-[#a1a1aa]">
          {activePoint
            ? `${Math.round(activePoint.x * 255)} → ${Math.round(activePoint.y * 255)}`
            : activeMeta.label}
        </span>
      </div>
    </div>
  );
}
