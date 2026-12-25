import { EditorLayer, StudioPreset } from "@/types/editor";
import { createDefaultColorEditor } from "./defaults";
import { uid } from "@/lib/utils";

const PRESETS_STORAGE_KEY = "rivas_studio_ai_presets_v1";

export const BUILTIN_PRESETS: StudioPreset[] = [
  {
    id: "preset_neutral_studio",
    name: "Neutro Estudio",
    category: "Editorial",
    builtIn: true,
    develop: {
      exposure: 0,
      contrast: 8,
      highlights: -12,
      shadows: 10,
      temperature: 0,
      saturation: 0,
    },
    detail: { clarity: 6, structure: 8 },
    effects: { vignetteAmount: -12, vignetteFeather: 65, vignetteMidpoint: 52, grainAmount: 0, grainSize: 28 },
  },
  {
    id: "preset_editorial_warm",
    name: "Editorial Cálido",
    category: "Editorial",
    builtIn: true,
    develop: {
      exposure: 0.14,
      contrast: 16,
      highlights: -22,
      shadows: 18,
      temperature: 14,
      saturation: -6,
    },
    curves: {
      luma: [
        { x: 0, y: 0.04 },
        { x: 0.25, y: 0.22 },
        { x: 0.75, y: 0.78 },
        { x: 1, y: 0.96 },
      ],
    },
    colorEditor: {
      ...createDefaultColorEditor(),
      skinToneMode: true,
      skinUniformity: 24,
      ranges: {
        ...createDefaultColorEditor().ranges,
        oranges: { hue: 2, saturation: 8, luminance: 10 },
        yellows: { hue: -4, saturation: -14, luminance: 4 },
      },
    },
    detail: { clarity: 10, structure: 4 },
    effects: { vignetteAmount: -22, vignetteFeather: 62, vignetteMidpoint: 46, grainAmount: 14, grainSize: 30 },
  },
  {
    id: "preset_portra_soft",
    name: "Portra 400 Suave",
    category: "Fílmico",
    builtIn: true,
    develop: {
      exposure: 0.2,
      contrast: -6,
      highlights: -28,
      shadows: 26,
      temperature: 10,
      saturation: -10,
    },
    curves: {
      luma: [
        { x: 0, y: 0.06 },
        { x: 0.3, y: 0.3 },
        { x: 0.75, y: 0.77 },
        { x: 1, y: 0.95 },
      ],
    },
    detail: { clarity: -8, structure: -4 },
    effects: { vignetteAmount: -14, vignetteFeather: 72, vignetteMidpoint: 55, grainAmount: 24, grainSize: 42 },
  },
  {
    id: "preset_bw_film",
    name: "B&N Contraste Fílmico",
    category: "Fílmico",
    builtIn: true,
    develop: {
      exposure: 0.08,
      contrast: 28,
      highlights: -18,
      shadows: -8,
      temperature: 0,
      saturation: -100,
    },
    curves: {
      rgb: [
        { x: 0, y: 0.03 },
        { x: 0.24, y: 0.18 },
        { x: 0.72, y: 0.79 },
        { x: 1, y: 0.97 },
      ],
    },
    detail: { clarity: 22, structure: 18 },
    effects: { vignetteAmount: -32, vignetteFeather: 58, vignetteMidpoint: 45, grainAmount: 36, grainSize: 48 },
  },
  {
    id: "preset_skin_clean",
    name: "Retrato Piel Limpia",
    category: "Retrato",
    builtIn: true,
    develop: {
      exposure: 0.1,
      contrast: 10,
      highlights: -16,
      shadows: 14,
      temperature: 5,
      saturation: 2,
    },
    colorEditor: {
      ...createDefaultColorEditor(),
      skinToneMode: true,
      skinUniformity: 32,
      ranges: {
        ...createDefaultColorEditor().ranges,
        reds: { hue: 4, saturation: -10, luminance: 6 },
        oranges: { hue: 1, saturation: 6, luminance: 8 },
      },
    },
    detail: { clarity: -4, structure: 6 },
    effects: { vignetteAmount: -16, vignetteFeather: 68, vignetteMidpoint: 52, grainAmount: 8, grainSize: 22 },
  },
];

export function loadCustomPresets(): StudioPreset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is StudioPreset =>
        Boolean(p) && typeof p.id === "string" && typeof p.name === "string"
    );
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: StudioPreset[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore storage quota errors
  }
}

export function createPresetFromLayer(name: string, layer: EditorLayer): StudioPreset {
  return {
    id: uid("preset"),
    name: name.trim() || "Preset sin título",
    category: "Usuario",
    builtIn: false,
    develop: { ...layer.develop },
    curves: {
      luma: layer.curves.luma.map((p) => ({ ...p })),
      rgb: layer.curves.rgb.map((p) => ({ ...p })),
      r: layer.curves.r.map((p) => ({ ...p })),
      g: layer.curves.g.map((p) => ({ ...p })),
      b: layer.curves.b.map((p) => ({ ...p })),
    },
    colorWheels: {
      shadows: { ...layer.colorWheels.shadows },
      midtones: { ...layer.colorWheels.midtones },
      highlights: { ...layer.colorWheels.highlights },
      offset: layer.colorWheels.offset
        ? { ...layer.colorWheels.offset }
        : { x: 0, y: 0, luminance: 0 },
    },
    hueCurves: layer.hueCurves
      ? {
          hueVsHue: layer.hueCurves.hueVsHue.map((p) => ({ ...p })),
          hueVsSat: layer.hueCurves.hueVsSat.map((p) => ({ ...p })),
          hueVsLum: layer.hueCurves.hueVsLum.map((p) => ({ ...p })),
        }
      : { hueVsHue: [], hueVsSat: [], hueVsLum: [] },
    colorEditor: {
      skinToneMode: layer.colorEditor.skinToneMode,
      skinUniformity: layer.colorEditor.skinUniformity,
      ranges: {
        reds: { ...layer.colorEditor.ranges.reds },
        oranges: { ...layer.colorEditor.ranges.oranges },
        yellows: { ...layer.colorEditor.ranges.yellows },
        greens: { ...layer.colorEditor.ranges.greens },
        cyans: { ...layer.colorEditor.ranges.cyans },
        blues: { ...layer.colorEditor.ranges.blues },
        magentas: { ...layer.colorEditor.ranges.magentas },
      },
    },
    detail: { ...layer.detail },
    effects: { ...layer.effects },
    createdAt: new Date().toISOString(),
  };
}
