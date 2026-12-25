import { BlendMode, DevelopParams, EditorLayer, StudioProject } from "@/types/editor";
import {
  BLEND_MODE_COMPOSITE,
  DEFAULT_DETAIL,
  DEFAULT_DEVELOP,
  DEFAULT_EFFECTS,
  DEFAULT_ZONE_PARAMS,
  cloneColorEditor,
  cloneColorWheels,
  cloneCurves,
  createDefaultColorWheels,
} from "./defaults";
import { cloneHueCurves } from "./hueCurveUtils";

export const STORAGE_KEY = "rivas_studio_ai_project_v1";
const COLOR_WHEELS_MIGRATION_KEY = "rivas_studio_ai_cw_neutral_v2";

function finiteOr(val: unknown, fallback: number, min?: number, max?: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  let next = val;
  if (min !== undefined && next < min) next = min;
  if (max !== undefined && next > max) next = max;
  return next;
}

function sanitizeDevelop(raw?: Partial<DevelopParams>): DevelopParams {
  return {
    exposure: finiteOr(raw?.exposure, DEFAULT_DEVELOP.exposure, -4, 4),
    contrast: finiteOr(raw?.contrast, DEFAULT_DEVELOP.contrast, -100, 100),
    highlights: finiteOr(raw?.highlights, DEFAULT_DEVELOP.highlights, -100, 100),
    shadows: finiteOr(raw?.shadows, DEFAULT_DEVELOP.shadows, -100, 100),
    whites: finiteOr(raw?.whites, DEFAULT_DEVELOP.whites ?? 0, -100, 100),
    blacks: finiteOr(raw?.blacks, DEFAULT_DEVELOP.blacks ?? 0, -100, 100),
    temperature: finiteOr(raw?.temperature, DEFAULT_DEVELOP.temperature, -100, 100),
    tint: finiteOr(raw?.tint, DEFAULT_DEVELOP.tint ?? 0, -100, 100),
    vibrance: finiteOr(raw?.vibrance, DEFAULT_DEVELOP.vibrance ?? 0, -100, 100),
    saturation: finiteOr(raw?.saturation, DEFAULT_DEVELOP.saturation, -100, 100),
  };
}

function sanitizeBlendMode(raw: unknown): BlendMode {
  if (typeof raw === "string" && raw in BLEND_MODE_COMPOSITE) {
    return raw as BlendMode;
  }
  return "normal";
}

export interface SaveResult {
  ok: boolean;
  reason?: "quota" | "unavailable" | "error";
  sizeKb: number;
}

/**
 * Ensures older rivas-studio-project/v1 sidecars load cleanly with
 * sensible defaults for Curves, Color Wheels, Color Editor, Detail, and Film Effects.
 */
function normalizeLayer(
  raw: Partial<EditorLayer>,
  forceNeutralColorWheels = false
): EditorLayer {
  return {
    id: raw.id ?? "lyr_migrated",
    name: raw.name ?? "Capa",
    type: raw.type ?? "color",
    visible: raw.visible !== false,
    opacity: finiteOr(raw.opacity, 100, 0, 100),
    blendMode: sanitizeBlendMode(raw.blendMode),
    develop: sanitizeDevelop(raw.develop),
    curves: cloneCurves(raw.curves),
    colorWheels: forceNeutralColorWheels
      ? createDefaultColorWheels()
      : cloneColorWheels(raw.colorWheels),
    hueCurves: cloneHueCurves(raw.hueCurves),
    colorEditor: cloneColorEditor(raw.colorEditor),
    detail: {
      clarity: finiteOr(raw.detail?.clarity, DEFAULT_DETAIL.clarity, -100, 100),
      structure: finiteOr(raw.detail?.structure, DEFAULT_DETAIL.structure, -100, 100),
    },
    effects: {
      vignetteAmount: finiteOr(raw.effects?.vignetteAmount, DEFAULT_EFFECTS.vignetteAmount, -100, 100),
      vignetteFeather: finiteOr(raw.effects?.vignetteFeather, DEFAULT_EFFECTS.vignetteFeather, 0, 100),
      vignetteMidpoint: finiteOr(raw.effects?.vignetteMidpoint, DEFAULT_EFFECTS.vignetteMidpoint, 0, 100),
      grainAmount: finiteOr(raw.effects?.grainAmount, DEFAULT_EFFECTS.grainAmount, 0, 100),
      grainSize: finiteOr(raw.effects?.grainSize, DEFAULT_EFFECTS.grainSize, 1, 100),
    },
    zoneParams: {
      skin: {
        ...DEFAULT_ZONE_PARAMS.skin,
        ...(raw.zoneParams?.skin ?? {}),
        blemishCleanup: finiteOr(raw.zoneParams?.skin?.blemishCleanup, 0, 0, 100),
        texturePreserve: finiteOr(raw.zoneParams?.skin?.texturePreserve, 75, 0, 100),
        localTemp: finiteOr(raw.zoneParams?.skin?.localTemp, 0, -100, 100),
        skinToneOpacity: finiteOr(raw.zoneParams?.skin?.skinToneOpacity, 100, 0, 100),
      },
      eyes: { ...DEFAULT_ZONE_PARAMS.eyes, ...(raw.zoneParams?.eyes ?? {}) },
      clothing: {
        ...DEFAULT_ZONE_PARAMS.clothing,
        ...(raw.zoneParams?.clothing ?? {}),
      },
      background: {
        ...DEFAULT_ZONE_PARAMS.background,
        ...(raw.zoneParams?.background ?? {}),
      },
    },
    aiFill:
      raw.aiFill &&
      typeof raw.aiFill.imageDataUrl === "string" &&
      raw.aiFill.imageDataUrl.startsWith("data:image/")
        ? {
            prompt: typeof raw.aiFill.prompt === "string" ? raw.aiFill.prompt : "Relleno IA",
            imageDataUrl: raw.aiFill.imageDataUrl,
            model: typeof raw.aiFill.model === "string" ? raw.aiFill.model : undefined,
            createdAt:
              typeof raw.aiFill.createdAt === "string"
                ? raw.aiFill.createdAt
                : new Date().toISOString(),
          }
        : undefined,
    mask: {
      enabled: raw.mask?.enabled ?? false,
      overlayVisible: raw.mask?.overlayVisible ?? false,
      dataUrl: raw.mask?.dataUrl ?? "",
      width: raw.mask?.width ?? 160,
      height: raw.mask?.height ?? 200,
      feather: finiteOr(raw.mask?.feather, 0, 0, 100),
      expand: finiteOr(raw.mask?.expand, 0, -100, 100),
      source: raw.mask?.source ?? "full",
      zone: raw.mask?.zone,
      revision: finiteOr(raw.mask?.revision, 1, 1),
    },
    createdAt: raw.createdAt ?? new Date().toISOString(),
  };
}

