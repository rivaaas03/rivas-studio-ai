import { LayerMask, ZoneId } from "@/types/editor";
import { clamp, loadImageElement } from "@/lib/utils";
import type { FaceLandmarker, ImageSegmenter } from "@mediapipe/tasks-vision";

/**
 * Options passed to any segmentation backend (MediaPipe Tasks Vision,
 * simulated offline MVP, ONNX Runtime Web, or a Tauri/Electron native worker).
 */
export interface SegmentationOptions {
  /** Sample hint for deterministic studio portrait calibration in MVP fallback */
  sampleKey?: "editorial-01" | "headshot-02" | "lookbook-03";
  /** Feather radius in mask pixels */
  featherPx?: number;
  /** Target canonical mask longest edge */
  resolution?: number;
  /** Skip remote MediaPipe model loading (used for instant initial bootstrap) */
  preferLocal?: boolean;
}

export interface SegmentationResult {
  mask: LayerMask;
  confidence: number;
  providerId: string;
  durationMs: number;
  fallbackUsed?: boolean;
  fallbackReason?: string;
}

export interface SurgicalSkinMasksResult {
  /** Raw skin matte (face oval + optional neck/body skin, excluding hair/bg) */
  skinMask: LayerMask;
  /** Protection matte covering eyes, eyelashes padding, eyebrows, and lips */
  protectionMask: LayerMask;
  /** Final feathered surgical matte: skinMask - protectionMask */
  compositeMask: LayerMask;
  confidence: number;
  providerId: string;
  durationMs: number;
  fallbackUsed?: boolean;
  fallbackReason?: string;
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

// Official MediaPipe 468-landmark facial contour indices
const FACE_OVAL_INDICES = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
const LEFT_EYEBROW_INDICES = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const RIGHT_EYEBROW_INDICES = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
const LIPS_OUTER_INDICES = [
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409,
  270, 269, 267, 0, 37, 39, 40, 185,
];
const LEFT_EYE_INDICES = [
  33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246,
];
const RIGHT_EYE_INDICES = [
  362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398,
];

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

function skinLikelihood(r: number, g: number, b: number): number {
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const dCb = (cb - 109) / 22;
  const dCr = (cr - 151) / 20;
  const dist2 = dCb * dCb + dCr * dCr;
  return clamp(Math.exp(-dist2 * 0.9), 0, 1);
}

function featherCanvas(canvas: HTMLCanvasElement, featherPx: number): void {
  if (featherPx <= 0) return;
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const blurCanvas = document.createElement("canvas");
  blurCanvas.width = w;
  blurCanvas.height = h;
  const bctx = blurCanvas.getContext("2d");
  if (!bctx) return;
  bctx.fillStyle = "#000000";
  bctx.fillRect(0, 0, w, h);
  bctx.filter = `blur(${featherPx}px)`;
  bctx.drawImage(canvas, 0, 0);
  bctx.filter = "none";
  ctx.drawImage(blurCanvas, 0, 0);
}

function flattenMaskCanvas(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const flat = ctx.getImageData(0, 0, w, h);
  const fd = flat.data;
  for (let i = 0; i < fd.length; i += 4) {
    const v = Math.round((fd[i] * fd[i + 3]) / 255);
    fd[i] = fd[i + 1] = fd[i + 2] = v;
    fd[i + 3] = 255;
  }
  ctx.putImageData(flat, 0, 0);
}

function drawLandmarkPolygon(
  targetCtx: CanvasRenderingContext2D,
  landmarks: { x: number; y: number }[],
  indices: number[],
  w: number,
  h: number,
  strokePadPx = 0
): void {
  targetCtx.beginPath();
  indices.forEach((lmIdx, i) => {
    const pt = landmarks[lmIdx];
    if (!pt) return;
    const px = pt.x * w;
    const py = pt.y * h;
    if (i === 0) targetCtx.moveTo(px, py);
    else targetCtx.lineTo(px, py);
  });
  targetCtx.closePath();
  targetCtx.fill();
  if (strokePadPx > 0) {
    targetCtx.save();
    targetCtx.lineWidth = strokePadPx;
    targetCtx.lineJoin = "round";
    targetCtx.lineCap = "round";
    targetCtx.stroke();
    targetCtx.restore();
  }
}

/**
 * Default offline segmentation provider.
 * Uses portrait-calibrated soft matte geometry combined with YCbCr skin-tone
 * refinement so masks feel natural immediately and stay editable offline.
 */
export class LocalSimulatedSegmentationProvider implements ISegmentationProvider {
  readonly id = "rivas-simulated-v1";
  readonly name = "Segmentación local (Offline)";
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
      const maskImg = ctx.getImageData(0, 0, w, h);
      const m = maskImg.data;
      for (let i = 0; i < m.length; i += 4) {
        const val = Math.round((m[i] * m[i + 3]) / 255);
        m[i] = m[i + 1] = m[i + 2] = val;
        m[i + 3] = 255;
      }
      ctx.putImageData(maskImg, 0, 0);
    } else if (zone === "background") {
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

    featherCanvas(canvas, options?.featherPx ?? 3);

    return {
      mask: {
        enabled: true,
        overlayVisible: false,
        dataUrl: canvas.toDataURL("image/png"),
        width: w,
        height: h,
        feather: 0,
        expand: 0,
        source: "simulated-ai",
        zone,
        revision: 1,
      },
      confidence: options?.sampleKey ? 0.94 : 0.72,
      providerId: this.id,
      durationMs: Math.round(performance.now() - start),
    };
  }

