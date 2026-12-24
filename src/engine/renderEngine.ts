import {
  DevelopParams,
  EditorLayer,
  HistogramData,
  PhotoAsset,
  ZoneParamsMap,
} from "@/types/editor";
import {
  BLEND_MODE_COMPOSITE,
  hasDevelopAdjustments,
  hasZoneAdjustments,
} from "./defaults";
import { getSamplePortraitAnchors } from "./segmentationEngine";
import { clamp, loadImageElement } from "@/lib/utils";

const maskAlphaCache = new Map<string, { revision: number; canvas: HTMLCanvasElement }>();
const imageCache = new Map<string, HTMLImageElement>();

async function getCachedImage(src: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }
  const img = await loadImageElement(src);
  imageCache.set(src, img);
  if (imageCache.size > 24) {
    const firstKey = imageCache.keys().next().value;
    if (firstKey) imageCache.delete(firstKey);
  }
  return img;
}

/**
 * Converts a grayscale PNG mask (white = keep, black = hide) into an alpha-channel
 * canvas compatible with Canvas 2D `destination-in` compositing.
 */
async function getMaskAlphaCanvas(
  layerId: string,
  revision: number,
  dataUrl: string,
  width: number,
  height: number
): Promise<HTMLCanvasElement | null> {
  if (!dataUrl) return null;
  const cacheKey = `${layerId}_${width}x${height}`;
  const cached = maskAlphaCache.get(cacheKey);
  if (cached && cached.revision === revision) {
    return cached.canvas;
  }

  let img: HTMLImageElement;
  try {
    img = await loadImageElement(dataUrl);
  } catch {
    return null;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = d[i]; // grayscale mask R=G=B
    d[i] = 255;
    d[i + 1] = 255;
    d[i + 2] = 255;
    d[i + 3] = lum;
  }
  ctx.putImageData(imageData, 0, 0);

  maskAlphaCache.set(cacheKey, { revision, canvas });
  if (maskAlphaCache.size > 48) {
    const firstKey = maskAlphaCache.keys().next().value;
    if (firstKey) maskAlphaCache.delete(firstKey);
  }
  return canvas;
}

function createBlurredCopy(
  source: HTMLCanvasElement,
  blurPx: number
): HTMLCanvasElement {
  const blurred = document.createElement("canvas");
  blurred.width = source.width;
  blurred.height = source.height;
  const bctx = blurred.getContext("2d");
  if (bctx) {
    bctx.filter = `blur(${blurPx.toFixed(2)}px)`;
    bctx.drawImage(source, 0, 0);
    bctx.filter = "none";
  }
  return blurred;
}

function applyDevelopToPixels(data: Uint8ClampedArray, develop: DevelopParams): void {
  const expMult = Math.pow(2, develop.exposure);
  const contrastFactor =
    develop.contrast >= 0
      ? 1 + (develop.contrast / 100) * 1.15
      : 1 + (develop.contrast / 100) * 0.65;
  const hi = develop.highlights / 100;
  const sh = develop.shadows / 100;
  const temp = develop.temperature / 100;
  const sat = 1 + develop.saturation / 100;

  const rTemp = 1 + temp * 0.22;
  const gTemp = 1 + temp * 0.03;
  const bTemp = 1 - temp * 0.24;

  for (let i = 0; i < data.length; i += 4) {
    let r = (data[i] / 255) * expMult;
    let g = (data[i + 1] / 255) * expMult;
    let b = (data[i + 2] / 255) * expMult;

    // Soft shoulder roll-off when boosting exposure
    if (develop.exposure > 0) {
      r = r / (1 + 0.12 * Math.max(0, r - 0.65));
      g = g / (1 + 0.12 * Math.max(0, g - 0.65));
      b = b / (1 + 0.12 * Math.max(0, b - 0.65));
    }

    // Luma for tonal masks
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    // Shadows recovery / deepening
    if (Math.abs(sh) > 0.001) {
      const shadowWeight = Math.pow(clamp(1 - luma, 0, 1), 1.9);
      const lift = sh * 0.36 * shadowWeight;
      r += lift;
      g += lift;
      b += lift;
    }

    // Highlights recovery / boost
    if (Math.abs(hi) > 0.001) {
      const hiWeight = Math.pow(clamp((luma - 0.25) / 0.75, 0, 1), 1.6);
      const shift = hi * 0.34 * hiWeight;
      r += shift;
      g += shift;
      b += shift;
    }

    // Temperature
    r *= rTemp;
    g *= gTemp;
    b *= bTemp;

    // Contrast pivoted around mid-grey
    if (Math.abs(develop.contrast) > 0.1) {
      r = (r - 0.5) * contrastFactor + 0.5;
      g = (g - 0.5) * contrastFactor + 0.5;
      b = (b - 0.5) * contrastFactor + 0.5;
    }

    // Saturation
    if (Math.abs(develop.saturation) > 0.1) {
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = l + (r - l) * sat;
      g = l + (g - l) * sat;
      b = l + (b - l) * sat;
    }

    data[i] = clamp(Math.round(r * 255), 0, 255);
    data[i + 1] = clamp(Math.round(g * 255), 0, 255);
    data[i + 2] = clamp(Math.round(b * 255), 0, 255);
  }
}

