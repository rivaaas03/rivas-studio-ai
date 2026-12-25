import {
  ColorEditorParams,
  ColorWheelsParams,
  CurvesParams,
  DetailParams,
  DevelopParams,
  EditorLayer,
  EffectsParams,
  HistogramData,
  HueCurvesParams,
  PhotoAsset,
  ZoneParamsMap,
} from "@/types/editor";
import {
  BLEND_MODE_COMPOSITE,
  COLOR_RANGE_META,
  hasColorEditorAdjustments,
  hasColorWheelsAdjustments,
  hasCurvesAdjustments,
  hasDetailAdjustments,
  hasDevelopAdjustments,
  hasEffectsAdjustments,
  hasZoneAdjustments,
} from "./defaults";
import { wheelValueToChromaOffset } from "./colorWheelUtils";
import { buildCurveLut, isIdentityCurve } from "./curveUtils";
import {
  buildHueCurveLut,
  hasHueCurvesAdjustments,
  isIdentityHueCurve,
} from "./hueCurveUtils";
import { refineGrayscaleMaskCanvas } from "./maskUtils";
import { getSamplePortraitAnchors } from "./segmentationEngine";
import {
  disposeWebGLColorPipeline,
  runWebGLColorPass,
} from "./webglColorPipeline";
import {
  computeHistogramInWorker,
  refineMaskInWorker,
} from "./studioWorkerClient";
import {
  OrientedImageSource,
  clamp,
  getSrgb2dContext,
  loadImageElement,
  loadOrientedImageSource,
} from "@/lib/utils";

type CachedCanvasSurface = HTMLCanvasElement | OffscreenCanvas;

function createCachedSurface(width: number, height: number): CachedCanvasSurface {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

function releaseSurface(surface: CachedCanvasSurface): void {
  try {
    surface.width = 0;
    surface.height = 0;
  } catch {
    // Ignore detached surface errors
  }
}

const maskAlphaCache = new Map<
  string,
  { layerId: string; key: string; canvas: CachedCanvasSurface }
>();
const maskImageCache = new Map<string, HTMLImageElement>();
const imageCache = new Map<string, OrientedImageSource>();
const proxySourceCache = new Map<
  string,
  { src: string; width: number; height: number; surface: CachedCanvasSurface }
>();

function isImageSourceReady(entry: OrientedImageSource): boolean {
  if (entry.isBitmap) {
    return entry.width > 0 && entry.height > 0;
  }
  const img = entry.source as HTMLImageElement;
  return img.complete && img.naturalWidth > 0;
}

async function getCachedImage(src: string): Promise<OrientedImageSource> {
  const existing = imageCache.get(src);
  if (existing && isImageSourceReady(existing)) {
    // Touch key to approximate LRU order
    imageCache.delete(src);
    imageCache.set(src, existing);
    return existing;
  }
  if (existing) {
    existing.close();
    imageCache.delete(src);
  }
  const oriented = await loadOrientedImageSource(src);
  imageCache.set(src, oriented);
  if (imageCache.size > 10) {
    const firstKey = imageCache.keys().next().value;
    if (firstKey) {
      imageCache.get(firstKey)?.close();
      imageCache.delete(firstKey);
    }
  }
  return oriented;
}

/** Silently warms up an adjacent photo (prev/next) into the bounded ImageBitmap cache. */
export function prefetchPhotoImage(src: string): void {
  if (!src || imageCache.has(src)) return;
  void getCachedImage(src).catch(() => {
    // Best-effort prefetch; ignore failures
  });
}

/**
 * Warms both the decoded ImageBitmap and the ~1600px interactive proxy surface
 * for neighboring filmstrip photos so arrow-key switching and first drag are instant.
 */
export function prefetchPhotoWithProxy(src: string, maxEdge = 1600): void {
  if (!src) return;
  void getCachedImage(src)
    .then((oriented) => {
      const natW = oriented.width;
      const natH = oriented.height;
      if (natW <= 0 || natH <= 0) return;
      const scale = maxEdge > 0 && Math.max(natW, natH) > maxEdge ? maxEdge / Math.max(natW, natH) : 1;
      const targetW = Math.max(1, Math.round(natW * scale));
      const targetH = Math.max(1, Math.round(natH * scale));
      getOrBuildProxySource(src, oriented.source, targetW, targetH, maxEdge);
    })
    .catch(() => {
      // Best-effort prefetch; ignore failures
    });
}

async function getCachedMaskImage(dataUrl: string): Promise<HTMLImageElement> {
  const existing = maskImageCache.get(dataUrl);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    maskImageCache.delete(dataUrl);
    maskImageCache.set(dataUrl, existing);
    return existing;
  }
  const img = await loadImageElement(dataUrl);
  maskImageCache.set(dataUrl, img);
  if (maskImageCache.size > 24) {
    const firstKey = maskImageCache.keys().next().value;
    if (firstKey) maskImageCache.delete(firstKey);
  }
  return img;
}

/**
 * Returns a pre-downscaled offscreen proxy buffer (<= maxEdge, up to 1600px) for interactive drags
 * so every frame blits an already-resized image instead of resampling the full original.
 */
function getOrBuildProxySource(
  src: string,
  source: CanvasImageSource,
  targetW: number,
  targetH: number,
  maxEdge: number
): CanvasImageSource {
  if (maxEdge <= 0 || maxEdge > 1600) return source;
  const key = `${src.length}:${src.slice(0, 64)}:${maxEdge}`;
  const cached = proxySourceCache.get(key);
  if (cached && cached.width === targetW && cached.height === targetH) {
    return cached.surface;
  }
  if (cached) {
    releaseSurface(cached.surface);
  }
  const surface = createCachedSurface(targetW, targetH);
  const pctx = getSrgb2dContext(surface, false);
  if (!pctx) return source;
  pctx.clearRect(0, 0, targetW, targetH);
  pctx.drawImage(source, 0, 0, targetW, targetH);

  proxySourceCache.set(key, { src, width: targetW, height: targetH, surface });
  if (proxySourceCache.size > 5) {
    const firstKey = proxySourceCache.keys().next().value;
    if (firstKey) {
      const old = proxySourceCache.get(firstKey);
      if (old) releaseSurface(old.surface);
      proxySourceCache.delete(firstKey);
    }
  }
  return surface;
}

/**
 * Converts a grayscale PNG mask (white = keep, black = hide) into an alpha-channel
 * offscreen buffer cached by revision, feather, expansion, and target dimensions.
 * Heavy Gaussian feather & morphological expand/contract execute in the Web Worker.
 */
async function getMaskAlphaCanvas(
  layerId: string,
  revision: number,
  dataUrl: string,
  width: number,
  height: number,
  feather = 0,
  expand = 0
): Promise<CachedCanvasSurface | null> {
  if (!dataUrl) return null;
  // Soft grayscale masks refine crisply at <=384px in the worker and scale smoothly on composite
  const maxMaskSide = 384;
  const maxDim = Math.max(width, height);
  const mw = maxDim > maxMaskSide ? Math.max(1, Math.round((width / maxDim) * maxMaskSide)) : width;
  const mh = maxDim > maxMaskSide ? Math.max(1, Math.round((height / maxDim) * maxMaskSide)) : height;

  const cacheKey = `${layerId}_${mw}x${mh}`;
  const stateKey = `${revision}_f${Math.round(feather)}_e${Math.round(expand)}_len${dataUrl.length}`;
  const cached = maskAlphaCache.get(cacheKey);
  if (cached && cached.key === stateKey) {
    return cached.canvas;
  }

  let img: HTMLImageElement;
  try {
    img = await getCachedMaskImage(dataUrl);
  } catch {
    return null;
  }

  const baseCanvas = document.createElement("canvas");
  baseCanvas.width = mw;
  baseCanvas.height = mh;
  const bctx = baseCanvas.getContext("2d", { willReadFrequently: true });
  if (!bctx) return null;
  bctx.drawImage(img, 0, 0, mw, mh);

  // Offload feather/expand/alpha conversion to background Web Worker when available
  const rawImgData = bctx.getImageData(0, 0, mw, mh);
  const workerOut = await refineMaskInWorker(rawImgData.data, mw, mh, feather, expand);

  let finalData: ImageData;
  if (workerOut) {
    const outArray = new Uint8ClampedArray(workerOut.length);
    outArray.set(workerOut);
    finalData = new ImageData(outArray, mw, mh);
  } else {
    const refined = refineGrayscaleMaskCanvas(baseCanvas, feather, expand);
    const ctx = refined.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    finalData = ctx.getImageData(0, 0, mw, mh);
    const d = finalData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = d[i];
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = lum;
    }
  }

  // Store final processed mask in OffscreenCanvas when available for zero DOM overhead
  const cachedSurface = createCachedSurface(mw, mh);
  const sctx = cachedSurface.getContext("2d") as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (sctx) {
    sctx.putImageData(finalData, 0, 0);
  } else {
    const fallback = document.createElement("canvas");
    fallback.width = mw;
    fallback.height = mh;
    fallback.getContext("2d")?.putImageData(finalData, 0, 0);
    const prev = maskAlphaCache.get(cacheKey);
    if (prev) releaseSurface(prev.canvas);
    maskAlphaCache.set(cacheKey, { layerId, key: stateKey, canvas: fallback });
    return fallback;
  }

  const prev = maskAlphaCache.get(cacheKey);
  if (prev) releaseSurface(prev.canvas);
  maskAlphaCache.set(cacheKey, { layerId, key: stateKey, canvas: cachedSurface });
  if (maskAlphaCache.size > 24) {
    const firstKey = maskAlphaCache.keys().next().value;
    if (firstKey) {
      const old = maskAlphaCache.get(firstKey);
      if (old) releaseSurface(old.canvas);
      maskAlphaCache.delete(firstKey);
    }
  }
  return cachedSurface;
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

