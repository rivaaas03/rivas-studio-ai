import { BrushToolState, LayerMask } from "@/types/editor";
import { clamp, loadImageElement } from "@/lib/utils";

/**
 * Low-level grayscale mask utilities.
 * Masks are stored as opaque black-to-white PNGs so they are compact,
 * inspectable, and trivial to serialize inside JSON sidecar files.
 */
export async function applyBrushDabToMask(
  mask: LayerMask,
  normX: number,
  normY: number,
  brush: BrushToolState,
  aspectRatio: number
): Promise<LayerMask> {
  const width = mask.width || 256;
  const height = mask.height || Math.max(64, Math.round(width / Math.max(0.25, aspectRatio)));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return mask;

  // Base fill: if mask had no dataUrl yet, start full white for erase or black for paint
  if (mask.dataUrl) {
    try {
      const img = await loadImageElement(mask.dataUrl);
      ctx.drawImage(img, 0, 0, width, height);
    } catch {
      ctx.fillStyle = brush.mode === "erase" ? "#ffffff" : "#000000";
      ctx.fillRect(0, 0, width, height);
    }
  } else {
    ctx.fillStyle = brush.mode === "erase" ? "#ffffff" : "#000000";
    ctx.fillRect(0, 0, width, height);
  }

  const cx = normX * width;
  const cy = normY * height;
  const radius = Math.max(2, (brush.size * Math.min(width, height)) / 2);
  const innerRadius = radius * Math.min(0.95, Math.max(0, brush.hardness / 100));
  const strength = Math.min(1, Math.max(0.05, brush.strength / 100));
  const rgb = brush.mode === "paint" ? "255,255,255" : "0,0,0";

  const gradient = ctx.createRadialGradient(cx, cy, innerRadius, cx, cy, radius);
  gradient.addColorStop(0, `rgba(${rgb}, ${strength})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  return {
    ...mask,
    width,
    height,
    enabled: true,
    source: "brush",
    dataUrl: canvas.toDataURL("image/png"),
    revision: mask.revision + 1,
  };
}

export const MASK_PAINTED_PIXEL_THRESHOLD = 16;
export const MASK_MIN_PAINTED_PIXELS = 12;

/**
 * Counts how many pixels in a grayscale mask canvas exceed the painted threshold.
 */
export function countPaintedMaskPixels(
  canvas: HTMLCanvasElement,
  threshold = MASK_PAINTED_PIXEL_THRESHOLD
): number {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || canvas.width <= 0 || canvas.height <= 0) return 0;
  try {
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > threshold) count++;
    }
    return count;
  } catch {
    return 0;
  }
}

/**
 * Checks whether a serialized mask PNG dataUrl actually contains painted pixels
 * above the minimum threshold (empty strings and all-black masks return false).
 */
export async function hasPaintedMaskPixels(
  dataUrl: string | undefined | null,
  threshold = MASK_PAINTED_PIXEL_THRESHOLD,
  minPixels = MASK_MIN_PAINTED_PIXELS
): Promise<boolean> {
  if (!dataUrl) return false;
  try {
    const img = await loadImageElement(dataUrl);
    const w = Math.min(256, Math.max(16, img.naturalWidth || img.width || 128));
    const h = Math.min(256, Math.max(16, img.naturalHeight || img.height || 128));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, w, h);
    return countPaintedMaskPixels(canvas, threshold) >= minPixels;
  } catch {
    return false;
  }
}

/**
 * Draws a continuous interpolated brush stroke segment directly onto a grayscale mask canvas.
 * Uses normalized [0..1] coordinates so painting matches zoomed/panned/HiDPI viewports exactly.
 */
export function drawBrushSegmentOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fromNormX: number,
  fromNormY: number,
  toNormX: number,
  toNormY: number,
  brush: BrushToolState,
  modeOverride?: "paint" | "erase"
): void {
  const mode = modeOverride ?? brush.mode;
  const x0 = fromNormX * width;
  const y0 = fromNormY * height;
  const x1 = toNormX * width;
  const y1 = toNormY * height;

  const radius = Math.max(2, (brush.size * Math.min(width, height)) / 2);
  const innerRadius = radius * Math.min(0.95, Math.max(0, brush.hardness / 100));
  const strength = Math.min(1, Math.max(0.08, brush.strength / 100));
  const rgb = mode === "paint" ? "255,255,255" : "0,0,0";

  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const step = Math.max(1, radius * 0.25);
  const steps = Math.max(1, Math.ceil(dist / step));

  // Per-dab alpha calibrated slightly softer on dense interpolated drags so strokes feel silky
  const dabAlpha = steps > 1 ? Math.min(1, strength * 0.72) : strength;

  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 1 : i / steps;
    const cx = x0 + dx * t;
    const cy = y0 + dy * t;
    const grad = ctx.createRadialGradient(cx, cy, innerRadius, cx, cy, radius);
    grad.addColorStop(0, `rgba(${rgb}, ${dabAlpha})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

export async function invertMask(mask: LayerMask): Promise<LayerMask> {
  const width = mask.width || 256;
  const height = mask.height || 320;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return mask;

  if (mask.dataUrl) {
    try {
      const img = await loadImageElement(mask.dataUrl);
      ctx.drawImage(img, 0, 0, width, height);
    } catch {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 255 - data[i];
    data[i] = lum;
    data[i + 1] = lum;
    data[i + 2] = lum;
    data[i + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);

  return {
    ...mask,
    enabled: true,
    dataUrl: canvas.toDataURL("image/png"),
    revision: mask.revision + 1,
  };
}

export function fillMask(mask: LayerMask, value: "white" | "black"): LayerMask {
  const width = mask.width || 256;
  const height = mask.height || 320;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = value === "white" ? "#ffffff" : "#000000";
    ctx.fillRect(0, 0, width, height);
  }
  return {
    ...mask,
    enabled: true,
    source: "brush",
    dataUrl: canvas.toDataURL("image/png"),
    revision: mask.revision + 1,
  };
}

/**
 * Applies non-destructive morphological expand/contract (-100..100) and
 * Gaussian feathering (0..100) directly to a grayscale mask canvas.
 */
export function refineGrayscaleMaskCanvas(
  sourceCanvas: HTMLCanvasElement,
  feather = 0,
  expand = 0
): HTMLCanvasElement {
  const hasFeather = feather > 0.5;
  const hasExpand = Math.abs(expand) > 0.5;
  if (!hasFeather && !hasExpand) return sourceCanvas;

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const minDim = Math.min(w, h);

  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d", { willReadFrequently: true });
  if (!ctx) return sourceCanvas;

  // Step 1: Spread mask slightly for smooth morphological expand/contract
  const spreadPx = hasExpand ? Math.max(1.2, (Math.abs(expand) / 100) * (minDim * 0.022)) : 0;
  const featherPx = hasFeather ? Math.max(0.8, (feather / 100) * (minDim * 0.028)) : 0;
  const totalBlur = spreadPx + featherPx;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, w, h);
  if (totalBlur > 0.1) {
    ctx.filter = `blur(${totalBlur.toFixed(2)}px)`;
  }
  ctx.drawImage(sourceCanvas, 0, 0);
  ctx.filter = "none";

  // Step 2: Threshold/remapping for true dilation (expand > 0) or erosion (expand < 0)
  if (hasExpand) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const shift = (expand / 100) * 0.42; // negative raises threshold (shrink), positive lowers (expand)
    const center = 0.5 - shift;
    const softness = hasFeather ? 0.24 + (feather / 100) * 0.36 : 0.14;
    const low = center - softness;
    const high = center + softness;
    const invSpan = 1 / Math.max(0.05, high - low);

    for (let i = 0; i < d.length; i += 4) {
      const v = d[i] / 255;
      const mapped = clamp((v - low) * invSpan, 0, 1);
      // Smoothstep curve for crisp yet natural anti-aliased edge
      const smooth = mapped * mapped * (3 - 2 * mapped);
      const byte = Math.round(smooth * 255);
      d[i] = byte;
      d[i + 1] = byte;
      d[i + 2] = byte;
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return out;
}