export function serializeProject(project: StudioProject): string {
  const payload: StudioProject = {
    ...project,
    schema: "rivas-studio-project/v1",
    updatedAt: new Date().toISOString(),
  };
  return JSON.stringify(payload, null, 2);
}

export function saveProjectToLocalStorage(project: StudioProject): SaveResult {
  if (typeof window === "undefined") {
    return { ok: false, reason: "unavailable", sizeKb: 0 };
  }
  try {
    const serialized = JSON.stringify({
      ...project,
      schema: "rivas-studio-project/v1",
      updatedAt: new Date().toISOString(),
    });
    const sizeKb = Math.round((serialized.length * 2) / 1024);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    return { ok: true, sizeKb };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED");
    if (isQuota) {
      return { ok: false, reason: "quota", sizeKb: 0 };
    }
    return { ok: false, reason: "error", sizeKb: 0 };
  }
}

export function loadProjectFromLocalStorage(): StudioProject | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const needsCwMigration = !window.localStorage.getItem(COLOR_WHEELS_MIGRATION_KEY);
    const parsed = parseProjectJson(raw, needsCwMigration);
    if (parsed && needsCwMigration) {
      window.localStorage.setItem(COLOR_WHEELS_MIGRATION_KEY, "1");
      saveProjectToLocalStorage(parsed);
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseProjectJson(
  raw: string,
  forceNeutralColorWheels = false
): StudioProject | null {
  try {
    const data = JSON.parse(raw) as Partial<StudioProject>;
    if (
      !data ||
      data.schema !== "rivas-studio-project/v1" ||
      typeof data.name !== "string" ||
      !Array.isArray(data.photos)
    ) {
      return null;
    }
    const validPhotos = data.photos
      .filter(
        (p) =>
          p &&
          typeof p.id === "string" &&
          typeof p.src === "string" &&
          Array.isArray(p.layers)
      )
      .map((p) => {
        const rating =
          p.rating === "approved" || p.rating === "rejected" || p.rating === "none"
            ? p.rating
            : "none";
        const validFlags = Array.isArray(p.culling?.flags)
          ? p.culling.flags.filter(
              (f): f is "closed-eyes" | "open-mouth" | "out-of-focus" =>
                f === "closed-eyes" || f === "open-mouth" || f === "out-of-focus"
            )
          : [];
        const culling =
          p.culling && typeof p.culling === "object"
            ? {
                suggestedReject: Boolean(p.culling.suggestedReject),
                flags: validFlags,
                sharpness: finiteOr(p.culling.sharpness, 50, 0, 100),
                source:
                  p.culling.source === "gemini-vision"
                    ? ("gemini-vision" as const)
                    : ("local-analysis" as const),
                note: typeof p.culling.note === "string" ? p.culling.note : undefined,
                reviewedAt:
                  typeof p.culling.reviewedAt === "string"
                    ? p.culling.reviewedAt
                    : new Date().toISOString(),
              }
            : undefined;
        return {
          ...p,
          rating,
          culling,
          layers: p.layers.map((l) => normalizeLayer(l, forceNeutralColorWheels)),
        };
      });
    return {
      schema: "rivas-studio-project/v1",
      id: typeof data.id === "string" ? data.id : "proj_imported",
      name: data.name,
      activePhotoId:
        data.activePhotoId && validPhotos.some((p) => p.id === data.activePhotoId)
          ? data.activePhotoId
          : validPhotos[0]?.id ?? null,
      photos: validPhotos,
      updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearStoredProject(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