// ------------------------------------------------------------------
// 1. Pre-calculated 256-entry LUTs for Develop & Color
// ------------------------------------------------------------------
const developLutCache = new Map<
  string,
  {
    expLut: Float32Array;
    toneDeltaLut: Float32Array;
    hasToneDelta: boolean;
    rLut: Uint8Array;
    gLut: Uint8Array;
    bLut: Uint8Array;
    canUsePureChannelLuts: boolean;
  }
>();

function getDevelopLuts(develop: DevelopParams) {
  const key = [
    develop.exposure.toFixed(3),
    develop.contrast.toFixed(2),
    develop.highlights.toFixed(2),
    develop.shadows.toFixed(2),
    (develop.whites ?? 0).toFixed(2),
    (develop.blacks ?? 0).toFixed(2),
    develop.temperature.toFixed(2),
    (develop.tint ?? 0).toFixed(2),
    (develop.vibrance ?? 0).toFixed(2),
    develop.saturation.toFixed(2),
  ].join("|");
  const hit = developLutCache.get(key);
  if (hit) return hit;

  const expMult = Math.pow(2, develop.exposure);
  const expPos = develop.exposure > 0;
  const contrastFactor =
    develop.contrast >= 0
      ? 1 + (develop.contrast / 100) * 1.15
      : 1 + (develop.contrast / 100) * 0.65;
  const hi = develop.highlights / 100;
  const sh = develop.shadows / 100;
  const whites = (develop.whites ?? 0) / 100;
  const blacks = (develop.blacks ?? 0) / 100;
  const temp = develop.temperature / 100;
  const tint = (develop.tint ?? 0) / 100;
  const rTemp = 1 + temp * 0.22 + tint * 0.08;
  const gTemp = 1 + temp * 0.03 - tint * 0.16;
  const bTemp = 1 - temp * 0.24 + tint * 0.08;
  const hasToneDelta =
    Math.abs(sh) > 0.001 ||
    Math.abs(hi) > 0.001 ||
    Math.abs(blacks) > 0.001 ||
    Math.abs(whites) > 0.001;
  const hasContrast = Math.abs(develop.contrast) > 0.1;

  const expLut = new Float32Array(256);
  const toneDeltaLut = new Float32Array(256);
  const rLut = new Uint8Array(256);
  const gLut = new Uint8Array(256);
  const bLut = new Uint8Array(256);

  for (let i = 0; i < 256; i++) {
    let e = (i / 255) * expMult;
    if (expPos) {
      e = e / (1 + 0.12 * Math.max(0, e - 0.65));
    }
    expLut[i] = e;

    const luma = i / 255;
    let delta = 0;
    if (Math.abs(sh) > 0.001) {
      delta += sh * 0.36 * Math.pow(clamp(1 - luma, 0, 1), 1.9);
    }
    if (Math.abs(hi) > 0.001) {
      delta += hi * 0.34 * Math.pow(clamp((luma - 0.25) / 0.75, 0, 1), 1.6);
    }
    if (Math.abs(blacks) > 0.001) {
      delta += blacks * 0.28 * (1 - smoothstep(0.0, 0.38, luma));
    }
    if (Math.abs(whites) > 0.001) {
      delta += whites * 0.32 * smoothstep(0.55, 1.0, luma);
    }
    toneDeltaLut[i] = delta;

    // Combined Exposure + Tone + WB + Contrast LUT for fast single-lookup path
    let rr = (e + delta) * rTemp;
    let gg = (e + delta) * gTemp;
    let bb = (e + delta) * bTemp;
    if (hasContrast) {
      rr = (rr - 0.5) * contrastFactor + 0.5;
      gg = (gg - 0.5) * contrastFactor + 0.5;
      bb = (bb - 0.5) * contrastFactor + 0.5;
    }
    rLut[i] = clamp(Math.round(rr * 255), 0, 255);
    gLut[i] = clamp(Math.round(gg * 255), 0, 255);
    bLut[i] = clamp(Math.round(bb * 255), 0, 255);
  }

  const canUsePureChannelLuts =
    !hasToneDelta &&
    Math.abs(develop.vibrance ?? 0) <= 0.1 &&
    Math.abs(develop.saturation) <= 0.1;

  const entry = {
    expLut,
    toneDeltaLut,
    hasToneDelta,
    rLut,
    gLut,
    bLut,
    canUsePureChannelLuts,
  };
  developLutCache.set(key, entry);
  if (developLutCache.size > 32) {
    const first = developLutCache.keys().next().value;
    if (first) developLutCache.delete(first);
  }
  return entry;
}

function applyDevelopToPixels(data: Uint8ClampedArray, develop: DevelopParams): void {
  const luts = getDevelopLuts(develop);

  // Ultra-fast pure 256-entry LUT path (Exposure + Contrast + Temp/Tint)
  if (luts.canUsePureChannelLuts) {
    const { rLut, gLut, bLut } = luts;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = rLut[data[i]];
      data[i + 1] = gLut[data[i + 1]];
      data[i + 2] = bLut[data[i + 2]];
    }
    return;
  }

  const { expLut, toneDeltaLut, hasToneDelta } = luts;
  const contrastFactor =
    develop.contrast >= 0
      ? 1 + (develop.contrast / 100) * 1.15
      : 1 + (develop.contrast / 100) * 0.65;
  const hasContrast = Math.abs(develop.contrast) > 0.1;
  const temp = develop.temperature / 100;
  const tint = (develop.tint ?? 0) / 100;
  const rTemp = 1 + temp * 0.22 + tint * 0.08;
  const gTemp = 1 + temp * 0.03 - tint * 0.16;
  const bTemp = 1 - temp * 0.24 + tint * 0.08;
  const vibrance = (develop.vibrance ?? 0) / 100;
  const hasVibrance = Math.abs(vibrance) > 0.001;
  const hasSat = Math.abs(develop.saturation) > 0.1;
  const sat = 1 + develop.saturation / 100;

  for (let i = 0; i < data.length; i += 4) {
    let r = expLut[data[i]];
    let g = expLut[data[i + 1]];
    let b = expLut[data[i + 2]];

    if (hasToneDelta) {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const lIdx = luma <= 0 ? 0 : luma >= 1 ? 255 : (luma * 255 + 0.5) | 0;
      const delta = toneDeltaLut[lIdx];
      r += delta;
      g += delta;
      b += delta;
    }

    r *= rTemp;
    g *= gTemp;
    b *= bTemp;

    if (hasContrast) {
      r = (r - 0.5) * contrastFactor + 0.5;
      g = (g - 0.5) * contrastFactor + 0.5;
      b = (b - 0.5) * contrastFactor + 0.5;
    }

    if (hasVibrance) {
      const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
      const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
      const satEst = maxC - minC;
      const satClamped = satEst < 0 ? 0 : satEst > 1 ? 1 : satEst;
      const skinGuard = r > g && g > b && r - b < 0.55 ? 0.45 : 1.0;
      const vibFactor =
        vibrance >= 0
          ? 1 + vibrance * (1 - satClamped) * 0.85 * skinGuard
          : 1 + vibrance * (0.4 + 0.6 * satClamped) * 0.75;
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = l + (r - l) * vibFactor;
      g = l + (g - l) * vibFactor;
      b = l + (b - l) * vibFactor;
    }

    if (hasSat) {
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = l + (r - l) * sat;
      g = l + (g - l) * sat;
      b = l + (b - l) * sat;
    }

    data[i] = r <= 0 ? 0 : r >= 1 ? 255 : (r * 255 + 0.5) | 0;
    data[i + 1] = g <= 0 ? 0 : g >= 1 ? 255 : (g * 255 + 0.5) | 0;
    data[i + 2] = b <= 0 ? 0 : b >= 1 ? 255 : (b * 255 + 0.5) | 0;
  }
}

// ------------------------------------------------------------------
// 2. Curves (Cached monotone Spline 256-entry LUT for Luma, RGB, R, G, B)
// ------------------------------------------------------------------
const cachedCurveLuts = new Map<string, Uint8Array>();

function getCachedCurveLut2d(points: CurvesParams["rgb"]): Uint8Array {
  const key = JSON.stringify(points);
  const hit = cachedCurveLuts.get(key);
  if (hit) return hit;
  const lut = buildCurveLut(points);
  cachedCurveLuts.set(key, lut);
  if (cachedCurveLuts.size > 32) {
    const first = cachedCurveLuts.keys().next().value;
    if (first) cachedCurveLuts.delete(first);
  }
  return lut;
}