  /**
   * Builds separate skinMask, protectionMask (eyes/eyebrows/eyelashes/lips),
   * and feathered compositeMask (skinMask - protectionMask) using calibrated geometry.
   */
  async buildSurgicalSkinMasks(
    imageSrc: string,
    options?: SegmentationOptions
  ): Promise<SurgicalSkinMasksResult> {
    const start = performance.now();
    const longest = options?.resolution ?? 320;
    const img = await loadImageElement(imageSrc);
    const scale = longest / Math.max(img.naturalWidth, img.naturalHeight, 1);
    const w = Math.max(64, Math.round(img.naturalWidth * scale));
    const h = Math.max(64, Math.round(img.naturalHeight * scale));

    const geo = options?.sampleKey
      ? SAMPLE_GEOMETRY[options.sampleKey]
      : GENERIC_PORTRAIT_GEOMETRY;

    const srcCanvas = document.createElement("canvas");
    srcCanvas.width = w;
    srcCanvas.height = h;
    const srcCtx = srcCanvas.getContext("2d");
    srcCtx?.drawImage(img, 0, 0, w, h);
    const srcPixels = srcCtx?.getImageData(0, 0, w, h).data;

    // 1. Skin matte (face + neck + optional hands refined by YCbCr likelihood)
    const skinCanvas = document.createElement("canvas");
    skinCanvas.width = w;
    skinCanvas.height = h;
    const sctx = skinCanvas.getContext("2d");
    if (!sctx) {
      throw new Error("No se pudo inicializar el lienzo de piel.");
    }
    sctx.fillStyle = "#000000";
    sctx.fillRect(0, 0, w, h);
    drawSoftEllipse(sctx, w, h, geo.face, "rgba(255,255,255,1)", 0.58);
    drawSoftEllipse(sctx, w, h, geo.neck, "rgba(255,255,255,0.9)", 0.45);
    if (geo.hands) {
      drawSoftEllipse(sctx, w, h, geo.hands, "rgba(255,255,255,0.85)", 0.4);
    }
    if (srcPixels) {
      const maskImg = sctx.getImageData(0, 0, w, h);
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
      sctx.putImageData(maskImg, 0, 0);
    }

    // 2. Protection matte: eyes + eyelash padding, eyebrows, and lips
    const protCanvas = document.createElement("canvas");
    protCanvas.width = w;
    protCanvas.height = h;
    const pctx = protCanvas.getContext("2d");
    if (!pctx) {
      throw new Error("No se pudo inicializar la máscara de protección.");
    }
    pctx.fillStyle = "#000000";
    pctx.fillRect(0, 0, w, h);

    // Eyes with slight vertical/horizontal margin for eyelashes
    drawSoftEllipse(
      pctx,
      w,
      h,
      { ...geo.leftEye, rx: geo.leftEye.rx * 1.18, ry: geo.leftEye.ry * 1.45 },
      "rgba(255,255,255,1)",
      0.55
    );
    drawSoftEllipse(
      pctx,
      w,
      h,
      { ...geo.rightEye, rx: geo.rightEye.rx * 1.18, ry: geo.rightEye.ry * 1.45 },
      "rgba(255,255,255,1)",
      0.55
    );
    // Eyebrows estimated just above eyes
    drawSoftEllipse(
      pctx,
      w,
      h,
      {
        cx: geo.leftEye.cx,
        cy: geo.leftEye.cy - geo.leftEye.ry * 1.55,
        rx: geo.leftEye.rx * 1.25,
        ry: geo.leftEye.ry * 0.8,
      },
      "rgba(255,255,255,0.98)",
      0.5
    );
    drawSoftEllipse(
      pctx,
      w,
      h,
      {
        cx: geo.rightEye.cx,
        cy: geo.rightEye.cy - geo.rightEye.ry * 1.55,
        rx: geo.rightEye.rx * 1.25,
        ry: geo.rightEye.ry * 0.8,
      },
      "rgba(255,255,255,0.98)",
      0.5
    );
    // Lips estimated at lower third of face oval
    const mouthCx = (geo.leftEye.cx + geo.rightEye.cx) * 0.5;
    const mouthCy = geo.face.cy + geo.face.ry * 0.42;
    drawSoftEllipse(
      pctx,
      w,
      h,
      {
        cx: mouthCx,
        cy: mouthCy,
        rx: geo.face.rx * 0.34,
        ry: geo.face.ry * 0.14,
      },
      "rgba(255,255,255,0.98)",
      0.52
    );
    featherCanvas(protCanvas, Math.max(2.6, w * 0.01));

    // 3. Composite surgical mask = skinMask - protectionMask + soft feather
    const compCanvas = document.createElement("canvas");
    compCanvas.width = w;
    compCanvas.height = h;
    const cctx = compCanvas.getContext("2d");
    if (!cctx) {
      throw new Error("No se pudo componer la máscara de piel.");
    }
    cctx.drawImage(skinCanvas, 0, 0);
    cctx.save();
    cctx.globalCompositeOperation = "destination-out";
    cctx.drawImage(protCanvas, 0, 0);
    cctx.restore();
    flattenMaskCanvas(cctx, w, h);
    featherCanvas(compCanvas, options?.featherPx ?? 2.8);

    const baseMeta = {
      enabled: true,
      overlayVisible: false,
      width: w,
      height: h,
      source: "simulated-ai" as const,
      zone: "skin" as const,
      revision: 1,
    };

    return {
      skinMask: {
        ...baseMeta,
        dataUrl: skinCanvas.toDataURL("image/png"),
        feather: 12,
        expand: 0,
      },
      protectionMask: {
        ...baseMeta,
        dataUrl: protCanvas.toDataURL("image/png"),
        feather: 8,
        expand: 0,
      },
      compositeMask: {
        ...baseMeta,
        dataUrl: compCanvas.toDataURL("image/png"),
        feather: 16,
        expand: 0,
      },
      confidence: options?.sampleKey ? 0.92 : 0.7,
      providerId: this.id,
      durationMs: Math.round(performance.now() - start),
    };
  }
}

