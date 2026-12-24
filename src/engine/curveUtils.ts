import { CurvePoint, CurvesParams } from "@/types/editor";
import { clamp } from "@/lib/utils";

export function createIdentityCurve(): CurvePoint[] {
  return [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ];
}

export function createDefaultCurves(): CurvesParams {
  return {
    luma: createIdentityCurve(),
    rgb: createIdentityCurve(),
    r: createIdentityCurve(),
    g: createIdentityCurve(),
    b: createIdentityCurve(),
  };
}

export function sortCurvePoints(points: CurvePoint[]): CurvePoint[] {
  const cleaned = points
    .map((p) => ({
      x: clamp(p.x, 0, 1),
      y: clamp(p.y, 0, 1),
    }))
    .sort((a, b) => a.x - b.x);

  if (cleaned.length < 2) {
    return createIdentityCurve();
  }

  // Ensure endpoints remain pinned nicely at valid monotonic bounds
  const deduped: CurvePoint[] = [];
  for (const pt of cleaned) {
    const prev = deduped[deduped.length - 1];
    if (!prev || pt.x - prev.x > 0.004) {
      deduped.push(pt);
    }
  }
  if (deduped.length < 2) return createIdentityCurve();
  return deduped;
}

export function isIdentityCurve(points: CurvePoint[]): boolean {
  if (!points || points.length === 0) return true;
  if (points.length === 2) {
    return (
      Math.abs(points[0].x - 0) < 0.004 &&
      Math.abs(points[0].y - 0) < 0.004 &&
      Math.abs(points[1].x - 1) < 0.004 &&
      Math.abs(points[1].y - 1) < 0.004
    );
  }
  return points.every((p) => Math.abs(p.y - p.x) < 0.005);
}

/**
 * Evaluates a monotone cubic Hermite spline (Fritsch-Carlson method)
 * through sorted control points. Eliminates overshoot artifacts so
 * tone curves behave like Capture One / Photoshop.
 */
export function buildCurveEvaluator(points: CurvePoint[]): (x: number) => number {
  const pts = sortCurvePoints(points);
  const n = pts.length;
  if (n === 2) {
    const [{ x: x0, y: y0 }, { x: x1, y: y1 }] = pts;
    const dx = x1 - x0 || 1;
    return (x: number) => {
      if (x <= x0) return clamp(y0, 0, 1);
      if (x >= x1) return clamp(y1, 0, 1);
      return clamp(y0 + ((x - x0) / dx) * (y1 - y0), 0, 1);
    };
  }

  const dx = new Array<number>(n - 1);
  const dy = new Array<number>(n - 1);
  const m = new Array<number>(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(1e-5, pts[i + 1].x - pts[i].x);
    dy[i] = pts[i + 1].y - pts[i].y;
    m[i] = dy[i] / dx[i];
  }

  const tangents = new Array<number>(n).fill(0);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (m[i - 1] + m[i]) * 0.5;
    }
  }

  // Enforce strict monotonicity to avoid unnatural solarization rings
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(m[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m[i];
      const b = tangents[i + 1] / m[i];
      const s = a * a + b * b;
      if (s > 9) {
        const tau = 3 / Math.sqrt(s);
        tangents[i] = tau * a * m[i];
        tangents[i + 1] = tau * b * m[i];
      }
    }
  }

  return (x: number) => {
    const cx = clamp(x, 0, 1);
    if (cx <= pts[0].x) return clamp(pts[0].y, 0, 1);
    if (cx >= pts[n - 1].x) return clamp(pts[n - 1].y, 0, 1);

    // Find segment
    let seg = 0;
    for (let i = 0; i < n - 1; i++) {
      if (cx >= pts[i].x && cx <= pts[i + 1].x) {
        seg = i;
        break;
      }
    }
    const h = dx[seg];
    const t = (cx - pts[seg].x) / h;
    const t2 = t * t;
    const t3 = t2 * t;

    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    const y =
      h00 * pts[seg].y +
      h10 * h * tangents[seg] +
      h01 * pts[seg + 1].y +
      h11 * h * tangents[seg + 1];

    return clamp(y, 0, 1);
  };
}

/** Builds a fast 256-entry uint8 lookup table from spline control points */
export function buildCurveLut(points: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  const evalFn = buildCurveEvaluator(points);
  for (let i = 0; i < 256; i++) {
    lut[i] = Math.round(evalFn(i / 255) * 255);
  }
  return lut;
}