function applyCurvesToPixels(data: Uint8ClampedArray, curves: CurvesParams): void {
  const useLuma = Boolean(curves.luma) && !isIdentityCurve(curves.luma);
  const useRgb = !isIdentityCurve(curves.rgb);
  const useR = !isIdentityCurve(curves.r);
  const useG = !isIdentityCurve(curves.g);
  const useB = !isIdentityCurve(curves.b);
  if (!useLuma && !useRgb && !useR && !useG && !useB) return;

  const lutLuma = useLuma ? getCachedCurveLut2d(curves.luma) : null;
  const lutRgb = useRgb ? getCachedCurveLut2d(curves.rgb) : null;
  const lutR = useR ? getCachedCurveLut2d(curves.r) : null;
  const lutG = useG ? getCachedCurveLut2d(curves.g) : null;
  const lutB = useB ? getCachedCurveLut2d(curves.b) : null;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    if (lutLuma) {
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.5) | 0;
      const lumClamped = lum < 0 ? 0 : lum > 255 ? 255 : lum;
      const targetLum = lutLuma[lumClamped];
      if (lumClamped > 1) {
        const ratio = targetLum / lumClamped;
        r = clamp(Math.round(r * ratio), 0, 255);
        g = clamp(Math.round(g * ratio), 0, 255);
        b = clamp(Math.round(b * ratio), 0, 255);
      } else {
        const delta = targetLum - lumClamped;
        r = clamp(r + delta, 0, 255);
        g = clamp(g + delta, 0, 255);
        b = clamp(b + delta, 0, 255);
      }
    }

    if (lutRgb) {
      r = lutRgb[r];
      g = lutRgb[g];
      b = lutRgb[b];
    }
    if (lutR) r = lutR[r];
    if (lutG) g = lutG[g];
    if (lutB) b = lutB[b];

    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Applies a delta with gentle asymptotic toe/shoulder compression so deep
 * shadows and bright highlights roll off smoothly without hard clipping.
 */
function applySoftDelta(channel: number, delta: number): number {
  if (delta > 0) {
    return channel + delta * (1 - channel * 0.85);
  }
  if (delta < 0) {
    return channel + delta * (0.15 + channel * 0.85);
  }
  return channel;
}

// Precomputed 256-entry tonal weight LUTs for 3-Way Color Wheels (zero trig/smoothstep per pixel)
const CW_SH_WEIGHT = new Float32Array(256);
const CW_MID_WEIGHT = new Float32Array(256);
const CW_HI_WEIGHT = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const l = i / 255;
  CW_SH_WEIGHT[i] = 1 - smoothstep(0.0, 0.58, l);
  const s = Math.sin(l * Math.PI);
  CW_MID_WEIGHT[i] = s * s;
  CW_HI_WEIGHT[i] = smoothstep(0.42, 1.0, l);
}

// ------------------------------------------------------------------
// 2b. 3-Way Color Balance Wheels (Shadows / Midtones / Highlights)
// ------------------------------------------------------------------
function applyColorWheelsToPixels(
  data: Uint8ClampedArray,
  cw: ColorWheelsParams
): void {
  const offsetWheel = cw.offset ?? { x: 0, y: 0, luminance: 0 };
  const [shR, shG, shB] = wheelValueToChromaOffset(cw.shadows);
  const [midR, midG, midB] = wheelValueToChromaOffset(cw.midtones);
  const [hiR, hiG, hiB] = wheelValueToChromaOffset(cw.highlights);
  const [offR, offG, offB] = wheelValueToChromaOffset(offsetWheel);

  const shLum = (cw.shadows.luminance / 100) * 0.28;
  const midLum = (cw.midtones.luminance / 100) * 0.26;
  const hiLum = (cw.highlights.luminance / 100) * 0.30;
  const offLum = (offsetWheel.luminance / 100) * 0.26;

  const hasSh = Math.abs(shR) + Math.abs(shG) + Math.abs(shB) + Math.abs(shLum) > 0.0005;
  const hasMid = Math.abs(midR) + Math.abs(midG) + Math.abs(midB) + Math.abs(midLum) > 0.0005;
  const hasHi = Math.abs(hiR) + Math.abs(hiG) + Math.abs(hiB) + Math.abs(hiLum) > 0.0005;
  const hasOff = Math.abs(offR) + Math.abs(offG) + Math.abs(offB) + Math.abs(offLum) > 0.0005;
  if (!hasSh && !hasMid && !hasHi && !hasOff) return;

  const chromaStrength = 0.28;
  const sdR = shR * chromaStrength + shLum;
  const sdG = shG * chromaStrength + shLum;
  const sdB = shB * chromaStrength + shLum;
  const mdR = midR * chromaStrength + midLum;
  const mdG = midG * chromaStrength + midLum;
  const mdB = midB * chromaStrength + midLum;
  const hdR = hiR * chromaStrength + hiLum;
  const hdG = hiG * chromaStrength + hiLum;
  const hdB = hiB * chromaStrength + hiLum;
  const odR = offR * chromaStrength + offLum;
  const odG = offG * chromaStrength + offLum;
  const odB = offB * chromaStrength + offLum;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] / 255;
    let g = data[i + 1] / 255;
    let b = data[i + 2] / 255;

    const lIdx = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] + 0.5) | 0;
    const clampedIdx = lIdx < 0 ? 0 : lIdx > 255 ? 255 : lIdx;

    let dR = 0;
    let dG = 0;
    let dB = 0;

    if (hasSh) {
      const wSh = CW_SH_WEIGHT[clampedIdx];
      dR += sdR * wSh;
      dG += sdG * wSh;
      dB += sdB * wSh;
    }

    if (hasMid) {
      const wMid = CW_MID_WEIGHT[clampedIdx];
      dR += mdR * wMid;
      dG += mdG * wMid;
      dB += mdB * wMid;
    }

    if (hasHi) {
      const wHi = CW_HI_WEIGHT[clampedIdx];
      dR += hdR * wHi;
      dG += hdG * wHi;
      dB += hdB * wHi;
    }

    if (hasOff) {
      dR += odR;
      dG += odG;
      dB += odB;
    }

    r = applySoftDelta(r, dR);
    g = applySoftDelta(g, dG);
    b = applySoftDelta(b, dB);

    data[i] = r <= 0 ? 0 : r >= 1 ? 255 : (r * 255 + 0.5) | 0;
    data[i + 1] = g <= 0 ? 0 : g >= 1 ? 255 : (g * 255 + 0.5) | 0;
    data[i + 2] = b <= 0 ? 0 : b >= 1 ? 255 : (b * 255 + 0.5) | 0;
  }
}

// ------------------------------------------------------------------
// 2c. Vectorial Hue Curves (Hue vs Hue / Hue vs Sat / Hue vs Lum)
// ------------------------------------------------------------------
function hue2rgbChannel(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 0.5) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function applyHueCurvesToPixels(
  data: Uint8ClampedArray,
  hc: HueCurvesParams
): void {
  const useH = !isIdentityHueCurve(hc.hueVsHue);
  const useS = !isIdentityHueCurve(hc.hueVsSat);
  const useL = !isIdentityHueCurve(hc.hueVsLum);
  if (!useH && !useS && !useL) return;

  const hLut = useH ? buildHueCurveLut(hc.hueVsHue, 256) : null;
  const sLut = useS ? buildHueCurveLut(hc.hueVsSat, 256) : null;
  const lLut = useL ? buildHueCurveLut(hc.hueVsLum, 256) : null;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;

    const max = r > g ? (r > b ? r : b) : g > b ? g : b;
    const min = r < g ? (r < b ? r : b) : g < b ? g : b;
    const d = max - min;
    if (d < 0.005) continue;

    let l = (max + min) * 0.5;
    let s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const guard = smoothstep(0.02, 0.14, s);
    if (guard <= 0.001) continue;

    let h = 0;
    if (max === r) {
      h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    } else if (max === g) {
      h = ((b - r) / d + 2) / 6;
    } else {
      h = ((r - g) / d + 4) / 6;
    }
    const hIdx = Math.min(255, Math.max(0, (h * 255 + 0.5) | 0));

    if (hLut) {
      h = (h + hLut[hIdx] * (30 / 360) * guard) % 1;
      if (h < 0) h += 1;
    }
    if (sLut) {
      const satMult = clamp(1 + sLut[hIdx], 0, 2);
      s = clamp(s + (s * satMult - s) * guard, 0, 1);
    }
    if (lLut) {
      l = clamp(l + lLut[hIdx] * 0.25 * guard, 0, 1);
    }

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const nr = hue2rgbChannel(p, q, h + 1 / 3);
    const ng = hue2rgbChannel(p, q, h);
    const nb = hue2rgbChannel(p, q, h - 1 / 3);

    data[i] = nr <= 0 ? 0 : nr >= 1 ? 255 : (nr * 255 + 0.5) | 0;
    data[i + 1] = ng <= 0 ? 0 : ng >= 1 ? 255 : (ng * 255 + 0.5) | 0;
    data[i + 2] = nb <= 0 ? 0 : nb >= 1 ? 255 : (nb * 255 + 0.5) | 0;
  }
}

// ------------------------------------------------------------------
// 3. Color Editor / HSL Slices + Skin Tone Protection
// ------------------------------------------------------------------
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h * 360, s, l];
}

