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

// Official MediaPipe 468-landmark eye contour indices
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

        const drawPolygon = (indices: number[]) => {
          ctx.beginPath();
          indices.forEach((lmIdx, i) => {
            const pt = landmarks[lmIdx];
            const px = pt.x * w;
            const py = pt.y * h;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.closePath();
          ctx.fill();
        };

        drawPolygon(LEFT_EYE_INDICES);
        drawPolygon(RIGHT_EYE_INDICES);
        featherCanvas(canvas, options?.featherPx ?? 2.2);

        return {
          mask: {
            enabled: true,
            overlayVisible: false,
            dataUrl: canvas.toDataURL("image/png"),
            width: w,
            height: h,
            feather: 0,
            expand: 0,
            source: "mediapipe",
            zone,
            revision: 1,
          },
          confidence: 0.96,
          providerId: this.id,
          durationMs: Math.round(performance.now() - start),
        };
      }

      // Multiclass segmentation for skin (2=body-skin, 3=face-skin), clothing (4), background (0)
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
        let match = false;
        if (zone === "background") match = cat === 0;
        else if (zone === "skin") match = cat === 2 || cat === 3;
        else if (zone === "clothing") match = cat === 4;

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

      // If no meaningful region detected, gracefully fall back to local calibrated matte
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
      featherCanvas(canvas, options?.featherPx ?? 2.5);

      return {
        mask: {
          enabled: true,
          overlayVisible: false,
          dataUrl: canvas.toDataURL("image/png"),
          width: w,
          height: h,
          feather: 0,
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

/** Returns anchor positions for eye catchlights / background vignette centering */
export function getSamplePortraitAnchors(
  sampleKey?: "editorial-01" | "headshot-02" | "lookbook-03"
): PortraitGeometry {
  return sampleKey ? SAMPLE_GEOMETRY[sampleKey] : GENERIC_PORTRAIT_GEOMETRY;
}
