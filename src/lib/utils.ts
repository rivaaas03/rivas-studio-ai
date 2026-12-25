export function uid(prefix = "id"): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-4);
  return `${prefix}_${ts}_${rand}`;
}

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function formatSigned(value: number, decimals = 0, suffix = ""): string {
  const fixed = value.toFixed(decimals);
  const num = Number(fixed);
  if (num > 0) return `+${fixed}${suffix}`;
  if (num === 0) return `${(0).toFixed(decimals)}${suffix}`;
  return `${fixed}${suffix}`;
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (
      typeof window !== "undefined" &&
      /^https?:\/\//i.test(src) &&
      !src.startsWith(window.location.origin)
    ) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar la imagen: ${src.slice(0, 80)}`));
    img.src = src;
  });
}

export interface OrientedImageSource {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  isBitmap: boolean;
  close: () => void;
}

/**
 * Returns a 2D rendering context configured for faithful sRGB color output
 * and high-quality image interpolation, with safe fallback for older engines.
 */
export function getSrgb2dContext(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  willReadFrequently = false
): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null {
  let ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d", {
      willReadFrequently,
      colorSpace: "srgb",
    } as CanvasRenderingContext2DSettings) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
  } catch {
    ctx = null;
  }
  if (!ctx) {
    ctx = canvas.getContext("2d", { willReadFrequently }) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
  }
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
  }
  return ctx;
}

/**
 * Decodes an image respecting embedded EXIF orientation via `createImageBitmap`
 * (`imageOrientation: "from-image"`), falling back cleanly to `HTMLImageElement`.
 */
export async function loadOrientedImageSource(
  src: string
): Promise<OrientedImageSource> {
  if (typeof window !== "undefined" && typeof createImageBitmap === "function") {
    try {
      const res = await fetch(src, {
        mode:
          /^https?:\/\//i.test(src) && !src.startsWith(window.location.origin)
            ? "cors"
            : "same-origin",
      });
      if (res.ok) {
        const blob = await res.blob();
        const bitmap = await createImageBitmap(blob, {
          imageOrientation: "from-image",
          colorSpaceConversion: "default",
        });
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          isBitmap: true,
          close: () => {
            try {
              bitmap.close();
            } catch {
              // Already closed
            }
          },
        };
      }
    } catch {
      // Fall back cleanly to HTMLImageElement
    }
  }

  const img = await loadImageElement(src);
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    isBitmap: false,
    close: () => {
      // Nothing to release for HTMLImageElement
    },
  };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Formato de lectura inválido."));
      }
    };
    reader.onerror = () => reject(new Error(`Error leyendo ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Downscales very large imported photos so localStorage sidecar JSON remains
 * responsive in browser MVP mode while keeping crisp editing quality and EXIF orientation.
 */
export async function compressImportedImage(
  dataUrl: string,
  maxEdge = 1800,
  quality = 0.92
): Promise<{ dataUrl: string; width: number; height: number }> {
  const oriented = await loadOrientedImageSource(dataUrl);
  try {
    const longest = Math.max(oriented.width, oriented.height);
    if (longest <= maxEdge && dataUrl.length < 1_600_000) {
      return {
        dataUrl,
        width: oriented.width,
        height: oriented.height,
      };
    }
    const scale = longest > maxEdge ? maxEdge / longest : 1;
    const width = Math.max(1, Math.round(oriented.width * scale));
    const height = Math.max(1, Math.round(oriented.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = getSrgb2dContext(canvas, false);
    if (!ctx) {
      return { dataUrl, width: oriented.width, height: oriented.height };
    }
    ctx.drawImage(oriented.source, 0, 0, width, height);
    return {
      dataUrl: canvas.toDataURL("image/jpeg", quality),
      width,
      height,
    };
  } finally {
    oriented.close();
  }
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadTextFile(content: string, filename: string, mime = "application/json"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugifyFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || "rivas-studio-project"
  );
}