function applyZonesToCanvas(
  layerCanvas: HTMLCanvasElement,
  zones: ZoneParamsMap,
  sampleKey?: "editorial-01" | "headshot-02" | "lookbook-03"
): void {
  const ctx = layerCanvas.getContext("2d");
  if (!ctx) return;
  const w = layerCanvas.width;
  const h = layerCanvas.height;
  const minDim = Math.min(w, h);

  // 1. Skin Zone — frequency-separation-inspired smoothing, even tone, shine control
  if (hasZoneAdjustments(zones, "skin")) {
    const { smoothing, evenTone, shineControl } = zones.skin;
    let blurData: Uint8ClampedArray | null = null;
    if (smoothing > 0.1) {
      const radius = Math.max(1.2, (smoothing / 100) * (minDim * 0.011));
      const blurred = createBlurredCopy(layerCanvas, radius);
      blurData = blurred.getContext("2d")?.getImageData(0, 0, w, h).data ?? null;
    }

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const smoothAmt = (smoothing / 100) * 0.85;
    const evenAmt = (evenTone / 100) * 0.45;
    const shineAmt = (shineControl / 100) * 0.48;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      // Bilateral-style edge preservation so facial contours stay crisp
      if (blurData && smoothAmt > 0) {
        const br = blurData[i];
        const bg = blurData[i + 1];
        const bb = blurData[i + 2];
        const diff = (Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb)) / 3;
        const edgePreserve = Math.exp(-(diff * diff) / (2 * 26 * 26));
        const blend = smoothAmt * edgePreserve;
        r = r + (br - r) * blend;
        g = g + (bg - g) * blend;
        b = b + (bb - b) * blend;
      }

      // Even tone: harmonize redness/yellow spikes toward balanced studio warmth
      if (evenAmt > 0) {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const targetR = luma * 1.1;
        const targetG = luma * 0.96;
        const targetB = luma * 0.84;
        r = r + (targetR - r) * evenAmt;
        g = g + (targetG - g) * evenAmt;
        b = b + (targetB - b) * evenAmt;
      }

      // Specular shine suppression on forehead/nose bridge
      if (shineAmt > 0) {
        const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        if (luma > 0.62) {
          const factor = 1 - shineAmt * Math.pow((luma - 0.62) / 0.38, 1.35) * 0.55;
          r *= factor;
          g *= factor;
          b *= factor;
        }
      }

      d[i] = clamp(Math.round(r), 0, 255);
      d[i + 1] = clamp(Math.round(g), 0, 255);
      d[i + 2] = clamp(Math.round(b), 0, 255);
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // 2. Eyes Zone — brighten iris/sclera, reduce redness, studio catchlights
  if (hasZoneAdjustments(zones, "eyes")) {
    const { brighten, reduceRedness, catchlight } = zones.eyes;
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const brightAmt = brighten / 100;
    const redAmt = reduceRedness / 100;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (brightAmt > 0) {
        const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        const boost = 1 + brightAmt * (0.28 + 0.38 * Math.pow(luma, 0.8));
        r *= boost;
        g *= boost;
        b *= boost;
        // Subtle crispness around iris midtones
        const mid = (r + g + b) / 3;
        r = mid + (r - mid) * (1 + brightAmt * 0.25);
        g = mid + (g - mid) * (1 + brightAmt * 0.25);
        b = mid + (b - mid) * (1 + brightAmt * 0.25);
      }

      if (redAmt > 0) {
        const excessRed = Math.max(0, r - Math.max(g, b));
        r -= excessRed * redAmt * 0.65;
        g += excessRed * redAmt * 0.14;
        b += excessRed * redAmt * 0.2;
      }

      d[i] = clamp(Math.round(r), 0, 255);
      d[i + 1] = clamp(Math.round(g), 0, 255);
      d[i + 2] = clamp(Math.round(b), 0, 255);
    }
    ctx.putImageData(imgData, 0, 0);

    if (catchlight > 0.1) {
      const geo = getSamplePortraitAnchors(sampleKey);
      const strength = (catchlight / 100) * 0.78;
      [geo.leftEye, geo.rightEye].forEach((eye) => {
        const cx = (eye.cx + eye.rx * 0.14) * w;
        const cy = (eye.cy - eye.ry * 0.18) * h;
        const r = Math.max(1.5, eye.ry * h * 0.26);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, `rgba(255,255,255,${strength})`);
        grad.addColorStop(0.45, `rgba(255,250,242,${strength * 0.5})`);
        grad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  // 3. Clothing Zone — soften fabric wrinkles, lint suppression, tone shift
  if (hasZoneAdjustments(zones, "clothing")) {
    const { softenWrinkles, removeLint, toneShift } = zones.clothing;
    let blurData: Uint8ClampedArray | null = null;
    if (softenWrinkles > 0.1 || removeLint > 0.1) {
      const radius = Math.max(
        1.5,
        ((softenWrinkles * 0.8 + removeLint * 0.4) / 100) * (minDim * 0.015)
      );
      const blurred = createBlurredCopy(layerCanvas, radius);
      blurData = blurred.getContext("2d")?.getImageData(0, 0, w, h).data ?? null;
    }

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const wrinkleAmt = (softenWrinkles / 100) * 0.78;
    const lintAmt = removeLint / 100;
    const shift = toneShift / 100;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (blurData && wrinkleAmt > 0) {
        const br = blurData[i];
        const bg = blurData[i + 1];
        const bb = blurData[i + 2];
        const diff = (Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb)) / 3;
        const preserve = Math.exp(-(diff * diff) / (2 * 34 * 34));
        const blend = wrinkleAmt * preserve;
        r = r + (br - r) * blend;
        g = g + (bg - g) * blend;
        b = b + (bb - b) * blend;
      }

      if (blurData && lintAmt > 0) {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const bLuma = 0.299 * blurData[i] + 0.587 * blurData[i + 1] + 0.114 * blurData[i + 2];
        // Isolated bright dust/lint speck relative to surrounding weave
        if (luma - bLuma > 24) {
          const blend = clamp(lintAmt * 0.92, 0, 1);
          r = r + (blurData[i] - r) * blend;
          g = g + (blurData[i + 1] - g) * blend;
          b = b + (blurData[i + 2] - b) * blend;
        }
      }

      if (Math.abs(shift) > 0.001) {
        // Subtle garment warmth / cool slate shift
        r *= 1 + shift * 0.18;
        g *= 1 + shift * 0.04;
        b *= 1 - shift * 0.18;
      }

      d[i] = clamp(Math.round(r), 0, 255);
      d[i + 1] = clamp(Math.round(g), 0, 255);
      d[i + 2] = clamp(Math.round(b), 0, 255);
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // 4. Background Zone — distraction clean, bokeh blur, edge vignette
  if (hasZoneAdjustments(zones, "background")) {
    const { cleanDistractions, blur, vignette } = zones.background;

    if (cleanDistractions > 0.1 || blur > 0.1) {
      const blurRadius =
        (blur / 100) * (minDim * 0.032) +
        (cleanDistractions / 100) * (minDim * 0.014);
      const blurred = createBlurredCopy(layerCanvas, Math.max(0.8, blurRadius));
      ctx.save();
      ctx.globalAlpha = clamp(
        Math.max(blur / 100, (cleanDistractions / 100) * 0.85),
        0,
        1
      );
      ctx.drawImage(blurred, 0, 0);
      ctx.restore();

      if (cleanDistractions > 0.1) {
        // Gentle tonal leveling to calm distracting highlights on backdrop
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        const amt = (cleanDistractions / 100) * 0.28;
        for (let i = 0; i < d.length; i += 4) {
          const luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          d[i] = clamp(Math.round(d[i] + (luma * 0.92 - d[i]) * amt), 0, 255);
          d[i + 1] = clamp(Math.round(d[i + 1] + (luma * 0.92 - d[i + 1]) * amt), 0, 255);
          d[i + 2] = clamp(Math.round(d[i + 2] + (luma * 0.92 - d[i + 2]) * amt), 0, 255);
        }
        ctx.putImageData(imgData, 0, 0);
      }
    }

    if (vignette > 0.1) {
      const vAmt = (vignette / 100) * 0.78;
      const cx = w * 0.5;
      const cy = h * 0.42;
      const innerR = minDim * 0.24;
      const outerR = Math.hypot(w * 0.62, h * 0.62);
      const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, `rgba(8,8,10,${vAmt})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  }
}

export interface RenderResultOptions {
  /** Max longest edge for interactive preview. Pass 0 or undefined for full resolution. */
  maxEdge?: number;
  /** Whether to draw ruby-red mask overlays for layers with overlayVisible */
  showMaskOverlays?: boolean;
  /** Force skipping all layers (renders pure untouched original) */
  bypassAllLayers?: boolean;
}

/**
 * Renders a photo non-destructively by compositing its ordered layer stack
 * bottom-to-top onto `outputCanvas`.
 */
export async function renderPhotoToCanvas(
  photo: PhotoAsset,
  outputCanvas: HTMLCanvasElement,
  options?: RenderResultOptions
): Promise<{ width: number; height: number; layersApplied: number }> {
  const img = await getCachedImage(photo.src);
  const natW = img.naturalWidth || photo.width || 1200;
  const natH = img.naturalHeight || photo.height || 1600;
  const maxEdge = options?.maxEdge ?? 0;
  const scale = maxEdge > 0 && Math.max(natW, natH) > maxEdge ? maxEdge / Math.max(natW, natH) : 1;
  const targetW = Math.max(1, Math.round(natW * scale));
  const targetH = Math.max(1, Math.round(natH * scale));

  if (outputCanvas.width !== targetW || outputCanvas.height !== targetH) {
    outputCanvas.width = targetW;
    outputCanvas.height = targetH;
  }

  const ctx = outputCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return { width: targetW, height: targetH, layersApplied: 0 };
  }

  // Draw untouched base image
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let layersApplied = 0;

  if (!options?.bypassAllLayers) {
    const workCanvas = document.createElement("canvas");
    workCanvas.width = targetW;
    workCanvas.height = targetH;
    const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });

    // Iterate bottom-to-top (z-order: index 0 is closest to base image)
    for (const layer of photo.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;

      const needsDevelop = hasDevelopAdjustments(layer.develop);
      const needsZones = hasZoneAdjustments(layer.zoneParams);
      if (!needsDevelop && !needsZones) continue;
      if (!workCtx) continue;

      // Start each layer from current composited stack state for realistic stacking
      workCtx.globalCompositeOperation = "source-over";
      workCtx.globalAlpha = 1;
      workCtx.clearRect(0, 0, targetW, targetH);
      workCtx.drawImage(outputCanvas, 0, 0, targetW, targetH);

      if (needsDevelop) {
        const imgData = workCtx.getImageData(0, 0, targetW, targetH);
        applyDevelopToPixels(imgData.data, layer.develop);
        workCtx.putImageData(imgData, 0, 0);
      }

      if (needsZones) {
        applyZonesToCanvas(workCanvas, layer.zoneParams, photo.sampleKey);
      }

      // Clip layer output using its grayscale mask if enabled
      if (layer.mask.enabled && layer.mask.dataUrl) {
        const alphaMask = await getMaskAlphaCanvas(
          layer.id,
          layer.mask.revision,
          layer.mask.dataUrl,
          targetW,
          targetH
        );
        if (alphaMask) {
          workCtx.save();
          workCtx.globalCompositeOperation = "destination-in";
          workCtx.drawImage(alphaMask, 0, 0, targetW, targetH);
          workCtx.restore();
        }
      }

      // Composite layer onto output respecting opacity and blend mode
      ctx.save();
      ctx.globalAlpha = clamp(layer.opacity / 100, 0, 1);
      ctx.globalCompositeOperation = BLEND_MODE_COMPOSITE[layer.blendMode];
      ctx.drawImage(workCanvas, 0, 0, targetW, targetH);
      ctx.restore();

      layersApplied += 1;
    }
  }

  // Ruby-red Quick Mask preview overlays (Capture One / Photoshop style)
  if (options?.showMaskOverlays) {
    const overlayLayers = photo.layers.filter((l) => l.mask.overlayVisible);
    if (overlayLayers.length > 0) {
      const tintCanvas = document.createElement("canvas");
      tintCanvas.width = targetW;
      tintCanvas.height = targetH;
      const tctx = tintCanvas.getContext("2d");

      for (const layer of overlayLayers) {
        if (!tctx) continue;
        tctx.clearRect(0, 0, targetW, targetH);
        if (layer.mask.dataUrl) {
          const alphaMask = await getMaskAlphaCanvas(
            layer.id,
            layer.mask.revision,
            layer.mask.dataUrl,
            targetW,
            targetH
          );
          if (!alphaMask) continue;
          tctx.fillStyle = "rgba(224, 62, 62, 0.56)";
          tctx.fillRect(0, 0, targetW, targetH);
          tctx.globalCompositeOperation = "destination-in";
          tctx.drawImage(alphaMask, 0, 0, targetW, targetH);
          tctx.globalCompositeOperation = "source-over";
        } else {
          // Empty unsegmented mask -> show faint border tint only
          continue;
        }
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.drawImage(tintCanvas, 0, 0, targetW, targetH);
        ctx.restore();
      }
    }
  }

  return { width: targetW, height: targetH, layersApplied };
}

/**
 * Computes normalized RGB + luminance histogram bins directly from a canvas.
 */
export function computeHistogram(canvas: HTMLCanvasElement, bins = 96): HistogramData {
  const rBins = new Array<number>(bins).fill(0);
  const gBins = new Array<number>(bins).fill(0);
  const bBins = new Array<number>(bins).fill(0);
  const lBins = new Array<number>(bins).fill(0);

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) {
    return { r: rBins, g: gBins, b: bBins, luma: lBins };
  }

  const w = canvas.width;
  const h = canvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;
  // Stride pixels for fast interactive readout
  const stride = Math.max(1, Math.floor((w * h) / 28000)) * 4;
  let maxVal = 1;

  for (let i = 0; i < data.length; i += stride) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const l = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const ri = Math.min(bins - 1, Math.floor((r / 256) * bins));
    const gi = Math.min(bins - 1, Math.floor((g / 256) * bins));
    const bi = Math.min(bins - 1, Math.floor((b / 256) * bins));
    const li = Math.min(bins - 1, Math.floor((l / 256) * bins));
    rBins[ri] += 1;
    gBins[gi] += 1;
    bBins[bi] += 1;
    lBins[li] += 1;
    if (rBins[ri] > maxVal) maxVal = rBins[ri];
    if (gBins[gi] > maxVal) maxVal = gBins[gi];
    if (bBins[bi] > maxVal) maxVal = bBins[bi];
    if (lBins[li] > maxVal) maxVal = lBins[li];
  }

  return {
    r: rBins.map((v) => v / maxVal),
    g: gBins.map((v) => v / maxVal),
    b: bBins.map((v) => v / maxVal),
    luma: lBins.map((v) => v / maxVal),
  };
}

export async function exportRenderedPhoto(
  photo: PhotoAsset,
  format: "image/jpeg" | "image/png" | "image/webp",
  quality: number
): Promise<string> {
  const exportCanvas = document.createElement("canvas");
  await renderPhotoToCanvas(photo, exportCanvas, {
    maxEdge: 0, // Full resolution
    showMaskOverlays: false,
    bypassAllLayers: false,
  });
  return exportCanvas.toDataURL(format, quality);
}

export function clearRenderCaches(): void {
  maskAlphaCache.clear();
  imageCache.clear();
}

export type LayerListHelper = EditorLayer[];