/**
 * Real MediaPipe Tasks Vision segmentation provider.
 * Uses Selfie Multiclass ImageSegmenter for skin (face + body), clothing, and background,
 * and FaceLandmarker for accurate eye contour polygons. Automatically falls back to
 * LocalSimulatedSegmentationProvider if WASM/models cannot load or no face is detected.
 */
export class MediaPipeSegmentationProvider implements ISegmentationProvider {
  readonly id = "mediapipe-tasks-vision";
  readonly name = "MediaPipe Tasks Vision (IA Real)";
  readonly mode = "mediapipe" as const;
  readonly supportedZones: ZoneId[] = ["skin", "eyes", "clothing", "background"];

  private readonly fallback = new LocalSimulatedSegmentationProvider();
  private segmenterPromise: Promise<ImageSegmenter> | null = null;
  private landmarkerPromise: Promise<FaceLandmarker> | null = null;

  private async getImageSegmenter(): Promise<ImageSegmenter> {
    if (!this.segmenterPromise) {
      this.segmenterPromise = (async () => {
        const vision = await import("@mediapipe/tasks-vision");
        const wasm = await vision.FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm"
        );
        return vision.ImageSegmenter.createFromOptions(wasm, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite",
            delegate: "GPU",
          },
          runningMode: "IMAGE",
          outputCategoryMask: true,
          outputConfidenceMasks: false,
        }).catch(() =>
          vision.ImageSegmenter.createFromOptions(wasm, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite",
              delegate: "CPU",
            },
            runningMode: "IMAGE",
            outputCategoryMask: true,
            outputConfidenceMasks: false,
          })
        );
      })();
    }
    try {
      return await this.segmenterPromise;
    } catch (err) {
      this.segmenterPromise = null;
      throw err;
    }
  }

  private async getFaceLandmarker(): Promise<FaceLandmarker> {
    if (!this.landmarkerPromise) {
      this.landmarkerPromise = (async () => {
        const vision = await import("@mediapipe/tasks-vision");
        const wasm = await vision.FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm"
        );
        return vision.FaceLandmarker.createFromOptions(wasm, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "IMAGE",
          numFaces: 1,
        }).catch(() =>
          vision.FaceLandmarker.createFromOptions(wasm, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
              delegate: "CPU",
            },
            runningMode: "IMAGE",
            numFaces: 1,
          })
        );
      })();
    }
    try {
      return await this.landmarkerPromise;
    } catch (err) {
      this.landmarkerPromise = null;
      throw err;
    }
  }

  async segmentZone(
    imageSrc: string,
    zone: ZoneId,
    options?: SegmentationOptions
  ): Promise<SegmentationResult> {
    if (options?.preferLocal || typeof window === "undefined") {
      return this.fallback.segmentZone(imageSrc, zone, options);
    }

    const start = performance.now();
    try {
      const img = await loadImageElement(imageSrc);
      const longest = options?.resolution ?? 320;
      const scale = longest / Math.max(img.naturalWidth, img.naturalHeight, 1);
      const w = Math.max(64, Math.round(img.naturalWidth * scale));
      const h = Math.max(64, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Contexto Canvas no disponible");
      }

      const drawLandmarkPolygon = (
        targetCtx: CanvasRenderingContext2D,
        landmarks: { x: number; y: number }[],
        indices: number[]
      ) => {
        targetCtx.beginPath();
        indices.forEach((lmIdx, i) => {
          const pt = landmarks[lmIdx];
          if (!pt) return;
          const px = pt.x * w;
          const py = pt.y * h;
          if (i === 0) targetCtx.moveTo(px, py);
          else targetCtx.lineTo(px, py);
        });
        targetCtx.closePath();
        targetCtx.fill();
      };

      if (zone === "eyes") {
        const landmarker = await this.getFaceLandmarker();
        const detection = landmarker.detect(img);
        const landmarks = detection.faceLandmarks?.[0];
        if (!landmarks || landmarks.length < 400) {
          const fb = await this.fallback.segmentZone(imageSrc, zone, options);
          return {
            ...fb,
            fallbackUsed: true,
            fallbackReason: "No se detectó rostro con MediaPipe — se usó máscara estimada.",
          };
        }

        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#ffffff";
        drawLandmarkPolygon(ctx, landmarks, LEFT_EYE_INDICES);
        drawLandmarkPolygon(ctx, landmarks, RIGHT_EYE_INDICES);
        featherCanvas(canvas, options?.featherPx ?? 2);

        return {
          mask: {
            enabled: true,
            overlayVisible: false,
            dataUrl: canvas.toDataURL("image/png"),
            width: w,
            height: h,
            feather: 8,
            expand: 6,
            source: "mediapipe",
            zone,
            revision: 1,
          },
          confidence: 0.97,
          providerId: this.id,
          durationMs: Math.round(performance.now() - start),
        };
      }

      if (zone === "skin") {
        // Run FaceLandmarker + ImageSegmenter together for surgical skin matte:
        // Face oval (forehead, cheeks, chin) + neck/body skin, EXCLUDING eyes, eyebrows, and lips.
        const [landmarkerRes, segmenterRes] = await Promise.allSettled([
          this.getFaceLandmarker().then((lm) => lm.detect(img)),
          this.getImageSegmenter().then((seg) => seg.segment(img)),
        ]);

        const landmarks =
          landmarkerRes.status === "fulfilled"
            ? landmarkerRes.value.faceLandmarks?.[0]
            : undefined;
        const categoryMask =
          segmenterRes.status === "fulfilled"
            ? segmenterRes.value.categoryMask
            : undefined;

        if (!landmarks && !categoryMask) {
          const fb = await this.fallback.segmentZone(imageSrc, zone, options);
          return {
            ...fb,
            fallbackUsed: true,
            fallbackReason:
              "No se detectó rostro ni piel con MediaPipe — se usó máscara de respaldo.",
          };
        }

        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, w, h);

        // 1. Add body-skin & face-skin from ImageSegmenter (neck, hands, arms)
        if (categoryMask) {
          const mw = categoryMask.width;
          const mh = categoryMask.height;
          const cats = categoryMask.getAsUint8Array();
          const segCanvas = document.createElement("canvas");
          segCanvas.width = mw;
          segCanvas.height = mh;
          const sctx = segCanvas.getContext("2d");
          if (sctx) {
            const outImg = sctx.createImageData(mw, mh);
            const out = outImg.data;
            for (let i = 0; i < cats.length; i++) {
              const cat = cats[i];
              const isSkin = cat === 2 || cat === 3;
              const p = i * 4;
              out[p] = isSkin ? 255 : 0;
              out[p + 1] = isSkin ? 255 : 0;
              out[p + 2] = isSkin ? 255 : 0;
              out[p + 3] = 255;
            }
            sctx.putImageData(outImg, 0, 0);
            ctx.drawImage(segCanvas, 0, 0, w, h);
          }
          categoryMask.close();
        }

        // 2. Refine with exact FaceLandmarker face oval (forehead, cheeks, chin)
        if (landmarks && landmarks.length >= 455) {
          const faceMask = document.createElement("canvas");
          faceMask.width = w;
          faceMask.height = h;
          const fctx = faceMask.getContext("2d");
          if (fctx) {
            fctx.fillStyle = "#ffffff";
            drawLandmarkPolygon(fctx, landmarks, FACE_OVAL_INDICES);
            // Composite face oval safely via screen (keeps neck/body skin + exact oval)
            ctx.save();
            ctx.globalCompositeOperation = "lighten";
            ctx.drawImage(faceMask, 0, 0);
            ctx.restore();
          }

          // 3. Strictly exclude eyes, eyebrows, and lips so retouch preserves sharpness
          const exclCanvas = document.createElement("canvas");
          exclCanvas.width = w;
          exclCanvas.height = h;
          const ectx = exclCanvas.getContext("2d");
          if (ectx) {
            ectx.fillStyle = "#ffffff";
            drawLandmarkPolygon(ectx, landmarks, LEFT_EYE_INDICES);
            drawLandmarkPolygon(ectx, landmarks, RIGHT_EYE_INDICES);
            drawLandmarkPolygon(ectx, landmarks, LEFT_EYEBROW_INDICES);
            drawLandmarkPolygon(ectx, landmarks, RIGHT_EYEBROW_INDICES);
            drawLandmarkPolygon(ectx, landmarks, LIPS_OUTER_INDICES);
            // Slightly pad exclusion zones so halos don't creep onto eyelashes or lips
            featherCanvas(exclCanvas, 3.2);
            ctx.save();
            ctx.globalCompositeOperation = "destination-out";
            ctx.drawImage(exclCanvas, 0, 0);
            ctx.restore();

            // Re-flatten alpha onto pure black background
            const flat = ctx.getImageData(0, 0, w, h);
            const fd = flat.data;
            for (let i = 0; i < fd.length; i += 4) {
              const v = Math.round((fd[i] * fd[i + 3]) / 255);
              fd[i] = fd[i + 1] = fd[i + 2] = v;
              fd[i + 3] = 255;
            }
            ctx.putImageData(flat, 0, 0);
          }
        }

        featherCanvas(canvas, options?.featherPx ?? 2.4);

        return {
          mask: {
            enabled: true,
            overlayVisible: false,
            dataUrl: canvas.toDataURL("image/png"),
            width: w,
            height: h,
            feather: 14,
            expand: 0,
            source: "mediapipe",
            zone,
            revision: 1,
          },
          confidence: landmarks ? 0.96 : 0.9,
          providerId: this.id,
          durationMs: Math.round(performance.now() - start),
        };
      }

      // Multiclass segmentation for clothing (4) and background (0)
      const segmenter = await this.getImageSegmenter();
      const result = segmenter.segment(img);
      const categoryMask = result.categoryMask;
      if (!categoryMask) {
        throw new Error("categoryMask vacía");
      }

      const mw = categoryMask.width;
      const mh = categoryMask.height;
      const cats = categoryMask.getAsUint8Array();

      const rawCanvas = document.createElement("canvas");
      rawCanvas.width = mw;
      rawCanvas.height = mh;
      const rctx = rawCanvas.getContext("2d");
      if (!rctx) throw new Error("Contexto temporal no disponible");

      const outImg = rctx.createImageData(mw, mh);
      const out = outImg.data;
      let activePixels = 0;

      for (let i = 0; i < cats.length; i++) {
        const cat = cats[i];
        const match = zone === "background" ? cat === 0 : cat === 4;
        const val = match ? 255 : 0;
        if (match) activePixels += 1;
        const p = i * 4;
        out[p] = val;
        out[p + 1] = val;
        out[p + 2] = val;
        out[p + 3] = 255;
      }

      rctx.putImageData(outImg, 0, 0);
      categoryMask.close();

      const coverage = activePixels / Math.max(1, cats.length);
      if (coverage < 0.008) {
        const fb = await this.fallback.segmentZone(imageSrc, zone, options);
        return {
          ...fb,
          fallbackUsed: true,
          fallbackReason:
            "MediaPipe no encontró la zona en el encuadre — se usó máscara de respaldo.",
        };
      }

      ctx.drawImage(rawCanvas, 0, 0, w, h);
      featherCanvas(canvas, options?.featherPx ?? (zone === "background" ? 3.2 : 2.5));

      return {
        mask: {
          enabled: true,
          overlayVisible: false,
          dataUrl: canvas.toDataURL("image/png"),
          width: w,
          height: h,
          feather: zone === "background" ? 18 : 10,
          expand: 0,
          source: "mediapipe",
          zone,
          revision: 1,
        },
        confidence: 0.95,
        providerId: this.id,
        durationMs: Math.round(performance.now() - start),
      };
    } catch {
      const fb = await this.fallback.segmentZone(imageSrc, zone, options);
      return {
        ...fb,
        fallbackUsed: true,
        fallbackReason: "MediaPipe no disponible offline — fallback local aplicado.",
      };
    }
  }

  /**
   * Builds separate surgical masks via MediaPipe FaceLandmarker + Selfie Multiclass Segmenter:
   * - skinMask: face oval + neck/body skin (excluding hair, clothing, background)
   * - protectionMask: eyes (with eyelash stroke pad), eyebrows, and lips
   * - compositeMask: skinMask - protectionMask with soft feather for invisible transitions
   */
  async buildSurgicalSkinMasks(
    imageSrc: string,
    options?: SegmentationOptions
  ): Promise<SurgicalSkinMasksResult> {
    if (options?.preferLocal || typeof window === "undefined") {
      return this.fallback.buildSurgicalSkinMasks(imageSrc, options);
    }

    const start = performance.now();
    try {
      const img = await loadImageElement(imageSrc);
      const longest = options?.resolution ?? 320;
      const scale = longest / Math.max(img.naturalWidth, img.naturalHeight, 1);
      const w = Math.max(64, Math.round(img.naturalWidth * scale));
      const h = Math.max(64, Math.round(img.naturalHeight * scale));

      const [landmarkerRes, segmenterRes] = await Promise.allSettled([
        this.getFaceLandmarker().then((lm) => lm.detect(img)),
        this.getImageSegmenter().then((seg) => seg.segment(img)),
      ]);

      const landmarks =
        landmarkerRes.status === "fulfilled"
          ? landmarkerRes.value.faceLandmarks?.[0]
          : undefined;
      const categoryMask =
        segmenterRes.status === "fulfilled"
          ? segmenterRes.value.categoryMask
          : undefined;

      if (!landmarks && !categoryMask) {
        const fb = await this.fallback.buildSurgicalSkinMasks(imageSrc, options);
        return {
          ...fb,
          fallbackUsed: true,
          fallbackReason:
            "No se detectó rostro ni piel con MediaPipe — se usó máscara quirúrgica de respaldo.",
        };
      }

      // 1. Raw skin mask canvas (face-skin + body-skin + exact face oval)
      const skinCanvas = document.createElement("canvas");
      skinCanvas.width = w;
      skinCanvas.height = h;
      const sctx = skinCanvas.getContext("2d");
      if (!sctx) {
        throw new Error("Contexto de piel no disponible.");
      }
      sctx.fillStyle = "#000000";
      sctx.fillRect(0, 0, w, h);

      if (categoryMask) {
        const mw = categoryMask.width;
        const mh = categoryMask.height;
        const cats = categoryMask.getAsUint8Array();
        const segCanvas = document.createElement("canvas");
        segCanvas.width = mw;
        segCanvas.height = mh;
        const mctx = segCanvas.getContext("2d");
        if (mctx) {
          const outImg = mctx.createImageData(mw, mh);
          const out = outImg.data;
          for (let i = 0; i < cats.length; i++) {
            const cat = cats[i];
            const isSkin = cat === 2 || cat === 3;
            const p = i * 4;
            out[p] = isSkin ? 255 : 0;
            out[p + 1] = isSkin ? 255 : 0;
            out[p + 2] = isSkin ? 255 : 0;
            out[p + 3] = 255;
          }
          mctx.putImageData(outImg, 0, 0);
          sctx.drawImage(segCanvas, 0, 0, w, h);
        }
        categoryMask.close();
      }

      if (landmarks && landmarks.length >= 455) {
        const faceMask = document.createElement("canvas");
        faceMask.width = w;
        faceMask.height = h;
        const fctx = faceMask.getContext("2d");
        if (fctx) {
          fctx.fillStyle = "#000000";
          fctx.fillRect(0, 0, w, h);
          fctx.fillStyle = "#ffffff";
          drawLandmarkPolygon(fctx, landmarks, FACE_OVAL_INDICES, w, h);
          sctx.save();
          sctx.globalCompositeOperation = "lighten";
          sctx.drawImage(faceMask, 0, 0);
          sctx.restore();
        }
      }

      // 2. Protection mask: eyes (with stroke pad for eyelashes), eyebrows, and lips
      const protCanvas = document.createElement("canvas");
      protCanvas.width = w;
      protCanvas.height = h;
      const pctx = protCanvas.getContext("2d");
      if (!pctx) {
        throw new Error("Contexto de protección no disponible.");
      }
      pctx.fillStyle = "#000000";
      pctx.fillRect(0, 0, w, h);

      if (landmarks && landmarks.length >= 455) {
        const eyelashPad = Math.max(2, Math.round(w * 0.01));
        const browLipPad = Math.max(1.5, Math.round(w * 0.006));
        pctx.fillStyle = "#ffffff";
        pctx.strokeStyle = "#ffffff";
        drawLandmarkPolygon(pctx, landmarks, LEFT_EYE_INDICES, w, h, eyelashPad);
        drawLandmarkPolygon(pctx, landmarks, RIGHT_EYE_INDICES, w, h, eyelashPad);
        drawLandmarkPolygon(pctx, landmarks, LEFT_EYEBROW_INDICES, w, h, browLipPad);
        drawLandmarkPolygon(pctx, landmarks, RIGHT_EYEBROW_INDICES, w, h, browLipPad);
        drawLandmarkPolygon(pctx, landmarks, LIPS_OUTER_INDICES, w, h, browLipPad);
        featherCanvas(protCanvas, Math.max(3.2, w * 0.011));
      } else {
        // Fallback protection geometry if only ImageSegmenter succeeded
        const geo = options?.sampleKey
          ? SAMPLE_GEOMETRY[options.sampleKey]
          : GENERIC_PORTRAIT_GEOMETRY;
        drawSoftEllipse(
          pctx,
          w,
          h,
          { ...geo.leftEye, rx: geo.leftEye.rx * 1.18, ry: geo.leftEye.ry * 1.45 },
          "rgba(255,255,255,1)",
          0.55
        );
        drawSoftEllipse(
          pctx,
          w,
          h,
          { ...geo.rightEye, rx: geo.rightEye.rx * 1.18, ry: geo.rightEye.ry * 1.45 },
          "rgba(255,255,255,1)",
          0.55
        );
        featherCanvas(protCanvas, Math.max(2.8, w * 0.01));
      }

      // 3. Final surgical composite: skinMask - protectionMask + soft feather
      const compCanvas = document.createElement("canvas");
      compCanvas.width = w;
      compCanvas.height = h;
      const cctx = compCanvas.getContext("2d");
      if (!cctx) {
        throw new Error("Contexto compuesto de piel no disponible.");
      }
      cctx.drawImage(skinCanvas, 0, 0);
      cctx.save();
      cctx.globalCompositeOperation = "destination-out";
      cctx.drawImage(protCanvas, 0, 0);
      cctx.restore();
      flattenMaskCanvas(cctx, w, h);
      featherCanvas(compCanvas, options?.featherPx ?? 2.8);

      const baseMeta = {
        enabled: true,
        overlayVisible: false,
        width: w,
        height: h,
        source: "mediapipe" as const,
        zone: "skin" as const,
        revision: 1,
      };

      return {
        skinMask: {
          ...baseMeta,
          dataUrl: skinCanvas.toDataURL("image/png"),
          feather: 12,
          expand: 0,
        },
        protectionMask: {
          ...baseMeta,
          dataUrl: protCanvas.toDataURL("image/png"),
          feather: 8,
          expand: 0,
        },
        compositeMask: {
          ...baseMeta,
          dataUrl: compCanvas.toDataURL("image/png"),
          feather: 16,
          expand: 0,
        },
        confidence: landmarks ? 0.97 : 0.89,
        providerId: this.id,
        durationMs: Math.round(performance.now() - start),
      };
    } catch {
      const fb = await this.fallback.buildSurgicalSkinMasks(imageSrc, options);
      return {
        ...fb,
        fallbackUsed: true,
        fallbackReason: "MediaPipe no disponible offline — fallback local aplicado.",
      };
    }
  }
}

