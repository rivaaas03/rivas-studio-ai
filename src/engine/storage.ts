import { EditorLayer, StudioProject } from "@/types/editor";
import {
  DEFAULT_DETAIL,
  DEFAULT_DEVELOP,
  DEFAULT_EFFECTS,
  DEFAULT_ZONE_PARAMS,
  cloneColorEditor,
  cloneColorWheels,
  cloneCurves,
} from "./defaults";

export const STORAGE_KEY = "rivas_studio_ai_project_v1";

export interface SaveResult {
  ok: boolean;
  reason?: "quota" | "unavailable" | "error";
  sizeKb: number;
}

/**
 * Ensures older rivas-studio-project/v1 sidecars load cleanly with
 * sensible defaults for Curves, Color Wheels, Color Editor, Detail, and Film Effects.
 */
function normalizeLayer(raw: Partial<EditorLayer>): EditorLayer {
  return {
    id: raw.id ?? "lyr_migrated",
    name: raw.name ?? "Capa",
    type: raw.type ?? "color",
    visible: raw.visible ?? true,
    opacity: typeof raw.opacity === "number" ? raw.opacity : 100,
    blendMode: raw.blendMode ?? "normal",
    develop: { ...DEFAULT_DEVELOP, ...(raw.develop ?? {}) },
    curves: cloneCurves(raw.curves),
    colorWheels: cloneColorWheels(raw.colorWheels),
    colorEditor: cloneColorEditor(raw.colorEditor),
    detail: { ...DEFAULT_DETAIL, ...(raw.detail ?? {}) },
    effects: { ...DEFAULT_EFFECTS, ...(raw.effects ?? {}) },
    zoneParams: {
      skin: {
        ...DEFAULT_ZONE_PARAMS.skin,
        ...(raw.zoneParams?.skin ?? {}),
        blemishCleanup:
          typeof raw.zoneParams?.skin?.blemishCleanup === "number"
            ? raw.zoneParams.skin.blemishCleanup
            : 0,
        texturePreserve:
          typeof raw.zoneParams?.skin?.texturePreserve === "number"
            ? raw.zoneParams.skin.texturePreserve
            : 75,
        localTemp:
          typeof raw.zoneParams?.skin?.localTemp === "number"
            ? raw.zoneParams.skin.localTemp
            : 0,
        skinToneOpacity:
          typeof raw.zoneParams?.skin?.skinToneOpacity === "number"
            ? raw.zoneParams.skin.skinToneOpacity
            : 100,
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
    mask: {
      enabled: raw.mask?.enabled ?? false,
      overlayVisible: raw.mask?.overlayVisible ?? false,
      dataUrl: raw.mask?.dataUrl ?? "",
      width: raw.mask?.width ?? 160,
      height: raw.mask?.height ?? 200,
      feather: typeof raw.mask?.feather === "number" ? raw.mask.feather : 0,
      expand: typeof raw.mask?.expand === "number" ? raw.mask.expand : 0,
      source: raw.mask?.source ?? "full",
      zone: raw.mask?.zone,
      revision: typeof raw.mask?.revision === "number" ? raw.mask.revision : 1,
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
    return parseProjectJson(raw);
  } catch {
    return null;
  }
}

export function parseProjectJson(raw: string): StudioProject | null {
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
      .map((p) => ({
        ...p,
        layers: p.layers.map((l) => normalizeLayer(l)),
      }));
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
