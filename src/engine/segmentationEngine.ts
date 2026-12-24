import { LayerMask, ZoneId } from "@/types/editor";
import { clamp, loadImageElement } from "@/lib/utils";

/**
 * Options passed to any segmentation backend (simulated MVP, MediaPipe,
 * ONNX Runtime Web, or a Tauri/Electron native worker).
 */
export interface SegmentationOptions {
  /** Sample hint for deterministic studio portrait calibration in MVP mode */
  sampleKey?: "editorial-01" | "headshot-02" | "lookbook-03";
  /** Feather radius in mask pixels */
  featherPx?: number;
  /** Target canonical mask longest edge */
  resolution?: number;
}

export interface SegmentationResult {
  mask: LayerMask;
  confidence: number;
  providerId: string;
  durationMs: number;
}

export interface ISegmentationProvider {
  readonly id: string;
  readonly name: string;
  readonly mode: "simulated" | "mediapipe" | "onnx" | "worker";
  readonly supportedZones: ZoneId[];
  segmentZone(
    imageSrc: string,
    zone: ZoneId,
    options?: SegmentationOptions
  ): Promise<SegmentationResult>;
}

interface PortraitGeometry {
  face: { cx: number; cy: number; rx: number; ry: number };
  neck: { cx: number; cy: number; rx: number; ry: number };
  hands?: { cx: number; cy: number; rx: number; ry: number };
  leftEye: { cx: number; cy: number; rx: number; ry: number };
  rightEye: { cx: number; cy: number; rx: number; ry: number };
  torso: { cx: number; cy: number; rx: number; ry: number };
  hair: { cx: number; cy: number; rx: number; ry: number };
}

const SAMPLE_GEOMETRY: Record<"editorial-01" | "headshot-02" | "lookbook-03", PortraitGeometry> = {
  "editorial-01": {
    face: { cx: 0.49, cy: 0.245, rx: 0.115, ry: 0.125 },
    neck: { cx: 0.505, cy: 0.365, rx: 0.08, ry: 0.05 },
    hands: { cx: 0.49, cy: 0.885, rx: 0.26, ry: 0.095 },
    leftEye: { cx: 0.435, cy: 0.232, rx: 0.036, ry: 0.02 },
    rightEye: { cx: 0.538, cy: 0.218, rx: 0.036, ry: 0.02 },
    torso: { cx: 0.485, cy: 0.69, rx: 0.36, ry: 0.32 },
    hair: { cx: 0.495, cy: 0.23, rx: 0.22, ry: 0.21 },
  },
  "headshot-02": {
    face: { cx: 0.492, cy: 0.365, rx: 0.165, ry: 0.205 },
    neck: { cx: 0.495, cy: 0.615, rx: 0.14, ry: 0.11 },
    leftEye: { cx: 0.422, cy: 0.332, rx: 0.048, ry: 0.026 },
    rightEye: { cx: 0.568, cy: 0.33, rx: 0.048, ry: 0.026 },
    torso: { cx: 0.5, cy: 0.85, rx: 0.49, ry: 0.26 },
    hair: { cx: 0.495, cy: 0.295, rx: 0.22, ry: 0.23 },
  },
  "lookbook-03": {
    face: { cx: 0.525, cy: 0.26, rx: 0.072, ry: 0.12 },
    neck: { cx: 0.558, cy: 0.415, rx: 0.068, ry: 0.095 },
    leftEye: { cx: 0.502, cy: 0.228, rx: 0.024, ry: 0.017 },
    rightEye: { cx: 0.555, cy: 0.212, rx: 0.024, ry: 0.017 },
    torso: { cx: 0.57, cy: 0.72, rx: 0.23, ry: 0.33 },
    hair: { cx: 0.515, cy: 0.255, rx: 0.145, ry: 0.19 },
  },
};

const GENERIC_PORTRAIT_GEOMETRY: PortraitGeometry = {
  face: { cx: 0.5, cy: 0.3, rx: 0.16, ry: 0.19 },
  neck: { cx: 0.5, cy: 0.52, rx: 0.1, ry: 0.09 },
  leftEye: { cx: 0.435, cy: 0.275, rx: 0.04, ry: 0.023 },
  rightEye: { cx: 0.565, cy: 0.275, rx: 0.04, ry: 0.023 },
  torso: { cx: 0.5, cy: 0.78, rx: 0.4, ry: 0.28 },
  hair: { cx: 0.5, cy: 0.28, rx: 0.23, ry: 0.23 },
};

