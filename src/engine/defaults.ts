import {
  BlendMode,
  BrushToolState,
  DevelopParams,
  EditorLayer,
  LayerMask,
  LayerType,
  ZoneId,
  ZoneParamsMap,
} from "@/types/editor";
import { uid } from "@/lib/utils";

export const BLEND_MODES: { value: BlendMode; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "multiply", label: "Multiply" },
  { value: "screen", label: "Screen" },
  { value: "overlay", label: "Overlay" },
  { value: "soft-light", label: "Soft Light" },
];

export const BLEND_MODE_COMPOSITE: Record<BlendMode, GlobalCompositeOperation> = {
  normal: "source-over",
  multiply: "multiply",
  screen: "screen",
  overlay: "overlay",
  "soft-light": "soft-light",
};

export const LAYER_TYPE_META: Record<
  LayerType,
  { label: string; shortLabel: string; description: string; badgeColor: string }
> = {
  color: {
    label: "Color / Luz",
    shortLabel: "Color",
    description: "Ajustes globales o enmascarados de revelado y tono",
    badgeColor: "#d29b56",
  },
  skin: {
    label: "Piel",
    shortLabel: "Piel",
    description: "Suavizado de textura, tono uniforme y control de brillos",
    badgeColor: "#d89275",
  },
  eyes: {
    label: "Ojos",
    shortLabel: "Ojos",
    description: "Aclarado de mirada, reducción de rojeces y catchlight",
    badgeColor: "#6ca6cd",
  },
  clothing: {
    label: "Ropa",
    shortLabel: "Ropa",
    description: "Suavizado de arrugas, limpieza de pelusas y tono",
    badgeColor: "#9da7b2",
  },
  background: {
    label: "Fondo",
    shortLabel: "Fondo",
    description: "Limpieza de distracciones, desenfoque bokeh y viñeta",
    badgeColor: "#7ea18c",
  },
};

export const DEFAULT_DEVELOP: DevelopParams = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  saturation: 0,
};

export const DEFAULT_ZONE_PARAMS: ZoneParamsMap = {
  skin: { smoothing: 0, evenTone: 0, shineControl: 0 },
  eyes: { brighten: 0, reduceRedness: 0, catchlight: 0 },
  clothing: { softenWrinkles: 0, removeLint: 0, toneShift: 0 },
  background: { cleanDistractions: 0, blur: 0, vignette: 0 },
};

export const DEFAULT_BRUSH: BrushToolState = {
  active: false,
  mode: "paint",
  size: 0.08,
  hardness: 45,
  strength: 85,
};

export const FULL_MASK_DATA_URL_CACHE = {
  white: "",
};

export function createSolidMaskDataUrl(fillWhite: boolean, width = 256, height = 320): string {
  if (typeof document === "undefined") {
    return "";
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = fillWhite ? "#ffffff" : "#000000";
    ctx.fillRect(0, 0, width, height);
  }
  return canvas.toDataURL("image/png");
}

export function createEmptyZoneParams(): ZoneParamsMap {
  return {
    skin: { ...DEFAULT_ZONE_PARAMS.skin },
    eyes: { ...DEFAULT_ZONE_PARAMS.eyes },
    clothing: { ...DEFAULT_ZONE_PARAMS.clothing },
    background: { ...DEFAULT_ZONE_PARAMS.background },
  };
}

export function createDefaultLayer(
  type: LayerType,
  options?: {
    name?: string;
    mask?: LayerMask;
    develop?: Partial<DevelopParams>;
    zoneParams?: Partial<ZoneParamsMap>;
    opacity?: number;
    blendMode?: BlendMode;
  }
): EditorLayer {
  const meta = LAYER_TYPE_META[type];
  const mask: LayerMask = options?.mask ?? {
    enabled: type !== "color",
    overlayVisible: false,
    dataUrl: type === "color" ? createSolidMaskDataUrl(true, 160, 200) : "",
    width: 160,
    height: 200,
    source: "full",
    zone: type === "color" ? undefined : (type as ZoneId),
    revision: 1,
  };

  return {
    id: uid("lyr"),
    name: options?.name ?? meta.label,
    type,
    visible: true,
    opacity: options?.opacity ?? 100,
    blendMode: options?.blendMode ?? "normal",
    develop: { ...DEFAULT_DEVELOP, ...(options?.develop ?? {}) },
    zoneParams: {
      skin: { ...DEFAULT_ZONE_PARAMS.skin, ...(options?.zoneParams?.skin ?? {}) },
      eyes: { ...DEFAULT_ZONE_PARAMS.eyes, ...(options?.zoneParams?.eyes ?? {}) },
      clothing: { ...DEFAULT_ZONE_PARAMS.clothing, ...(options?.zoneParams?.clothing ?? {}) },
      background: {
        ...DEFAULT_ZONE_PARAMS.background,
        ...(options?.zoneParams?.background ?? {}),
      },
    },
    mask,
    createdAt: new Date().toISOString(),
  };
}

export function hasDevelopAdjustments(d: DevelopParams): boolean {
  return (
    Math.abs(d.exposure) > 0.001 ||
    Math.abs(d.contrast) > 0.1 ||
    Math.abs(d.highlights) > 0.1 ||
    Math.abs(d.shadows) > 0.1 ||
    Math.abs(d.temperature) > 0.1 ||
    Math.abs(d.saturation) > 0.1
  );
}

export function hasZoneAdjustments(z: ZoneParamsMap, zone?: ZoneId): boolean {
  const checkSkin =
    z.skin.smoothing > 0.1 || z.skin.evenTone > 0.1 || z.skin.shineControl > 0.1;
  const checkEyes =
    z.eyes.brighten > 0.1 || z.eyes.reduceRedness > 0.1 || z.eyes.catchlight > 0.1;
  const checkClothing =
    z.clothing.softenWrinkles > 0.1 ||
    z.clothing.removeLint > 0.1 ||
    Math.abs(z.clothing.toneShift) > 0.1;
  const checkBg =
    z.background.cleanDistractions > 0.1 ||
    z.background.blur > 0.1 ||
    z.background.vignette > 0.1;

  if (zone === "skin") return checkSkin;
  if (zone === "eyes") return checkEyes;
  if (zone === "clothing") return checkClothing;
  if (zone === "background") return checkBg;
  return checkSkin || checkEyes || checkClothing || checkBg;
}

export function isLayerEdited(layer: EditorLayer): boolean {
  if (!layer.visible || layer.opacity <= 0) return false;
  return hasDevelopAdjustments(layer.develop) || hasZoneAdjustments(layer.zoneParams);
}

export function cloneLayerForSync(
  source: EditorLayer,
  targetMaskFallback?: LayerMask
): EditorLayer {
  const isZone = source.type !== "color";
  return {
    ...source,
    id: uid("lyr"),
    develop: { ...source.develop },
    zoneParams: {
      skin: { ...source.zoneParams.skin },
      eyes: { ...source.zoneParams.eyes },
      clothing: { ...source.zoneParams.clothing },
      background: { ...source.zoneParams.background },
    },
    mask: targetMaskFallback
      ? { ...targetMaskFallback, revision: targetMaskFallback.revision + 1 }
      : {
          ...source.mask,
          overlayVisible: false,
          zone: isZone ? (source.type as ZoneId) : source.mask.zone,
          revision: source.mask.revision + 1,
        },
    createdAt: new Date().toISOString(),
  };
}
