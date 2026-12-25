import { HueCurvePoint, HueCurvesParams } from "@/types/editor";
import { clamp } from "@/lib/utils";

export function createDefaultHueCurves(): HueCurvesParams {
  return {
    hueVsHue: [],
    hueVsSat: [],
    hueVsLum: [],
  };
}

function sanitizePoints(points?: HueCurvePoint[]): HueCurvePoint[] {
  if (!Array.isArray(points) || points.length === 0) return [];
  const cleaned: HueCurvePoint[] = [];
  for (const pt of points) {
    if (!pt || typeof pt.h !== "number" || typeof pt.v !== "number") continue;
    if (!Number.isFinite(pt.h) || !Number.isFinite(pt.v)) continue;
    const h = ((pt.h % 1) + 1) % 1;
    const v = clamp(pt.v, -1, 1);
    cleaned.push({
      h: Number(h.toFixed(4)),
      v: Number(v.toFixed(4)),
    });
  }
  cleaned.sort((a, b) => a.h - b.h);
  return cleaned;
}

export function cloneHueCurves(hc?: Partial<HueCurvesParams>): HueCurvesParams {
  return {
    hueVsHue: sanitizePoints(hc?.hueVsHue),
    hueVsSat: sanitizePoints(hc?.hueVsSat),
    hueVsLum: sanitizePoints(hc?.hueVsLum),
  };
}

export function isIdentityHueCurve(points?: HueCurvePoint[]): boolean {
  if (!points || points.length === 0) return true;
  return points.every((p) => Math.abs(p.v) <= 0.004);
}

export function hasHueCurvesAdjustments(hc?: HueCurvesParams): boolean {
  if (!hc) return false;
  return (
    !isIdentityHueCurve(hc.hueVsHue) ||
    !isIdentityHueCurve(hc.hueVsSat) ||
    !isIdentityHueCurve(hc.hueVsLum)
  );
}

/**
 * Evaluates a periodic hue curve at normalized hue `h` in [0, 1] using smooth
 * cosine interpolation across the circular 0° / 360° seam (DaVinci Resolve style).
 */
export function evaluateHueCurve(points: HueCurvePoint[], hNorm: number): number {
  if (!points || points.length === 0) return 0;
  const h = ((hNorm % 1) + 1) % 1;

  if (points.length === 1) {
    const p = points[0];
    let dist = Math.abs(h - p.h);
    if (dist > 0.5) dist = 1 - dist;
    // Soft bell influence ~±60° around a single anchor point
    const influence = 0.16;
    if (dist >= influence) return 0;
    const t = dist / influence;
    return p.v * (0.5 + 0.5 * Math.cos(t * Math.PI));
  }

  const sorted = [...points].sort((a, b) => a.h - b.h);
  const n = sorted.length;

  // Locate surrounding pair with circular wrap-around
  let left = sorted[n - 1];
  let right = sorted[0];
  let leftH = left.h - 1;
  let rightH = right.h;

  if (h >= sorted[n - 1].h) {
    left = sorted[n - 1];
    right = sorted[0];
    leftH = left.h;
    rightH = right.h + 1;
  } else {
    for (let i = 0; i < n - 1; i++) {
      if (h >= sorted[i].h && h <= sorted[i + 1].h) {
        left = sorted[i];
        right = sorted[i + 1];
        leftH = left.h;
        rightH = right.h;
        break;
      }
    }
  }

  const span = rightH - leftH;
  if (span <= 0.0001) return left.v;
  const t = clamp((h - leftH) / span, 0, 1);
  // Cosine ease gives smooth zero-slope tangents at every control point (no harsh kinks)
  const ease = (1 - Math.cos(t * Math.PI)) * 0.5;
  return left.v + (right.v - left.v) * ease;
}

/**
 * Builds a 256-entry Float32Array LUT encoding relative deltas in [-1, +1]
 * across the full 0..360° hue wheel for fast CPU or GPU texture upload.
 */