function drawSoftEllipse(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  e: { cx: number; cy: number; rx: number; ry: number },
  color: string,
  innerStop = 0.55
) {
  ctx.save();
  ctx.translate(e.cx * w, e.cy * h);
  ctx.scale(e.rx * w, e.ry * h);
  const grad = ctx.createRadialGradient(0, 0, innerStop, 0, 0, 1);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Computes a gentle skin-tone likelihood score (YCbCr heuristic) so imported
 * photos without explicit geometry still get plausible editable masks.
 */
function skinLikelihood(r: number, g: number, b: number): number {
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const dCb = (cb - 109) / 22;
  const dCr = (cr - 151) / 20;
  const dist2 = dCb * dCb + dCr * dCr;
  return clamp(Math.exp(-dist2 * 0.9), 0, 1);
}

/**
 * Default MVP segmentation provider.
 * Uses portrait-calibrated soft matte geometry combined with YCbCr skin-tone
 * refinement so masks feel natural immediately and can be painted over with
 * the brush tool. Ready to swap with MediaPipe/ONNX/local worker.
 */
export class LocalSimulatedSegmentationProvider implements ISegmentationProvider {
  readonly id = "rivas-simulated-v1";
  readonly name = "Segmentación local (MVP simulada)";
  readonly mode = "simulated" as const;
  readonly supportedZones: ZoneId[] = ["skin", "eyes", "clothing", "background"];

  async segmentZone(
    imageSrc: string,
    zone: ZoneId,
    options?: SegmentationOptions
  ): Promise<SegmentationResult> {
    const start = performance.now();
    const longest = options?.resolution ?? 288;
    const img = await loadImageElement(imageSrc);
    const scale = longest / Math.max(img.naturalWidth, img.naturalHeight, 1);
    const w = Math.max(64, Math.round(img.naturalWidth * scale));
    const h = Math.max(64, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("No se pudo inicializar el contexto de segmentación.");
    }

    const geo = options?.sampleKey
      ? SAMPLE_GEOMETRY[options.sampleKey]
      : GENERIC_PORTRAIT_GEOMETRY;

    // Sample pixel data for optional YCbCr refinement on skin zone
    const srcCanvas = document.createElement("canvas");
    srcCanvas.width = w;
    srcCanvas.height = h;
    const srcCtx = srcCanvas.getContext("2d");
    srcCtx?.drawImage(img, 0, 0, w, h);
    const srcPixels = srcCtx?.getImageData(0, 0, w, h).data;

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, w, h);

    if (zone === "skin") {
      drawSoftEllipse(ctx, w, h, geo.face, "rgba(255,255,255,1)", 0.58);
      drawSoftEllipse(ctx, w, h, geo.neck, "rgba(255,255,255,0.9)", 0.45);
      if (geo.hands) {
        drawSoftEllipse(ctx, w, h, geo.hands, "rgba(255,255,255,0.85)", 0.4);
      }
      // Exclude eyes sharply from skin softening so iris sharpness stays crisp
      ctx.globalCompositeOperation = "destination-out";
      drawSoftEllipse(
        ctx,
        w,
        h,
        { ...geo.leftEye, rx: geo.leftEye.rx * 1.1, ry: geo.leftEye.ry * 1.3 },
        "rgba(255,255,255,0.95)",
        0.5
      );
      drawSoftEllipse(
        ctx,
        w,
        h,
        { ...geo.rightEye, rx: geo.rightEye.rx * 1.1, ry: geo.rightEye.ry * 1.3 },
        "rgba(255,255,255,0.95)",
        0.5
      );
      ctx.globalCompositeOperation = "source-over";

      // Refine with YCbCr skin likelihood so hair & background fall off naturally
      if (srcPixels) {
        const maskImg = ctx.getImageData(0, 0, w, h);
        const m = maskImg.data;
        for (let i = 0; i < m.length; i += 4) {
          const prior = m[i] / 255;
          if (prior < 0.01) {
            m[i] = m[i + 1] = m[i + 2] = 0;
            m[i + 3] = 255;
            continue;
          }
          const skin = skinLikelihood(srcPixels[i], srcPixels[i + 1], srcPixels[i + 2]);
          const combined = prior * (0.35 + 0.65 * Math.pow(skin, 0.7));
          const val = Math.round(clamp(combined * 255, 0, 255));
          m[i] = m[i + 1] = m[i + 2] = val;
          m[i + 3] = 255;
        }
        ctx.putImageData(maskImg, 0, 0);
      }
    } else if (zone === "eyes") {
      drawSoftEllipse(ctx, w, h, geo.leftEye, "rgba(255,255,255,1)", 0.45);
      drawSoftEllipse(ctx, w, h, geo.rightEye, "rgba(255,255,255,1)", 0.45);
    } else if (zone === "clothing") {
      drawSoftEllipse(ctx, w, h, geo.torso, "rgba(255,255,255,1)", 0.62);
      ctx.globalCompositeOperation = "destination-out";
      drawSoftEllipse(ctx, w, h, geo.face, "rgba(255,255,255,1)", 0.65);
      drawSoftEllipse(ctx, w, h, geo.neck, "rgba(255,255,255,0.9)", 0.5);
      if (geo.hands) {
        drawSoftEllipse(ctx, w, h, geo.hands, "rgba(255,255,255,0.95)", 0.55);
      }
      ctx.globalCompositeOperation = "source-over";
      // Keep solid black backdrop where cutout erased alpha
      const maskImg = ctx.getImageData(0, 0, w, h);
      const m = maskImg.data;
      for (let i = 0; i < m.length; i += 4) {
        const val = Math.round((m[i] * m[i + 3]) / 255);
        m[i] = m[i + 1] = m[i + 2] = val;
        m[i + 3] = 255;
      }
      ctx.putImageData(maskImg, 0, 0);
    } else if (zone === "background") {
      // Start with full white background, carve out subject silhouette
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "destination-out";
      drawSoftEllipse(ctx, w, h, geo.hair, "rgba(255,255,255,1)", 0.55);
      drawSoftEllipse(ctx, w, h, geo.face, "rgba(255,255,255,1)", 0.65);
      drawSoftEllipse(ctx, w, h, geo.neck, "rgba(255,255,255,1)", 0.55);
      drawSoftEllipse(ctx, w, h, geo.torso, "rgba(255,255,255,1)", 0.62);
      ctx.globalCompositeOperation = "source-over";
      const maskImg = ctx.getImageData(0, 0, w, h);
      const m = maskImg.data;
      for (let i = 0; i < m.length; i += 4) {
        const val = Math.round((m[i] * m[i + 3]) / 255);
        m[i] = m[i + 1] = m[i + 2] = val;
        m[i + 3] = 255;
      }
      ctx.putImageData(maskImg, 0, 0);
    }

    // Subtle smoothing pass on the generated matte so edges are studio-grade
    const feather = options?.featherPx ?? 3;
    if (feather > 0) {
      const blurCanvas = document.createElement("canvas");
      blurCanvas.width = w;
      blurCanvas.height = h;
      const bctx = blurCanvas.getContext("2d");
      if (bctx) {
        bctx.fillStyle = "#000000";
        bctx.fillRect(0, 0, w, h);
        bctx.filter = `blur(${feather}px)`;
        bctx.drawImage(canvas, 0, 0);
        bctx.filter = "none";
        ctx.drawImage(blurCanvas, 0, 0);
      }
    }

    const mask: LayerMask = {
      enabled: true,
      overlayVisible: false,
      dataUrl: canvas.toDataURL("image/png"),
      width: w,
      height: h,
      source: "simulated-ai",
      zone,
      revision: 1,
    };

    return {
      mask,
      confidence: options?.sampleKey ? 0.94 : 0.72,
      providerId: this.id,
      durationMs: Math.round(performance.now() - start),
    };
  }
}

/**
 * Provider registry — lets desktop shells (Tauri/Electron) or future Web
 * Workers register a MediaPipe / ONNX / local GPU segmenter without modifying UI code.
 */
let activeProvider: ISegmentationProvider = new LocalSimulatedSegmentationProvider();

export function registerSegmentationProvider(provider: ISegmentationProvider): void {
  activeProvider = provider;
}

export function getActiveSegmentationProvider(): ISegmentationProvider {
  return activeProvider;
}

export async function segmentImageZone(
  imageSrc: string,
  zone: ZoneId,
  options?: SegmentationOptions
): Promise<SegmentationResult> {
  return activeProvider.segmentZone(imageSrc, zone, options);
}

/** Returns anchor positions for eye catchlights / background vignette centering */
export function getSamplePortraitAnchors(
  sampleKey?: "editorial-01" | "headshot-02" | "lookbook-03"
): PortraitGeometry {
  return sampleKey ? SAMPLE_GEOMETRY[sampleKey] : GENERIC_PORTRAIT_GEOMETRY;
}
