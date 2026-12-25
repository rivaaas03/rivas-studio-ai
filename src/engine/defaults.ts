import {
  AiFillData,
  BlendMode,
  BrushToolState,
  ColorEditorParams,
  ColorRangeId,
  ColorRangesMap,
  ColorWheelsParams,
  CurvesParams,
  DetailParams,
  DevelopParams,
  EditorLayer,
  EffectsParams,
  HueCurvesParams,
  LayerMask,
  LayerType,
  ZoneId,
  ZoneParamsMap,
} from "@/types/editor";
import { uid } from "@/lib/utils";
import { createDefaultCurves, isIdentityCurve } from "./curveUtils";
import { cloneHueCurves, hasHueCurvesAdjustments } from "./hueCurveUtils";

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

export const COLOR_RANGE_META: {
  id: ColorRangeId;
  label: string;
  shortLabel: string;
  swatch: string;
  centerHue: number;
  halfWidth: number;
}[] = [
  { id: "reds", label: "Rojos", shortLabel: "R", swatch: "#c84646", centerHue: 0, halfWidth: 34 },
  {
    id: "oranges",
    label: "Naranjas / Piel",
    shortLabel: "N",
    swatch: "#d2844c",
    centerHue: 28,
    halfWidth: 32,
  },
  {
    id: "yellows",
    label: "Amarillos",
    shortLabel: "A",
    swatch: "#ccb14f",
    centerHue: 60,
    halfWidth: 32,
  },
  { id: "greens", label: "Verdes", shortLabel: "V", swatch: "#5a9a68", centerHue: 128, halfWidth: 46 },
  { id: "cyans", label: "Cianes", shortLabel: "C", swatch: "#4ca0a8", centerHue: 185, halfWidth: 38 },
  { id: "blues", label: "Azules", shortLabel: "Az", swatch: "#4d74b8", centerHue: 235, halfWidth: 42 },
  {
    id: "magentas",
    label: "Magentas",
    shortLabel: "M",
    swatch: "#a85296",
    centerHue: 306,
    halfWidth: 44,
  },
];

export const LAYER_TYPE_META: Record<
  LayerType,
  { label: string; shortLabel: string; description: string; badgeColor: string }