export function buildHueCurveLut(points: HueCurvePoint[], size = 256): Float32Array {
  const lut = new Float32Array(size);
  if (isIdentityHueCurve(points)) return lut;
  const sorted = [...points].sort((a, b) => a.h - b.h);
  for (let i = 0; i < size; i++) {
    lut[i] = clamp(evaluateHueCurve(sorted, i / size), -1, 1);
  }
  return lut;
}

/**
 * Converts RGB bytes (0..255) to normalized HSL hue [0..1], saturation [0..1], lightness [0..1].
 */
export function rgbToHslNorm(
  rByte: number,
  gByte: number,
  bByte: number
): { h: number; s: number; l: number } {
  const r = clamp(rByte / 255, 0, 1);
  const g = clamp(gByte / 255, 0, 1);
  const b = clamp(bByte / 255, 0, 1);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) * 0.5;

  if (delta < 0.00001) {
    return { h: 0, s: 0, l };
  }

  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h = 0;
  if (max === r) {
    h = ((g - b) / delta + (g < b ? 6 : 0)) / 6;
  } else if (max === g) {
    h = ((b - r) / delta + 2) / 6;
  } else {
    h = ((r - g) / delta + 4) / 6;
  }
  return { h: ((h % 1) + 1) % 1, s: clamp(s, 0, 1), l: clamp(l, 0, 1) };
}

/**
 * Adds a control point at `hNorm` (preserving current curve height unless near an existing anchor).
 * Returns the updated sorted array and index of the active point.
 */
export function addHueCurvePoint(
  points: HueCurvePoint[],
  hNorm: number,
  valueOverride?: number
): { points: HueCurvePoint[]; activeIndex: number } {
  const h = Number((((hNorm % 1) + 1) % 1).toFixed(4));
  const sorted = [...points].sort((a, b) => a.h - b.h);

  const nearbyIdx = sorted.findIndex((p) => {
    let d = Math.abs(p.h - h);
    if (d > 0.5) d = 1 - d;
    return d < 0.022;
  });

  if (nearbyIdx >= 0) {
    if (typeof valueOverride === "number") {
      sorted[nearbyIdx] = {
        ...sorted[nearbyIdx],
        v: Number(clamp(valueOverride, -1, 1).toFixed(4)),
      };
    }
    return { points: sorted, activeIndex: nearbyIdx };
  }

  const v =
    typeof valueOverride === "number"
      ? clamp(valueOverride, -1, 1)
      : evaluateHueCurve(sorted, h);
  const nextPt: HueCurvePoint = { h, v: Number(v.toFixed(4)) };
  const next = [...sorted, nextPt].sort((a, b) => a.h - b.h);
  const activeIndex = next.findIndex((p) => p.h === nextPt.h && p.v === nextPt.v);
  return { points: next, activeIndex: activeIndex >= 0 ? activeIndex : 0 };
}

/**
 * Packs Hue vs Hue (R), Hue vs Sat (G), and Hue vs Lum (B) LUTs into a 256×1 RGBA Uint8Array
 * where 0..255 maps linearly to -1..+1 (128 = neutral 0).
 */
export function packHueCurvesTextureData(hc: HueCurvesParams): Uint8Array {
  const data = new Uint8Array(256 * 4);
  const hLut = buildHueCurveLut(hc.hueVsHue, 256);
  const sLut = buildHueCurveLut(hc.hueVsSat, 256);
  const lLut = buildHueCurveLut(hc.hueVsLum, 256);
  for (let i = 0; i < 256; i++) {
    const o = i * 4;
    data[o] = Math.round(clamp((hLut[i] * 0.5 + 0.5) * 255, 0, 255));
    data[o + 1] = Math.round(clamp((sLut[i] * 0.5 + 0.5) * 255, 0, 255));
    data[o + 2] = Math.round(clamp((lLut[i] * 0.5 + 0.5) * 255, 0, 255));
    data[o + 3] = 255;
  }
  return data;
}
