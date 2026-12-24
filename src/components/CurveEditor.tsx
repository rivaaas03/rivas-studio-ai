"use client";

import React, { useMemo, useRef, useState } from "react";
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
    stroke: "#c6a87c",
    histFill: "rgba(198, 168, 124, 0.16)",
    activeBg: "bg-[#c6a87c]/20 text-[#d6be99] border-[#c6a87c]/60",
  },
  {
    id: "rgb",
    label: "RGB",
    stroke: "#efece6",
    histFill: "rgba(239, 236, 230, 0.14)",
    activeBg: "bg-[#efece6]/15 text-[#efece6] border-[#efece6]/40",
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
  const [channel, setChannel] = useState<CurveChannel>("rgb");
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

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

    // Hit-test existing control points first
    const hitIdx = points.findIndex(
      (p) => Math.hypot(p.x - x, p.y - y) < 0.065
    );
    if (hitIdx >= 0) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraggingIdx(hitIdx);
      setSelectedIdx(hitIdx);
      return;
    }

    // Add a new control point
    const next = sortCurvePoints([...points, { x, y }]);
    const createdIdx = next.findIndex((p) => Math.abs(p.x - x) < 0.008 && Math.abs(p.y - y) < 0.008);
    onChangeChannel(channel, next);
    e.currentTarget.setPointerCapture(e.pointerId);
    const idx = createdIdx >= 0 ? createdIdx : null;
    setDraggingIdx(idx);
    setSelectedIdx(idx);
  };

  const handlePointerMoveSvg = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null) return;
    const { x, y } = toNormalized(e.clientX, e.clientY);
    const next = points.map((p) => ({ ...p }));
    const lastIdx = next.length - 1;
    if (draggingIdx === 0) {
      // Pin black point slightly left of next point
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
    onChangeChannel(channel, next);
  };

  const handlePointerUpSvg = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx !== null) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore release error
      }
      setDraggingIdx(null);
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
        <div className="flex items-center gap-1">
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
                className={`relative flex h-6 items-center gap-1 rounded-[2px] border px-2 font-mono text-[10px] font-semibold transition-colors ${
                  isActive
                    ? c.activeBg
                    : "border-[#272521] bg-[#1b1b1f] text-[#8e8b84] hover:border-[#3c3934] hover:text-[#efece6]"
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
            className="flex h-6 items-center gap-1 rounded-[2px] border border-[#272521] bg-[#1b1b1f] px-1.5 text-[9.5px] text-[#a6a299] hover:border-[#3c3934] hover:text-[#efece6] disabled:opacity-35"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>{activeMeta.label}</span>
          </button>
          {anyModified && (
            <button
              type="button"
              onClick={() => {
                onResetAll();
                setSelectedIdx(null);
              }}
              title="Restablecer todas las curvas"
              className="rounded-[2px] border border-[#272521] bg-[#1b1b1f] px-1.5 py-1 text-[9.5px] text-[#c6a87c] hover:border-[#c6a87c]/50"
            >
              Todo
            </button>
          )}
        </div>
      </div>

      {/* Interactive Spline Graph */}
      <div className="relative overflow-hidden rounded-[2px] border border-[#272521] bg-[#0a0a0b]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW} ${VIEW}`}
          tabIndex={0}
          aria-label={`Editor de curva canal ${activeMeta.label}`}
          onPointerDown={handlePointerDownSvg}
          onPointerMove={handlePointerMoveSvg}
          onPointerUp={handlePointerUpSvg}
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
          {/* 4x4 tonal grid */}
          {[0.25, 0.5, 0.75].map((f) => (
            <React.Fragment key={f}>
              <line
                x1={f * VIEW}
                y1={0}
                x2={f * VIEW}
                y2={VIEW}
                stroke="rgba(239,236,230,0.07)"
                strokeWidth={1}
              />
              <line
                x1={0}
                y1={f * VIEW}
                x2={VIEW}
                y2={f * VIEW}
                stroke="rgba(239,236,230,0.07)"
                strokeWidth={1}
              />
            </React.Fragment>
          ))}

          {/* Live channel histogram */}
          {histPath && <path d={histPath} fill={activeMeta.histFill} />}

          {/* Diagonal identity reference line */}
          <line
            x1={0}
            y1={VIEW}
            x2={VIEW}
            y2={0}
            stroke="rgba(239,236,230,0.18)"
            strokeWidth={1}
            strokeDasharray="3 3"
          />

          {/* Smooth cubic Hermite spline path */}
          <path
            d={curvePath}
            fill="none"
            stroke={activeMeta.stroke}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Draggable control nodes */}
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
                r={isSel ? 5.2 : 4}
                fill={isSel ? activeMeta.stroke : "#0a0a0b"}
                stroke={activeMeta.stroke}
                strokeWidth={1.8}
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

      {/* Numeric IN / OUT readout & quick hint */}
      <div className="flex items-center justify-between text-[10px] text-[#8e8b84]">
        <span className="truncate">
          {activePoint ? "Doble clic o Supr borra punto" : "Clic añade punto"}
        </span>
        <span className="font-mono tabular-nums text-[#efece6]">
          {activePoint
            ? `IN ${Math.round(activePoint.x * 255)} · OUT ${Math.round(
                activePoint.y * 255
              )}`
            : `${points.length} pts`}
        </span>
      </div>
    </div>
  );
}