> = {
  color: {
    label: "Color / Luz",
    shortLabel: "Color",
    description: "Ajustes globales o enmascarados de revelado, curvas y tono",
    badgeColor: "#fc5f2b",
  },
  "ai-fill": {
    label: "Relleno IA",
    shortLabel: "IA",
    description: "Edición generativa no destructiva con máscara (Gemini)",
    badgeColor: "#fc5f2b",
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
  whites: 0,
  blacks: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
};

export function createDefaultColorRanges(): ColorRangesMap {
  return {
    reds: { hue: 0, saturation: 0, luminance: 0 },
    oranges: { hue: 0, saturation: 0, luminance: 0 },
    yellows: { hue: 0, saturation: 0, luminance: 0 },
    greens: { hue: 0, saturation: 0, luminance: 0 },
    cyans: { hue: 0, saturation: 0, luminance: 0 },
    blues: { hue: 0, saturation: 0, luminance: 0 },
    magentas: { hue: 0, saturation: 0, luminance: 0 },
  };
}

export function createDefaultColorEditor(): ColorEditorParams {
  return {
    skinToneMode: false,
    skinUniformity: 0,
    ranges: createDefaultColorRanges(),
  };
}

export const DEFAULT_DETAIL: DetailParams = {
  clarity: 0,
  structure: 0,
};

export const DEFAULT_EFFECTS: EffectsParams = {
  vignetteAmount: 0,
  vignetteFeather: 55,
  vignetteMidpoint: 48,
  grainAmount: 0,
  grainSize: 32,
};

export const DEFAULT_ZONE_PARAMS: ZoneParamsMap = {
  skin: {
    smoothing: 0,
    texturePreserve: 75,
    evenTone: 0,
    localTemp: 0,
    skinToneOpacity: 100,
    shineControl: 0,
    blemishCleanup: 0,
  },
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

export function cloneCurves(curves?: Partial<CurvesParams>): CurvesParams {
  const def = createDefaultCurves();
  if (!curves) return def;
  return {
    luma: (curves.luma ?? def.luma).map((p) => ({ ...p })),
    rgb: (curves.rgb ?? def.rgb).map((p) => ({ ...p })),
    r: (curves.r ?? def.r).map((p) => ({ ...p })),
    g: (curves.g ?? def.g).map((p) => ({ ...p })),
    b: (curves.b ?? def.b).map((p) => ({ ...p })),
  };
}

export function cloneColorEditor(ce?: ColorEditorParams): ColorEditorParams {
  const base = createDefaultColorRanges();
  if (ce?.ranges) {
    for (const meta of COLOR_RANGE_META) {
      const r = ce.ranges[meta.id];
      if (r) {
        base[meta.id] = {
          hue: typeof r.hue === "number" ? r.hue : 0,
          saturation: typeof r.saturation === "number" ? r.saturation : 0,
          luminance: typeof r.luminance === "number" ? r.luminance : 0,
        };
      }
    }
  }
  return {
    skinToneMode: Boolean(ce?.skinToneMode),
    skinUniformity: typeof ce?.skinUniformity === "number" ? ce.skinUniformity : 0,
    ranges: base,
  };
}

export function createDefaultColorWheels(): ColorWheelsParams {
  return {
    shadows: { x: 0, y: 0, luminance: 0 },
    midtones: { x: 0, y: 0, luminance: 0 },
    highlights: { x: 0, y: 0, luminance: 0 },
    offset: { x: 0, y: 0, luminance: 0 },
  };
}

export function cloneColorWheels(cw?: Partial<ColorWheelsParams>): ColorWheelsParams {
  const clampWheel = (v?: { x?: number; y?: number; luminance?: number }) => {
    const rawX = typeof v?.x === "number" && Number.isFinite(v.x) ? v.x : 0;
    const rawY = typeof v?.y === "number" && Number.isFinite(v.y) ? v.y : 0;
    const mag = Math.hypot(rawX, rawY);
    const scale = mag > 1 ? 1 / mag : 1;
    const lum =
      typeof v?.luminance === "number" && Number.isFinite(v.luminance)
        ? Math.max(-100, Math.min(100, v.luminance))
        : 0;
    return {
      x: rawX * scale,
      y: rawY * scale,
      luminance: lum,
    };
  };
  return {
    shadows: clampWheel(cw?.shadows),
    midtones: clampWheel(cw?.midtones),
    highlights: clampWheel(cw?.highlights),
    offset: clampWheel(cw?.offset),
  };
}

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
    curves?: CurvesParams;
    colorWheels?: Partial<ColorWheelsParams>;
    hueCurves?: Partial<HueCurvesParams>;
    colorEditor?: ColorEditorParams;
    detail?: Partial<DetailParams>;
    effects?: Partial<EffectsParams>;
    zoneParams?: Partial<ZoneParamsMap>;
    aiFill?: AiFillData;
    opacity?: number;
    blendMode?: BlendMode;
  }
): EditorLayer {
  const meta = LAYER_TYPE_META[type];
  const isZoneType = type !== "color" && type !== "ai-fill";
  const mask: LayerMask = options?.mask ?? {
    enabled: type !== "color",
    overlayVisible: false,
    dataUrl: type === "color" ? createSolidMaskDataUrl(true, 160, 200) : "",
    width: 160,
    height: 200,
    feather: 0,
    expand: 0,
    source: "full",
    zone: isZoneType ? (type as ZoneId) : undefined,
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
    curves: cloneCurves(options?.curves),
    colorWheels: cloneColorWheels(options?.colorWheels),
    hueCurves: cloneHueCurves(options?.hueCurves),
    colorEditor: cloneColorEditor(options?.colorEditor),
    detail: { ...DEFAULT_DETAIL, ...(options?.detail ?? {}) },
    effects: { ...DEFAULT_EFFECTS, ...(options?.effects ?? {}) },
    zoneParams: {
      skin: { ...DEFAULT_ZONE_PARAMS.skin, ...(options?.zoneParams?.skin ?? {}) },
      eyes: { ...DEFAULT_ZONE_PARAMS.eyes, ...(options?.zoneParams?.eyes ?? {}) },
      clothing: { ...DEFAULT_ZONE_PARAMS.clothing, ...(options?.zoneParams?.clothing ?? {}) },
      background: {
        ...DEFAULT_ZONE_PARAMS.background,
        ...(options?.zoneParams?.background ?? {}),
      },
    },
    aiFill: options?.aiFill,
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
    Math.abs(d.whites ?? 0) > 0.1 ||
    Math.abs(d.blacks ?? 0) > 0.1 ||
    Math.abs(d.temperature) > 0.1 ||
    Math.abs(d.tint ?? 0) > 0.1 ||
    Math.abs(d.vibrance ?? 0) > 0.1 ||
    Math.abs(d.saturation) > 0.1
  );
}