function hue2rgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const sc = clamp(s, 0, 1);
  const lc = clamp(l, 0, 1);
  if (sc === 0) {
    const v = Math.round(lc * 255);
    return [v, v, v];
  }
  const q = lc < 0.5 ? lc * (1 + sc) : lc + sc - lc * sc;
  const p = 2 * lc - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function circularHueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function signedHueDelta(fromDeg: number, toDeg: number): number {
  let d = (toDeg - fromDeg + 540) % 360 - 180;
  if (d < -180) d += 360;
  return d;
}

function applyColorEditorToPixels(
  data: Uint8ClampedArray,
  ce: ColorEditorParams
): void {
  const activeSlices = COLOR_RANGE_META.filter((m) => {
    const adj = ce.ranges[m.id];
    return (
      adj &&
      (Math.abs(adj.hue) > 0.1 ||
        Math.abs(adj.saturation) > 0.1 ||
        Math.abs(adj.luminance) > 0.1)
    );
  }).map((m) => ({
    ...m,
    adj: ce.ranges[m.id],
  }));

  const skinMode = ce.skinToneMode;
  const uniformity = skinMode ? clamp(ce.skinUniformity / 100, 0, 1) : 0;

  if (activeSlices.length === 0 && uniformity <= 0.001) return;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const [hOrig, sOrig, lOrig] = rgbToHsl(r, g, b);

    // Protect pure neutral greys/blacks/whites from unnatural color casts
    if (sOrig < 0.04 || lOrig < 0.02 || lOrig > 0.985) continue;

    let satGuard = clamp((sOrig - 0.04) / 0.16, 0, 1);

    // Skin Tone isolation mask (Capture One Skin Tone mode)
    let skinWeight = 1;
    if (skinMode) {
      const skinHueDist = circularHueDistance(hOrig, 22);
      const hW = skinHueDist < 36 ? 0.5 + 0.5 * Math.cos((skinHueDist / 36) * Math.PI) : 0;
      const sW = sOrig > 0.08 && sOrig < 0.78 ? 1 : sOrig <= 0.08 ? 0 : clamp((0.86 - sOrig) / 0.08, 0, 1);
      const lW = lOrig > 0.12 && lOrig < 0.88 ? 1 : lOrig <= 0.12 ? clamp((lOrig - 0.05) / 0.07, 0, 1) : clamp((0.94 - lOrig) / 0.06, 0, 1);
      skinWeight = hW * sW * lW;
      satGuard *= skinWeight;
    }

    let dHue = 0;
    let dSat = 0;
    let dLum = 0;

    for (let sIdx = 0; sIdx < activeSlices.length; sIdx++) {
      const sl = activeSlices[sIdx];
      // In Skin Tone mode, emphasize reds & oranges and mute cool ranges
      if (skinMode && sl.id !== "reds" && sl.id !== "oranges" && sl.id !== "yellows") {
        continue;
      }
      const dist = circularHueDistance(hOrig, sl.centerHue);
      if (dist >= sl.halfWidth) continue;
      // Raised-cosine bell falloff for silky transitions without banding
      const w = (0.5 + 0.5 * Math.cos((dist / sl.halfWidth) * Math.PI)) * satGuard;
      dHue += sl.adj.hue * w;
      dSat += (sl.adj.saturation / 100) * w;
      dLum += (sl.adj.luminance / 100) * w;
    }

    // Gentle Skin Tone uniformity pull toward canonical warm peach hue (22 deg)
    if (uniformity > 0.001 && skinWeight > 0.01) {
      dHue += signedHueDelta(hOrig, 22) * uniformity * 0.65 * skinWeight;
    }

    if (Math.abs(dHue) < 0.05 && Math.abs(dSat) < 0.001 && Math.abs(dLum) < 0.001) {
      continue;
    }

    const nextH = hOrig + dHue;
    const nextS = dSat >= 0 ? sOrig + dSat * (1 - sOrig * 0.55) : sOrig * (1 + dSat);
    const nextL =
      dLum >= 0 ? lOrig + dLum * (1 - lOrig) * 0.42 : lOrig + dLum * lOrig * 0.48;

    const [nr, ng, nb] = hslToRgb(nextH, nextS, nextL);
    data[i] = nr;
    data[i + 1] = ng;
    data[i + 2] = nb;
  }
}

// ------------------------------------------------------------------
// 4. Detail: Clarity (mid-freq volume) & Structure (fine texture)
// ------------------------------------------------------------------
function applyDetailToCanvas(canvas: HTMLCanvasElement, detail: DetailParams): void {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const minDim = Math.min(w, h);

  const hasClarity = Math.abs(detail.clarity) > 0.1;
  const hasStructure = Math.abs(detail.structure) > 0.1;
  if (!hasClarity && !hasStructure) return;

  const clarityBlur = hasClarity
    ? createBlurredCopy(canvas, Math.max(4, minDim * 0.016))
        .getContext("2d")
        ?.getImageData(0, 0, w, h).data ?? null
    : null;

  const structBlur = hasStructure
    ? createBlurredCopy(canvas, Math.max(1.1, minDim * 0.0038))
        .getContext("2d")
        ?.getImageData(0, 0, w, h).data ?? null
    : null;

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const cAmt = (detail.clarity / 100) * 1.15;
  const sAmt = (detail.structure / 100) * 1.05;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // Midtone protection curve (max at 0.5, eases softly near 0 and 1)
    const midWeight = 0.25 + 0.75 * (4 * luma * (1 - luma));

    if (clarityBlur) {
      const wC = cAmt * midWeight;
      r += (r - clarityBlur[i]) * wC;
      g += (g - clarityBlur[i + 1]) * wC;
      b += (b - clarityBlur[i + 2]) * wC;
    }

    if (structBlur) {
      // Structure emphasizes fine edges even subtly into highlights/shadows
      const wS = sAmt * (0.45 + 0.55 * midWeight);
      r += (r - structBlur[i]) * wS;
      g += (g - structBlur[i + 1]) * wS;
      b += (b - structBlur[i + 2]) * wS;
    }

    d[i] = clamp(Math.round(r), 0, 255);
    d[i + 1] = clamp(Math.round(g), 0, 255);
    d[i + 2] = clamp(Math.round(b), 0, 255);
  }

  ctx.putImageData(imgData, 0, 0);
}

// ------------------------------------------------------------------
// 5. Effects: Elliptical Vignette & Organic Film Grain (Soft Light)
// ------------------------------------------------------------------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function applyEffectsToCanvas(
  canvas: HTMLCanvasElement,
  effects: EffectsParams
): void {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const maxDim = Math.max(w, h);

  // Elliptical Vignette (negative = darken edges, positive = lighten edges)
  if (Math.abs(effects.vignetteAmount) > 0.1) {
    const amt = effects.vignetteAmount / 100;
    const midpoint = clamp(effects.vignetteMidpoint / 100, 0.05, 0.95);
    const feather = clamp(effects.vignetteFeather / 100, 0.05, 1);

    const innerNorm = midpoint * 0.65;
    const outerNorm = innerNorm + 0.18 + feather * 0.85;
    const color = amt < 0 ? "0,0,0" : "248,244,236";
    const peakAlpha = Math.abs(amt) * (amt < 0 ? 0.88 : 0.62);

    const vCanvas = document.createElement("canvas");
    vCanvas.width = w;
    vCanvas.height = h;
    const vctx = vCanvas.getContext("2d");
    if (vctx) {
      vctx.translate(w * 0.5, h * 0.5);
      vctx.scale(w * 0.5, h * 0.5);
      const grad = vctx.createRadialGradient(0, 0, innerNorm, 0, 0, outerNorm);
      grad.addColorStop(0, `rgba(${color}, 0)`);
      grad.addColorStop(0.65, `rgba(${color}, ${peakAlpha * 0.48})`);
      grad.addColorStop(1, `rgba(${color}, ${peakAlpha})`);
      vctx.fillStyle = grad;
      vctx.fillRect(-1.5, -1.5, 3, 3);
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(vCanvas, 0, 0);
      ctx.restore();
    }
  }

  // Realistic organic monochromatic Film Grain blended via Soft Light / Overlay
  if (effects.grainAmount > 0.1) {
    const impact = clamp(effects.grainAmount / 100, 0, 1);
    const sizeNorm = clamp(effects.grainSize / 100, 0, 1);
    // Scale noise resolution inversely with grain size so higher size = coarser clumps
    const grainScale = 1 + sizeNorm * 2.4;
    const nw = Math.max(96, Math.round(w / grainScale));
    const nh = Math.max(96, Math.round(h / grainScale));

    const noiseCanvas = document.createElement("canvas");
    noiseCanvas.width = nw;
    noiseCanvas.height = nh;
    const nctx = noiseCanvas.getContext("2d");
    if (nctx) {
      const nImg = nctx.createImageData(nw, nh);
      const nd = nImg.data;
      const rng = mulberry32(4219 + Math.round(effects.grainSize * 37));
      // Blend uniform + soft triangular distribution for authentic silver-halide clumping
      const amp = 75 + sizeNorm * 65;
      for (let i = 0; i < nd.length; i += 4) {
        const tri = (rng() + rng() - 1) * amp;
        const v = clamp(Math.round(128 + tri), 0, 255);
        nd[i] = v;
        nd[i + 1] = v;
        nd[i + 2] = v;
        nd[i + 3] = 255;
      }
      nctx.putImageData(nImg, 0, 0);

      // Slight blur to give analog roughness rather than harsh digital static
      const scaledCanvas = document.createElement("canvas");
      scaledCanvas.width = w;
      scaledCanvas.height = h;
      const sctx = scaledCanvas.getContext("2d");
      if (sctx) {
        sctx.imageSmoothingEnabled = true;
        const roughnessBlur = sizeNorm * (maxDim > 1000 ? 0.85 : 0.45);
        if (roughnessBlur > 0.15) {
          sctx.filter = `blur(${roughnessBlur.toFixed(2)}px)`;
        }
        sctx.drawImage(noiseCanvas, 0, 0, w, h);
        sctx.filter = "none";

        // Soft Light base pass + gentle Overlay punch at higher grain amounts
        ctx.save();
        ctx.globalCompositeOperation = "soft-light";
        ctx.globalAlpha = clamp(impact * 0.72, 0, 0.78);
        ctx.drawImage(scaledCanvas, 0, 0);

        if (impact > 0.35) {
          ctx.globalCompositeOperation = "overlay";
          ctx.globalAlpha = (impact - 0.35) * 0.32;
          ctx.drawImage(scaledCanvas, 0, 0);
        }
        ctx.restore();
      }
    }
  }
}

