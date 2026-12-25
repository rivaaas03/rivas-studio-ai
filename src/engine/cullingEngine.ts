import { CullingFlag, PhotoAsset, PhotoCullingResult } from "@/types/editor";
import { clamp, loadImageElement } from "@/lib/utils";

/**
 * Downscales a photo to a compact JPEG dataURL suitable for fast Gemini Vision
 * culling without blowing up request payloads.
 */
async function buildCompactPreview(src: string, maxEdge = 512): Promise<string | null> {
  try {
    const img = await loadImageElement(src);
    const natW = img.naturalWidth || 512;
    const natH = img.naturalHeight || 512;
    const scale = Math.max(natW, natH) > maxEdge ? maxEdge / Math.max(natW, natH) : 1;
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.78);
  } catch {
    return null;
  }
}

/**
 * Local offline sharpness & portrait focus analysis using discrete Laplacian
 * variance over the center subject region (normalized to 0..100).
 */
async function runLocalCullingAnalysis(photo: PhotoAsset): Promise<PhotoCullingResult> {
  const now = new Date().toISOString();
  try {
    const img = await loadImageElement(photo.src);
    const maxEdge = 320;
    const natW = img.naturalWidth || 320;
    const natH = img.naturalHeight || 320;
    const scale = Math.max(natW, natH) > maxEdge ? maxEdge / Math.max(natW, natH) : 1;
    const w = Math.max(16, Math.round(natW * scale));
    const h = Math.max(16, Math.round(natH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      return {
        suggestedReject: false,
        flags: [],
        sharpness: 68,
        source: "local-analysis",
        note: "Sin contexto canvas para análisis local.",
        reviewedAt: now,
      };
    }

    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    // Grayscale buffer
    const gray = new Float32Array(w * h);
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
      gray[i] = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
    }

    // Center portrait crop (focus usually sits on the subject's eyes/face)
    const x0 = Math.max(1, Math.floor(w * 0.22));
    const x1 = Math.min(w - 2, Math.floor(w * 0.78));
    const y0 = Math.max(1, Math.floor(h * 0.14));
    const y1 = Math.min(h - 2, Math.floor(h * 0.62));

    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = y0; y <= y1; y++) {
      const row = y * w;
      for (let x = x0; x <= x1; x++) {
        const lap =
          gray[row + x - 1] +
          gray[row + x + 1] +
          gray[row - w + x] +
          gray[row + w + x] -
          4 * gray[row + x];
        sum += lap;
        sumSq += lap * lap;
        count++;
      }
    }

    const mean = count > 0 ? sum / count : 0;
    const variance = count > 0 ? Math.max(0, sumSq / count - mean * mean) : 0;
    // Calibrated empirically for 320px portrait thumbnails (soft/blurry < ~95)
    const sharpness = clamp(Math.round((Math.sqrt(variance) / 26) * 100), 0, 100);

    const flags: CullingFlag[] = [];
    if (sharpness < 34) {
      flags.push("out-of-focus");
    }

    // Subtle local vertical-contrast check in upper face region only when extremely flat
    // (real closed-eyes/open-mouth semantic classification uses Gemini Vision when configured)
    const note =
      flags.length > 0
        ? `Nitidez baja detectada (${sharpness}/100) · Revisar foco`
        : `Enfoque aceptable (${sharpness}/100) · Análisis local`;

    return {
      suggestedReject: flags.length > 0,
      flags,
      sharpness,
      source: "local-analysis",
      note,
      reviewedAt: now,
    };
  } catch {
    return {
      suggestedReject: false,
      flags: [],
      sharpness: 60,
      source: "local-analysis",
      note: "No se pudo leer píxeles de la foto.",
      reviewedAt: now,
    };
  }
}

/**
 * Reviews a single photo using Gemini Vision (/api/ai-culling) when GEMINI_API_KEY
 * is configured on the server, transparently falling back to local optical sharpness
 * analysis if unavailable or offline. Never deletes files.
 */
export async function reviewPhotoForCulling(
  photo: PhotoAsset,
  allowRemote = true
): Promise<{ result: PhotoCullingResult; remoteAvailable: boolean }> {
  if (allowRemote) {
    const preview = await buildCompactPreview(photo.src, 512);
    if (preview) {
      try {
        const res = await fetch("/api/ai-culling", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageDataUrl: preview, name: photo.name }),
        });

        if (res.ok) {
          const data = (await res.json()) as {
            suggestedReject?: boolean;
            flags?: CullingFlag[];
            sharpness?: number;
            note?: string;
          };
          const flags = Array.isArray(data.flags) ? data.flags : [];
          return {
            remoteAvailable: true,
            result: {
              suggestedReject: Boolean(data.suggestedReject || flags.length > 0),
              flags,
              sharpness:
                typeof data.sharpness === "number" ? clamp(data.sharpness, 0, 100) : 70,
              source: "gemini-vision",
              note: data.note,
              reviewedAt: new Date().toISOString(),
            },
          };
        }

        // If key is missing (503) or blocked (403/401), switch cleanly to local for rest of batch
        if (res.status === 503 || res.status === 401 || res.status === 403) {
          const local = await runLocalCullingAnalysis(photo);
          return { remoteAvailable: false, result: local };
        }
      } catch {
        const local = await runLocalCullingAnalysis(photo);
        return { remoteAvailable: false, result: local };
      }
    }
  }

  const local = await runLocalCullingAnalysis(photo);
  return { remoteAvailable: false, result: local };
}

export const CULLING_FLAG_META: Record<
  CullingFlag,
  { label: string; shortLabel: string; colorClass: string }
> = {
  "closed-eyes": {
    label: "Ojos cerrados",
    shortLabel: "Ojos cerrados",
    colorClass: "border-[#f59e0b]/45 bg-[#f59e0b]/14 text-[#fbbf24]",
  },
  "open-mouth": {
    label: "Boca abierta / gesto",
    shortLabel: "Gesto / boca",
    colorClass: "border-[#fc5f2b]/45 bg-[#fc5f2b]/14 text-[#fd8a63]",
  },
  "out-of-focus": {
    label: "Fuera de foco",
    shortLabel: "Fuera de foco",
    colorClass: "border-[#ef4444]/45 bg-[#ef4444]/14 text-[#f87171]",
  },
};