export function hasCurvesAdjustments(c?: CurvesParams): boolean {
  if (!c) return false;
  return (
    (c.luma ? !isIdentityCurve(c.luma) : false) ||
    !isIdentityCurve(c.rgb) ||
    !isIdentityCurve(c.r) ||
    !isIdentityCurve(c.g) ||
    !isIdentityCurve(c.b)
  );
}

export function hasColorWheelsAdjustments(cw?: ColorWheelsParams): boolean {
  if (!cw) return false;
  const active = (w?: { x: number; y: number; luminance: number }) =>
    Boolean(w) &&
    (Math.hypot(w!.x, w!.y) > 0.004 || Math.abs(w!.luminance) > 0.1);
  return (
    active(cw.shadows) ||
    active(cw.midtones) ||
    active(cw.highlights) ||
    active(cw.offset)
  );
}

export function hasColorEditorAdjustments(ce?: ColorEditorParams): boolean {
  if (!ce) return false;
  if (ce.skinToneMode && ce.skinUniformity > 0.1) return true;
  return COLOR_RANGE_META.some((m) => {
    const r = ce.ranges[m.id];
    return (
      r &&
      (Math.abs(r.hue) > 0.1 ||
        Math.abs(r.saturation) > 0.1 ||
        Math.abs(r.luminance) > 0.1)
    );
  });
}

export function hasDetailAdjustments(d?: DetailParams): boolean {
  if (!d) return false;
  return Math.abs(d.clarity) > 0.1 || Math.abs(d.structure) > 0.1;
}

export function hasEffectsAdjustments(e?: EffectsParams): boolean {
  if (!e) return false;
  return Math.abs(e.vignetteAmount) > 0.1 || e.grainAmount > 0.1;
}

export function hasZoneAdjustments(z: ZoneParamsMap, zone?: ZoneId): boolean {
  const checkSkin =
    z.skin.smoothing > 0.1 ||
    (z.skin.evenTone > 0.1 && (z.skin.skinToneOpacity ?? 100) > 0.1) ||
    (Math.abs(z.skin.localTemp ?? 0) > 0.1 && (z.skin.skinToneOpacity ?? 100) > 0.1) ||
    z.skin.shineControl > 0.1 ||
    (z.skin.blemishCleanup ?? 0) > 0.1;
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
  return (
    Boolean(layer.aiFill?.imageDataUrl) ||
    hasDevelopAdjustments(layer.develop) ||
    hasCurvesAdjustments(layer.curves) ||
    hasColorWheelsAdjustments(layer.colorWheels) ||
    hasHueCurvesAdjustments(layer.hueCurves) ||
    hasColorEditorAdjustments(layer.colorEditor) ||
    hasDetailAdjustments(layer.detail) ||
    hasEffectsAdjustments(layer.effects) ||
    hasZoneAdjustments(layer.zoneParams)
  );
}

export function cloneLayerForSync(
  source: EditorLayer,
  targetMaskFallback?: LayerMask
): EditorLayer {
  const isZone = source.type !== "color" && source.type !== "ai-fill";
  return {
    ...source,
    id: uid("lyr"),
    aiFill: undefined,
    develop: { ...source.develop },
    curves: cloneCurves(source.curves),
    colorWheels: cloneColorWheels(source.colorWheels),
    hueCurves: cloneHueCurves(source.hueCurves),
    colorEditor: cloneColorEditor(source.colorEditor),
    detail: { ...DEFAULT_DETAIL, ...(source.detail ?? {}) },
    effects: { ...DEFAULT_EFFECTS, ...(source.effects ?? {}) },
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
