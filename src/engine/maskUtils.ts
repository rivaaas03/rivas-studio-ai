import { BrushToolState, LayerMask } from "@/types/editor";
import { loadImageElement } from "@/lib/utils";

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