// ------------------------------------------------------------------
// 6. AI Zone Retouch (Evoto-style Piel, Ojos, Ropa, Fondo)
// ------------------------------------------------------------------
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

  if (hasZoneAdjustments(zones, "skin")) {
    const {
      smoothing,
      texturePreserve = 75,
      evenTone,
      localTemp = 0,
      skinToneOpacity = 100,
      shineControl,
      blemishCleanup = 0,
    } = zones.skin;

    const matOpacity = clamp(skinToneOpacity / 100, 0, 1);

    // Stage A: Low-frequency tonal layer for Frequency Separation smoothing
    const lfBlurData =
      smoothing > 0.1 || blemishCleanup > 0.1
        ? createBlurredCopy(
            layerCanvas,
            Math.max(3.2, (Math.max(smoothing, blemishCleanup) / 100) * (minDim * 0.015))
          )
            .getContext("2d")
            ?.getImageData(0, 0, w, h).data ?? null
        : null;

    // Stage B: Fine pore band (small radius) so Suavidad & Limpieza preserve real pores
    const poreBlurData =
      smoothing > 0.1 || shineControl > 0.1
        ? createBlurredCopy(layerCanvas, Math.max(0.9, minDim * 0.0028))
            .getContext("2d")
            ?.getImageData(0, 0, w, h).data ?? null
        : null;

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Stage C: Estimate adaptive mean skin ratios across warm midtones for Matizador
    let meanR = 1.09;
    let meanG = 0.96;
    let meanB = 0.85;
    if (evenTone > 0.1 && matOpacity > 0.01) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;
      const step = Math.max(4, Math.floor(d.length / 4 / 12000) * 4);
      for (let i = 0; i < d.length; i += step) {
        const rr = d[i];
        const gg = d[i + 1];
        const bb = d[i + 2];
        const luma = 0.299 * rr + 0.587 * gg + 0.114 * bb;
        if (luma < 60 || luma > 220) continue;
        if (rr > gg && gg >= bb * 0.9 && rr - bb > 18) {
          sumR += rr / luma;
          sumG += gg / luma;
          sumB += bb / luma;
          count += 1;
        }
      }
      if (count > 24) {
        meanR = clamp(sumR / count, 1.02, 1.24);
        meanG = clamp(sumG / count, 0.86, 1.02);
        meanB = clamp(sumB / count, 0.72, 0.94);
      }
    }

    const smoothAmt = (smoothing / 100) * 0.9;
    const poreKeep = clamp(texturePreserve / 100, 0, 1);
    const evenAmt = (evenTone / 100) * 0.58 * matOpacity;
    const tempShift = (localTemp / 100) * matOpacity;
    const shineAmt = (shineControl / 100) * 0.54;
    const cleanAmt = (blemishCleanup / 100) * 0.9;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      const hfR = poreBlurData ? r - poreBlurData[i] : 0;
      const hfG = poreBlurData ? g - poreBlurData[i + 1] : 0;
      const hfB = poreBlurData ? b - poreBlurData[i + 2] : 0;

      // 1. Limpieza: localized micro-blemishes (dark/red spots) vs low-freq patch
      if (lfBlurData && cleanAmt > 0.001) {
        const br = lfBlurData[i];
        const bg = lfBlurData[i + 1];
        const bb = lfBlurData[i + 2];
        const lOrig = 0.299 * r + 0.587 * g + 0.114 * b;
        const lBlur = 0.299 * br + 0.587 * bg + 0.114 * bb;
        const redExcess = r - g - (br - bg);
        const darkerSpot = lBlur - lOrig;
        if ((darkerSpot > 7 && darkerSpot < 58) || (redExcess > 6 && redExcess < 42)) {
          const spotWeight = clamp(
            Math.max((darkerSpot - 6) / 24, (redExcess - 5) / 18),
            0,
            1
          );
          const blend = cleanAmt * spotWeight * 0.82;
          r = r + (br - r) * blend;
          g = g + (bg - g) * blend;
          b = b + (bb - b) * blend;
        }
      }

      // Specular shine suppression on forehead/nose bridge while preserving micro-pores
      if (shineAmt > 0.001) {
        const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        if (luma > 0.6) {
          const factor = 1 - shineAmt * Math.pow((luma - 0.6) / 0.4, 1.28) * 0.58;
          // Attenuate low-frequency glare then restore crisp pore texture
          r = (r - hfR * 0.65) * factor + hfR * 0.65;
          g = (g - hfG * 0.65) * factor + hfG * 0.65;
          b = (b - hfB * 0.65) * factor + hfB * 0.65;
        }
      }

      // 2. Suavidad: real 2-band Frequency Separation preserving controllable pore texture
      if (lfBlurData && smoothAmt > 0.001) {
        const br = lfBlurData[i];
        const bg = lfBlurData[i + 1];
        const bb = lfBlurData[i + 2];
        const diff = (Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb)) / 3;
        const edgePreserve = Math.exp(-(diff * diff) / (2 * 28 * 28));
        const lfBlend = smoothAmt * edgePreserve;

        const smoothR = r + (br - r) * lfBlend;
        const smoothG = g + (bg - g) * lfBlend;
        const smoothB = b + (bb - b) * lfBlend;

        r = smoothR + hfR * poreKeep * lfBlend;
        g = smoothG + hfG * poreKeep * lfBlend;
        b = smoothB + hfB * poreKeep * lfBlend;
      }

      // 3. Matizador entre tonos: harmonize face/neck + local temperature with opacity
      if (evenAmt > 0.001) {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luma > 30 && luma < 245) {
          const targetR = luma * meanR;
          const targetG = luma * meanG;
          const targetB = luma * meanB;
          r = r + (targetR - r) * evenAmt;
          g = g + (targetG - g) * evenAmt;
          b = b + (targetB - b) * evenAmt;
        }
      }

      if (Math.abs(tempShift) > 0.001) {
        r *= 1 + tempShift * 0.16;
        g *= 1 + tempShift * 0.025;
        b *= 1 - tempShift * 0.18;
      }

      d[i] = clamp(Math.round(r), 0, 255);
      d[i + 1] = clamp(Math.round(g), 0, 255);
      d[i + 2] = clamp(Math.round(b), 0, 255);
    }
    ctx.putImageData(imgData, 0, 0);
  }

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
        if (luma - bLuma > 24) {
          const blend = clamp(lintAmt * 0.92, 0, 1);
          r = r + (blurData[i] - r) * blend;
          g = g + (blurData[i + 1] - g) * blend;
          b = b + (blurData[i + 2] - b) * blend;
        }
      }

      if (Math.abs(shift) > 0.001) {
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
  /** Max longest edge for interactive preview. Pass 0 or undefined for full HiDPI resolution. */
  maxEdge?: number;
  /** Displayed CSS width in logical pixels (used with devicePixelRatio for Retina sharpness). */
  displayWidth?: number;
  /** Displayed CSS height in logical pixels (used with devicePixelRatio for Retina sharpness). */
  displayHeight?: number;
  /** Device pixel ratio clamped to [1, 2] for crisp HiDPI rendering. */
  devicePixelRatio?: number;
  /** Whether to draw ruby-red mask overlays for layers with overlayVisible */
  showMaskOverlays?: boolean;
  /** Force skipping all layers (renders pure untouched original) */
  bypassAllLayers?: boolean;
  /** Skip pixel-delta measurement readbacks during interactive drags for locked 60 fps */
  skipMetrics?: boolean;
  /** Prefer WebGL2 GPU shader pass for Develop + Curves + Color Wheels (defaults to true) */
  preferWebGL?: boolean;
  /** Optional predicate returning true if a newer render superseded this one */
  isStale?: () => boolean;
  /** Optional deterministic key describing the exact layer/param state */
  renderKey?: string;
}

// Reusable ImageData output buffer & source pixel cache (avoids allocating new arrays every frame)
let sharedOutputImageData: ImageData | null = null;
const sourcePixelsCache = new Map<
  string,
  { src: string; width: number; height: number; data: Uint8ClampedArray }