/**
 * Provider registry — defaults to real MediaPipe Tasks Vision with clean
 * automatic fallback to LocalSimulatedSegmentationProvider when offline or if no face is found.
 */
const simulatedProvider = new LocalSimulatedSegmentationProvider();
const mediaPipeProvider = new MediaPipeSegmentationProvider();

let activeProvider: ISegmentationProvider = mediaPipeProvider;

export function registerSegmentationProvider(provider: ISegmentationProvider): void {
  activeProvider = provider;
}

export function setSegmentationProviderMode(mode: "mediapipe" | "simulated"): ISegmentationProvider {
  activeProvider = mode === "mediapipe" ? mediaPipeProvider : simulatedProvider;
  return activeProvider;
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

// In-memory cache of paired surgical skin + protection masks (FIFO capped at 6 entries)
const MAX_SURGICAL_CACHE = 6;
const surgicalSkinMaskCache = new Map<
  string,
  { src: string; result: SurgicalSkinMasksResult }
>();

function makeSurgicalCacheKey(
  imageSrc: string,
  mode: "mediapipe" | "simulated",
  options?: SegmentationOptions
): string {
  const res = options?.resolution ?? 320;
  const sample = options?.sampleKey ?? "custom";
  const prefix = imageSrc.slice(0, 64);
  const suffix = imageSrc.slice(-32);
  return `${mode}:${sample}:${res}:${imageSrc.length}:${prefix}:${suffix}`;
}

/**
 * Generates and caches surgical skin masks (skinMask, protectionMask, compositeMask).
 * Subtracts eyes, eyelashes, eyebrows, and lips from skin with soft feathering.
 */
export async function generateSurgicalSkinMasks(
  imageSrc: string,
  options?: SegmentationOptions
): Promise<SurgicalSkinMasksResult> {
  const useLocal = options?.preferLocal || activeProvider.mode === "simulated";
  const mode: "mediapipe" | "simulated" = useLocal ? "simulated" : "mediapipe";
  const key = makeSurgicalCacheKey(imageSrc, mode, options);

  const cached = surgicalSkinMaskCache.get(key);
  if (cached) {
    return {
      ...cached.result,
      skinMask: { ...cached.result.skinMask },
      protectionMask: { ...cached.result.protectionMask },
      compositeMask: { ...cached.result.compositeMask },
    };
  }

  const result = useLocal
    ? await simulatedProvider.buildSurgicalSkinMasks(imageSrc, options)
    : await mediaPipeProvider.buildSurgicalSkinMasks(imageSrc, options);

  if (surgicalSkinMaskCache.size >= MAX_SURGICAL_CACHE) {
    const oldestKey = surgicalSkinMaskCache.keys().next().value;
    if (oldestKey) surgicalSkinMaskCache.delete(oldestKey);
  }
  surgicalSkinMaskCache.set(key, { src: imageSrc, result });

  return {
    ...result,
    skinMask: { ...result.skinMask },
    protectionMask: { ...result.protectionMask },
    compositeMask: { ...result.compositeMask },
  };
}

/** Evicts surgical skin masks belonging to photos outside the active neighbor window. */
export function pruneSurgicalSkinMaskCache(keepSrcs: Set<string>): void {
  for (const [key, entry] of surgicalSkinMaskCache.entries()) {
    if (!keepSrcs.has(entry.src)) {
      surgicalSkinMaskCache.delete(key);
    }
  }
}

/** Clears all cached surgical skin masks on unmount. */
export function clearSurgicalSkinMaskCache(): void {
  surgicalSkinMaskCache.clear();
}

/** Returns anchor positions for eye catchlights / background vignette centering */
export function getSamplePortraitAnchors(
  sampleKey?: "editorial-01" | "headshot-02" | "lookbook-03"
): PortraitGeometry {
  return sampleKey ? SAMPLE_GEOMETRY[sampleKey] : GENERIC_PORTRAIT_GEOMETRY;
}