>();

function getReusableImageData(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): ImageData {
  if (
    sharedOutputImageData &&
    sharedOutputImageData.width === width &&
    sharedOutputImageData.height === height
  ) {
    return sharedOutputImageData;
  }
  sharedOutputImageData = ctx.createImageData(width, height);
  return sharedOutputImageData;
}

export interface RenderDebugSnapshot {
  renderVersion: number;
  width: number;
  height: number;
  layersApplied: number;
  pixelsModified: boolean;
  meanDelta: number;
  selectedLayerName: string | null;
  selectedLayerMasked: boolean;
  exposure: number | null;
  colorWheels: ColorWheelsParams | null;
  renderKey: string;
  ts: number;
}

declare global {
  interface Window {
    __RIVAS_RENDER_DEBUG__?: RenderDebugSnapshot;
  }
}

let globalRenderVersion = 0;

/**
 * Produces a deterministic render signature covering photo source, view mode,
 * layer order, visibility, opacity, blend mode, every color/detail/zone param,
 * and mask state so any edit unconditionally invalidates and redraws the canvas.
 * Intentionally excludes `selectedLayerId` because selecting another layer does
 * not change rendered pixels.
 */
export function computePhotoRenderKey(photo: PhotoAsset, viewMode = "split"): string {
  const layersSig = photo.layers.map((l) => [
    l.id,
    l.visible ? 1 : 0,
    l.opacity,
    l.blendMode,
    l.develop,
    l.colorWheels,
    l.hueCurves ?? null,
    l.curves,
    l.colorEditor,
    l.detail,
    l.effects,
    l.zoneParams,
    l.mask.enabled ? 1 : 0,
    l.mask.overlayVisible ? 1 : 0,
    l.mask.revision,
    l.mask.feather ?? 0,
    l.mask.expand ?? 0,
    l.mask.dataUrl.length,
    l.aiFill?.imageDataUrl.length ?? 0,
  ]);
  return JSON.stringify([photo.id, photo.src.length, viewMode, layersSig]);
}

let sharedMetricCanvas: HTMLCanvasElement | null = null;
let sharedTintCanvas: HTMLCanvasElement | null = null;
let sharedHistogramCanvas: HTMLCanvasElement | null = null;

function sampleCanvasRgb(sourceCanvas: HTMLCanvasElement): Uint8Array {
  const grid = 8;
  const out = new Uint8Array(grid * grid * 3);
  if (!sharedMetricCanvas) {
    sharedMetricCanvas = document.createElement("canvas");
    sharedMetricCanvas.width = grid;
    sharedMetricCanvas.height = grid;
  }
  const mctx = sharedMetricCanvas.getContext("2d", { willReadFrequently: true });
  if (!mctx) return out;
  mctx.clearRect(0, 0, grid, grid);
  mctx.drawImage(sourceCanvas, 0, 0, grid, grid);
  const data = mctx.getImageData(0, 0, grid, grid).data;
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    out[j] = data[i];
    out[j + 1] = data[i + 1];
    out[j + 2] = data[i + 2];
  }
  return out;
}

function computeMeanRgbDelta(before: Uint8Array, after: Uint8Array): number {
  const len = Math.min(before.length, after.length);
  if (len === 0) return 0;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    sum += Math.abs(after[i] - before[i]);
  }
  return sum / len;
}

let sharedWorkCanvas: HTMLCanvasElement | null = null;
let sharedWorkCanvasBusy = false;

function acquireWorkCanvas(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; pooled: boolean } {
  if (!sharedWorkCanvasBusy) {
    sharedWorkCanvasBusy = true;
    if (!sharedWorkCanvas) {
      sharedWorkCanvas = document.createElement("canvas");
    }
    if (sharedWorkCanvas.width !== width || sharedWorkCanvas.height !== height) {
      sharedWorkCanvas.width = width;
      sharedWorkCanvas.height = height;
    }
    return { canvas: sharedWorkCanvas, pooled: true };
  }
  const isolated = document.createElement("canvas");
  isolated.width = width;
  isolated.height = height;
  return { canvas: isolated, pooled: false };
}

function releaseWorkCanvas(pooled: boolean): void {
  if (pooled) {
    sharedWorkCanvasBusy = false;
  }
}

/**
 * Renders a photo non-destructively by compositing its ordered layer stack
 * bottom-to-top onto `outputCanvas`.
 */
export async function renderPhotoToCanvas(
  photo: PhotoAsset,
  outputCanvas: HTMLCanvasElement,
  options?: RenderResultOptions
): Promise<{
  width: number;
  height: number;
  layersApplied: number;
  renderVersion: number;
  pixelsModified: boolean;
  meanDelta: number;
  stale?: boolean;
}> {
  const oriented = await getCachedImage(photo.src);
  if (options?.isStale?.()) {
    return {
      width: outputCanvas.width,
      height: outputCanvas.height,
      layersApplied: 0,
      renderVersion: globalRenderVersion,
      pixelsModified: false,
      meanDelta: 0,
      stale: true,
    };
  }

  // Strictly preserve EXIF-oriented natural dimensions & aspect ratio
  const natW = oriented.width || photo.width || 1200;
  const natH = oriented.height || photo.height || 1600;
  const maxEdge = options?.maxEdge ?? 0;

  let targetW = natW;
  let targetH = natH;
  if (maxEdge > 0) {
    const scale = Math.max(natW, natH) > maxEdge ? maxEdge / Math.max(natW, natH) : 1;
    targetW = Math.max(1, Math.round(natW * scale));
    targetH = Math.max(1, Math.round(natH * scale));
  } else {
    // Full HiDPI pass: keep at least native pixels, and scale up cleanly to match Retina CSS×DPR (up to 2×)
    const rawDpr =
      options?.devicePixelRatio ??
      (typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
    const dpr = clamp(rawDpr, 1, 2);
    const dispW = options?.displayWidth ?? 0;
    const dispH = options?.displayHeight ?? 0;
    const natMax = Math.max(natW, natH);
    const reqMax = dispW > 0 && dispH > 0 ? Math.max(dispW, dispH) * dpr : natMax;
    const desiredMax = Math.min(Math.max(natMax, reqMax), Math.max(natMax, 2560));
    const scale = desiredMax / natMax;
    targetW = Math.max(1, Math.round(natW * scale));
    targetH = Math.max(1, Math.round(natH * scale));
  }

  if (outputCanvas.width !== targetW || outputCanvas.height !== targetH) {
    outputCanvas.width = targetW;
    outputCanvas.height = targetH;
  }

  const ctx = getSrgb2dContext(outputCanvas, true) as CanvasRenderingContext2D | null;
  if (!ctx) {
    return {
      width: targetW,
      height: targetH,
      layersApplied: 0,
      renderVersion: globalRenderVersion,
      pixelsModified: false,
      meanDelta: 0,
    };
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  const drawSource = getOrBuildProxySource(photo.src, oriented.source, targetW, targetH, maxEdge);
  ctx.drawImage(drawSource, 0, 0, targetW, targetH);

  const shouldMeasure = !options?.bypassAllLayers && !options?.skipMetrics;
  const beforeSample = shouldMeasure ? sampleCanvasRgb(outputCanvas) : null;

  let layersApplied = 0;

  if (!options?.bypassAllLayers) {
    const acquired = acquireWorkCanvas(targetW, targetH);
    const workCanvas = acquired.canvas;
    const workCtx = getSrgb2dContext(workCanvas, true) as CanvasRenderingContext2D | null;

    try {
      for (const layer of photo.layers) {
        if (options?.isStale?.()) {
          return {
            width: targetW,
            height: targetH,
            layersApplied,
            renderVersion: globalRenderVersion,
            pixelsModified: false,
            meanDelta: 0,
            stale: true,
          };
        }
        if (!layer.visible || layer.opacity <= 0) continue;

        const hasAiFill = Boolean(layer.aiFill?.imageDataUrl);
        const needsDevelop = hasDevelopAdjustments(layer.develop);
        const needsCurves = hasCurvesAdjustments(layer.curves);
        const needsColorWheels = hasColorWheelsAdjustments(layer.colorWheels);
        const needsHueCurves = hasHueCurvesAdjustments(layer.hueCurves);
        const needsColorEditor = hasColorEditorAdjustments(layer.colorEditor);
        const needsDetail = hasDetailAdjustments(layer.detail);
        const needsEffects = hasEffectsAdjustments(layer.effects);
        const needsZones = hasZoneAdjustments(layer.zoneParams);

        if (
          !hasAiFill &&
          !needsDevelop &&
          !needsCurves &&
          !needsColorWheels &&
          !needsHueCurves &&
          !needsColorEditor &&
          !needsDetail &&
          !needsEffects &&
          !needsZones
        ) {
          continue;
        }
        if (!workCtx) continue;

        workCtx.globalCompositeOperation = "source-over";
        workCtx.globalAlpha = 1;
        workCtx.clearRect(0, 0, targetW, targetH);

        let aiBaseLoaded = false;
        if (hasAiFill && layer.aiFill?.imageDataUrl) {
          try {
            const aiImg = await getCachedImage(layer.aiFill.imageDataUrl);
            if (options?.isStale?.()) {
              return {
                width: targetW,
                height: targetH,
                layersApplied,
                renderVersion: globalRenderVersion,
                pixelsModified: false,
                meanDelta: 0,
                stale: true,
              };
            }
            workCtx.drawImage(aiImg.source, 0, 0, targetW, targetH);
            aiBaseLoaded = true;
          } catch (err) {
            console.warn("No se pudo cargar la capa IA:", err);
          }
        }

        const preferWebGL = options?.preferWebGL !== false;
        let gpuApplied = false;

        // Progressive WebGL2 GPU shader pass: Develop + 1D LUT Tone Curves + 4-Way Color Wheels + Hue Curves
        if (
          preferWebGL &&
          (needsDevelop || needsCurves || needsColorWheels || needsHueCurves)
        ) {
          const glSourceKey = aiBaseLoaded && layer.aiFill?.imageDataUrl
            ? `ai:${layer.aiFill.imageDataUrl.length}:${layer.aiFill.imageDataUrl.slice(0, 48)}:${targetW}x${targetH}`
            : layersApplied === 0
              ? `src:${photo.src.length}:${photo.src.slice(0, 48)}:${targetW}x${targetH}`
              : undefined;
          const glCanvas = runWebGLColorPass({
            source: aiBaseLoaded ? workCanvas : outputCanvas,
            width: targetW,
            height: targetH,
            develop: needsDevelop ? layer.develop : null,
            curves: needsCurves ? layer.curves : null,
            colorWheels: needsColorWheels ? layer.colorWheels : null,
            hueCurves: needsHueCurves ? layer.hueCurves : null,
            sourceCacheKey: glSourceKey,
          });
          if (glCanvas) {
            workCtx.drawImage(glCanvas, 0, 0, targetW, targetH);
            gpuApplied = true;
          }
        }

        if (!gpuApplied && !aiBaseLoaded) {
          workCtx.drawImage(outputCanvas, 0, 0, targetW, targetH);
        }

        const needsCpuDevelop = !gpuApplied && needsDevelop;
        const needsCpuCurves = !gpuApplied && needsCurves;
        const needsCpuWheels = !gpuApplied && needsColorWheels;
        const needsCpuHueCurves = !gpuApplied && needsHueCurves;

        // Reusable ImageData buffer pass for Canvas 2D fallback and/or HSL Color Editor
        if (
          needsCpuDevelop ||
          needsCpuCurves ||
          needsCpuWheels ||
          needsCpuHueCurves ||
          needsColorEditor
        ) {
          let workingImg: ImageData;
          if (!gpuApplied && !aiBaseLoaded && layersApplied === 0) {
            const srcKey = `${photo.src.length}:${photo.src.slice(0, 64)}:${targetW}x${targetH}`;
            let cachedSrc = sourcePixelsCache.get(srcKey);
            if (!cachedSrc || cachedSrc.width !== targetW || cachedSrc.height !== targetH) {
              const snap = workCtx.getImageData(0, 0, targetW, targetH);
              cachedSrc = {
                src: photo.src,
                width: targetW,
                height: targetH,
                data: new Uint8ClampedArray(snap.data),
              };
              sourcePixelsCache.set(srcKey, cachedSrc);
              if (sourcePixelsCache.size > 5) {
                const first = sourcePixelsCache.keys().next().value;
                if (first) sourcePixelsCache.delete(first);
              }
            }
            workingImg = getReusableImageData(workCtx, targetW, targetH);
            workingImg.data.set(cachedSrc.data);
          } else {
            workingImg = workCtx.getImageData(0, 0, targetW, targetH);
          }

          if (needsCpuDevelop) {
            applyDevelopToPixels(workingImg.data, layer.develop);
          }
          if (needsCpuCurves) {
            applyCurvesToPixels(workingImg.data, layer.curves);
          }
          if (needsCpuWheels) {
            applyColorWheelsToPixels(workingImg.data, layer.colorWheels);
          }
          if (needsCpuHueCurves && layer.hueCurves) {
            applyHueCurvesToPixels(workingImg.data, layer.hueCurves);
          }
          if (needsColorEditor) {
            applyColorEditorToPixels(workingImg.data, layer.colorEditor);
          }
          workCtx.putImageData(workingImg, 0, 0);
        }

        if (needsDetail) {
          applyDetailToCanvas(workCanvas, layer.detail);
        }

        if (needsZones) {
          applyZonesToCanvas(workCanvas, layer.zoneParams, photo.sampleKey);
        }

        if (needsEffects) {
          applyEffectsToCanvas(workCanvas, layer.effects);
        }

        // Clip layer output using its grayscale mask if enabled
        if (layer.mask.enabled && layer.mask.dataUrl) {
          const alphaMask = await getMaskAlphaCanvas(
            layer.id,
            layer.mask.revision,
            layer.mask.dataUrl,
            targetW,
            targetH,
            layer.mask.feather ?? 0,
            layer.mask.expand ?? 0
          );
          if (options?.isStale?.()) {
            return {
              width: targetW,
              height: targetH,
              layersApplied,
              renderVersion: globalRenderVersion,
              pixelsModified: false,
              meanDelta: 0,
              stale: true,
            };
          }
          if (alphaMask) {
            workCtx.save();
            workCtx.globalCompositeOperation = "destination-in";
            workCtx.drawImage(alphaMask, 0, 0, targetW, targetH);
            workCtx.restore();
          }
        }

        ctx.save();
        ctx.globalAlpha = clamp(layer.opacity / 100, 0, 1);
        ctx.globalCompositeOperation = BLEND_MODE_COMPOSITE[layer.blendMode] ?? "source-over";
        ctx.drawImage(workCanvas, 0, 0, targetW, targetH);
        ctx.restore();

        layersApplied += 1;
      }
    } finally {
      releaseWorkCanvas(acquired.pooled);
    }
  }

  let meanDelta = 0;
  let pixelsModified = false;
  let renderVersion = globalRenderVersion;

  if (shouldMeasure && beforeSample) {
    const afterSample = sampleCanvasRgb(outputCanvas);
    meanDelta = computeMeanRgbDelta(beforeSample, afterSample);
    pixelsModified = meanDelta > 0.05;
    renderVersion = ++globalRenderVersion;

    if (typeof window !== "undefined") {
      const targetLayer =
        photo.layers.find((l) => l.id === photo.selectedLayerId) ??
        photo.layers.find((l) => l.type === "color" && !(l.mask.enabled && l.mask.dataUrl)) ??
        photo.layers[photo.layers.length - 1] ??
        null;

      const snapshot: RenderDebugSnapshot = {
        renderVersion,
        width: targetW,
        height: targetH,
        layersApplied,
        pixelsModified,
        meanDelta: Number(meanDelta.toFixed(2)),
        selectedLayerName: targetLayer?.name ?? null,
        selectedLayerMasked: Boolean(targetLayer?.mask.enabled && targetLayer?.mask.dataUrl),
        exposure: targetLayer?.develop.exposure ?? null,
        colorWheels: targetLayer?.colorWheels ?? null,
        renderKey: options?.renderKey ?? "",
        ts: Date.now(),
      };
      window.__RIVAS_RENDER_DEBUG__ = snapshot;

      const debugFlag =
        process.env.NODE_ENV !== "production" ||
        (() => {
          try {
            return window.localStorage.getItem("rivas_debug_render") === "1";
          } catch {
            return false;
          }
        })();
      if (debugFlag) {
        console.debug(
          `[RivasRender #${renderVersion}] ${targetW}x${targetH} · ${layersApplied}L · Δ=${snapshot.meanDelta} · modified=${pixelsModified} · layer="${snapshot.selectedLayerName ?? "none"}"${snapshot.selectedLayerMasked ? " [MSK]" : ""} · EV=${snapshot.exposure?.toFixed(2) ?? "—"}`
        );
      }
    }
  }

  // Ruby-red Quick Mask preview overlays (Capture One / Photoshop style)
  if (options?.showMaskOverlays) {
    const overlayLayers = photo.layers.filter((l) => l.mask.overlayVisible);
    if (overlayLayers.length > 0) {
      if (!sharedTintCanvas) {
        sharedTintCanvas = document.createElement("canvas");
      }
      if (sharedTintCanvas.width !== targetW || sharedTintCanvas.height !== targetH) {
        sharedTintCanvas.width = targetW;
        sharedTintCanvas.height = targetH;
      }
      const tintCanvas = sharedTintCanvas;
      const tctx = tintCanvas.getContext("2d");

      for (const layer of overlayLayers) {
        if (options?.isStale?.()) {
          return {
            width: targetW,
            height: targetH,
            layersApplied,
            renderVersion,
            pixelsModified,
            meanDelta,
            stale: true,
          };
        }
        if (!tctx) continue;
        tctx.clearRect(0, 0, targetW, targetH);
        if (layer.mask.dataUrl) {
          const alphaMask = await getMaskAlphaCanvas(
            layer.id,
            layer.mask.revision,
            layer.mask.dataUrl,
            targetW,
            targetH,
            layer.mask.feather ?? 0,
            layer.mask.expand ?? 0
          );
          if (options?.isStale?.()) {
            return {
              width: targetW,
              height: targetH,
              layersApplied,
              renderVersion,
              pixelsModified,
              meanDelta,
              stale: true,
            };
          }
          if (!alphaMask) continue;
          tctx.fillStyle = "rgba(224, 62, 62, 0.56)";
          tctx.fillRect(0, 0, targetW, targetH);
          tctx.globalCompositeOperation = "destination-in";
          tctx.drawImage(alphaMask, 0, 0, targetW, targetH);
          tctx.globalCompositeOperation = "source-over";
        } else {
          continue;
        }
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.drawImage(tintCanvas, 0, 0, targetW, targetH);
        ctx.restore();
      }
    }
  }

  return { width: targetW, height: targetH, layersApplied, renderVersion, pixelsModified, meanDelta };
}

/**
 * Computes normalized RGB + luminance histogram bins directly from a canvas.
 */
export function computeHistogram(canvas: HTMLCanvasElement, bins = 96): HistogramData {
  const rBins = new Array<number>(bins).fill(0);
  const gBins = new Array<number>(bins).fill(0);
  const bBins = new Array<number>(bins).fill(0);
  const lBins = new Array<number>(bins).fill(0);

  if (canvas.width === 0 || canvas.height === 0) {
    return { r: rBins, g: gBins, b: bBins, luma: lBins };
  }

  // Downsample onto a pooled <=240px buffer so full-res photos never allocate 96MB getImageData arrays
  const maxSide = 240;
  const scale =
    Math.max(canvas.width, canvas.height) > maxSide
      ? maxSide / Math.max(canvas.width, canvas.height)
      : 1;
  const sw = Math.max(1, Math.round(canvas.width * scale));
  const sh = Math.max(1, Math.round(canvas.height * scale));
  if (!sharedHistogramCanvas) {
    sharedHistogramCanvas = document.createElement("canvas");
  }
  if (sharedHistogramCanvas.width !== sw || sharedHistogramCanvas.height !== sh) {
    sharedHistogramCanvas.width = sw;
    sharedHistogramCanvas.height = sh;
  }
  const hctx = sharedHistogramCanvas.getContext("2d", { willReadFrequently: true });
  if (!hctx) {
    return { r: rBins, g: gBins, b: bBins, luma: lBins };
  }
  hctx.clearRect(0, 0, sw, sh);
  hctx.drawImage(canvas, 0, 0, sw, sh);
  const data = hctx.getImageData(0, 0, sw, sh).data;
  let maxVal = 1;

  for (let i = 0; i < data.length; i += 4) {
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

/**
 * Offloads normalized RGB + luminance histogram calculation to the background
 * Web Worker via a zero-copy transferable ArrayBuffer, falling back to sync
 * main-thread computation when Workers are unavailable.
 */
export async function computeHistogramAsync(
  canvas: HTMLCanvasElement,
  bins = 96
): Promise<HistogramData> {
  if (canvas.width === 0 || canvas.height === 0) {
    const empty = new Array<number>(bins).fill(0);
    return { r: empty, g: empty, b: empty, luma: empty };
  }

  const maxSide = 240;
  const scale =
    Math.max(canvas.width, canvas.height) > maxSide
      ? maxSide / Math.max(canvas.width, canvas.height)
      : 1;
  const sw = Math.max(1, Math.round(canvas.width * scale));
  const sh = Math.max(1, Math.round(canvas.height * scale));
  if (!sharedHistogramCanvas) {
    sharedHistogramCanvas = document.createElement("canvas");
  }
  if (sharedHistogramCanvas.width !== sw || sharedHistogramCanvas.height !== sh) {
    sharedHistogramCanvas.width = sw;
    sharedHistogramCanvas.height = sh;
  }
  const hctx = sharedHistogramCanvas.getContext("2d", { willReadFrequently: true });
  if (!hctx) {
    return computeHistogram(canvas, bins);
  }
  hctx.clearRect(0, 0, sw, sh);
  hctx.drawImage(canvas, 0, 0, sw, sh);
  const imgData = hctx.getImageData(0, 0, sw, sh);
  const workerRes = await computeHistogramInWorker(imgData.data, bins);
  if (workerRes) return workerRes;
  return computeHistogram(canvas, bins);
}

export async function exportRenderedPhoto(
  photo: PhotoAsset,
  format: "image/jpeg" | "image/png" | "image/webp",
  quality: number,
  maxEdge = 0
): Promise<string> {
  const exportCanvas = document.createElement("canvas");
  await renderPhotoToCanvas(photo, exportCanvas, {
    maxEdge,
    showMaskOverlays: false,
    bypassAllLayers: false,
    skipMetrics: true,
    preferWebGL: false,
  });
  return exportCanvas.toDataURL(format, quality);
}

let sharedVectorscopeCanvas: HTMLCanvasElement | null = null;

/**
 * Samples the rendered canvas into a normalized Rec.709 (Cb, Cr) vectorscope density
 * grid (values 0..255). Invoked only when the user switches the scope to Vectorscopio.
 */
export function computeVectorscopeFromCanvas(
  canvas: HTMLCanvasElement,
  gridSize = 128
): Uint8Array | null {
  if (canvas.width <= 0 || canvas.height <= 0) return null;
  const maxSample = 180;
  const scale =
    Math.max(canvas.width, canvas.height) > maxSample
      ? maxSample / Math.max(canvas.width, canvas.height)
      : 1;
  const sw = Math.max(1, Math.round(canvas.width * scale));
  const sh = Math.max(1, Math.round(canvas.height * scale));

  if (!sharedVectorscopeCanvas) {
    sharedVectorscopeCanvas = document.createElement("canvas");
  }
  if (sharedVectorscopeCanvas.width !== sw || sharedVectorscopeCanvas.height !== sh) {
    sharedVectorscopeCanvas.width = sw;
    sharedVectorscopeCanvas.height = sh;
  }
  const sctx = getSrgb2dContext(sharedVectorscopeCanvas, true);
  if (!sctx) return null;
  sctx.clearRect(0, 0, sw, sh);
  sctx.drawImage(canvas, 0, 0, sw, sh);

  let data: Uint8ClampedArray;
  try {
    data = sctx.getImageData(0, 0, sw, sh).data;
  } catch {
    return null;
  }

  const bins = new Uint32Array(gridSize * gridSize);
  const half = (gridSize - 1) * 0.5;
  let maxHit = 1;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    // Rec.709 chroma coordinates in [-0.5, +0.5]
    const cb = -0.114572 * r - 0.385428 * g + 0.5 * b;
    const cr = 0.5 * r - 0.454153 * g - 0.045847 * b;
    // Gentle zoom (1.85×) matches DaVinci Resolve vectorscope readability
    const gx = Math.round(half + cb * 1.85 * gridSize * 0.5);
    const gy = Math.round(half - cr * 1.85 * gridSize * 0.5);
    if (gx >= 0 && gx < gridSize && gy >= 0 && gy < gridSize) {
      const idx = gy * gridSize + gx;
      const v = bins[idx] + 1;
      bins[idx] = v;
      if (v > maxHit) maxHit = v;
    }
  }

  const out = new Uint8Array(gridSize * gridSize);
  const logMax = Math.log1p(maxHit);
  for (let i = 0; i < bins.length; i++) {
    if (bins[i] > 0) {
      out[i] = Math.min(255, Math.round((Math.log1p(bins[i]) / logMax) * 255));
    }
  }
  return out;
}

/**
 * Keeps only resources belonging to the active neighbor window (current + prev + next).
 * Releases evicted OffscreenCanvas/HTMLCanvasElement backing stores immediately.
 */
export function pruneRenderCaches(
  keepSrcs: Set<string>,
  keepLayerIds?: Set<string>,
  keepMaskDataUrls?: Set<string>
): void {
  for (const [key, entry] of imageCache.entries()) {
    if (!keepSrcs.has(key)) {
      entry.close();
      imageCache.delete(key);
    }
  }
  for (const [key, entry] of proxySourceCache.entries()) {
    if (!keepSrcs.has(entry.src)) {
      releaseSurface(entry.surface);
      proxySourceCache.delete(key);
    }
  }
  for (const [key, entry] of sourcePixelsCache.entries()) {
    if (!keepSrcs.has(entry.src)) {
      sourcePixelsCache.delete(key);
    }
  }
  if (keepLayerIds) {
    for (const [key, entry] of maskAlphaCache.entries()) {
      if (!keepLayerIds.has(entry.layerId)) {
        releaseSurface(entry.canvas);
        maskAlphaCache.delete(key);
      }
    }
  }
  if (keepMaskDataUrls) {
    for (const key of maskImageCache.keys()) {
      if (!keepMaskDataUrls.has(key)) {
        maskImageCache.delete(key);
      }
    }
  }
}

export function clearRenderCaches(): void {
  for (const entry of maskAlphaCache.values()) {
    releaseSurface(entry.canvas);
  }
  maskAlphaCache.clear();
  maskImageCache.clear();
  for (const entry of imageCache.values()) {
    entry.close();
  }
  imageCache.clear();
  for (const entry of proxySourceCache.values()) {
    releaseSurface(entry.surface);
  }
  proxySourceCache.clear();
  developLutCache.clear();
  cachedCurveLuts.clear();
  sourcePixelsCache.clear();
  sharedOutputImageData = null;
  disposeWebGLColorPipeline();
}

export type LayerListHelper = EditorLayer[];
