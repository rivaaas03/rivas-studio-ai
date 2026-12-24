"use client";

import React, { useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Disc,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  Wand2,
} from "lucide-react";
import {
  ColorEditorParams,
  ColorRangeId,
  ColorSliceAdjustment,
  ColorWheelId,
  ColorWheelValue,
  ColorWheelsParams,
  CurveChannel,
  CurvePoint,
  CurvesParams,
  DetailParams,
  DevelopParams,
  EditorLayer,
  EffectsParams,
  HistogramData,
  StudioPreset,
  ZoneId,
  ZoneParamsMap,
} from "@/types/editor";
import {
  COLOR_RANGE_META,
  DEFAULT_DETAIL,
  DEFAULT_DEVELOP,
  DEFAULT_EFFECTS,
  DEFAULT_ZONE_PARAMS,
  LAYER_TYPE_META,
  createDefaultColorEditor,
  createDefaultColorWheels,
  hasColorEditorAdjustments,
  hasColorWheelsAdjustments,
  hasCurvesAdjustments,
  hasDetailAdjustments,
  hasDevelopAdjustments,
  hasEffectsAdjustments,
} from "@/engine/defaults";
import { createDefaultCurves } from "@/engine/curveUtils";
import { Histogram } from "./Histogram";
import { PrecisionSlider } from "./PrecisionSlider";
import { CurveEditor } from "./CurveEditor";
import { ColorWheels } from "./ColorWheels";
import { PresetsPanel } from "./PresetsPanel";

interface InspectorPanelProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  histogram: HistogramData | null;
  layers: EditorLayer[];
  selectedLayer: EditorLayer | null;
  segmentingZone: ZoneId | null;
  providerId: string;
  aiMode: "mediapipe" | "simulated";
  onToggleAiMode: () => void;
  presets: StudioPreset[];
  activePresetId: string | null;
  onApplyPreset: (preset: StudioPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (presetId: string) => void;
  onUpdateDevelop: (patch: Partial<DevelopParams>) => void;
  onResetDevelop: () => void;
  onUpdateCurveChannel: (channel: CurveChannel, points: CurvePoint[]) => void;
  onResetAllCurves: () => void;
  onUpdateColorWheel: (id: ColorWheelId, next: ColorWheelValue) => void;
  onResetColorWheels: () => void;
  onUpdateColorEditor: (updater: (prev: ColorEditorParams) => ColorEditorParams) => void;
  onResetColorEditor: () => void;
  onUpdateDetail: (patch: Partial<DetailParams>) => void;
  onResetDetail: () => void;
  onUpdateEffects: (patch: Partial<EffectsParams>) => void;
  onResetEffects: () => void;
  onUpdateZoneParams: <Z extends ZoneId>(
    zone: Z,
    patch: Partial<ZoneParamsMap[Z]>
  ) => void;
  onResetZone: (zone: ZoneId) => void;
  onToggleZoneMaskOverlay: (zone: ZoneId) => void;
  onRunAutoSegment: (zone: ZoneId) => void;
  onLinkOrCreateZoneLayer: (zone: ZoneId) => void;
  onSplitSkinLayers: () => void;
}

const ZONE_ICONS: Record<ZoneId, React.ComponentType<{ className?: string }>> = {
  skin: Sparkles,
  eyes: Eye,
  clothing: Shirt,
  background: ImageIcon,
};

const ZONE_LIST: ZoneId[] = ["skin", "eyes", "clothing", "background"];

export function InspectorPanel({
  collapsed,
  onToggleCollapse,
  histogram,
  layers,
  selectedLayer,
  segmentingZone,
  providerId,
  aiMode,
  onToggleAiMode,
  presets,
  activePresetId,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onUpdateDevelop,
  onResetDevelop,
  onUpdateCurveChannel,
  onResetAllCurves,
  onUpdateColorWheel,
  onResetColorWheels,
  onUpdateColorEditor,
  onResetColorEditor,
  onUpdateDetail,
  onResetDetail,
  onUpdateEffects,
  onResetEffects,
  onUpdateZoneParams,
  onResetZone,
  onToggleZoneMaskOverlay,
  onRunAutoSegment,
  onLinkOrCreateZoneLayer,
  onSplitSkinLayers,
}: InspectorPanelProps) {
  const [developOpen, setDevelopOpen] = useState(true);
  const [curvesOpen, setCurvesOpen] = useState(false);
  const [colorWheelsOpen, setColorWheelsOpen] = useState(true);
  const [colorEditorOpen, setColorEditorOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(true);
  const [expandedZone, setExpandedZone] = useState<ZoneId | null>("skin");
  const [selectedColorRange, setSelectedColorRange] = useState<ColorRangeId>("oranges");

  if (collapsed) {
    return (
      <div className="flex h-full w-9 shrink-0 flex-col items-center border-l border-[#1f1f23] bg-[#121214] py-2 select-none">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expandir inspector"
          title="Expandir inspector"
          className="flex h-6 w-6 items-center justify-center rounded-[2px] border border-[#26262a] bg-[#18181b] text-[#a0a0a8] hover:border-[#3c3c44] hover:text-[#efece6]"
        >
          <PanelRightOpen className="h-3 w-3" />
        </button>
        <span className="mt-8 [writing-mode:vertical-rl] rotate-180 text-[9.5px] font-semibold tracking-[0.14em] text-[#66666e] uppercase">
          Inspector
        </span>
      </div>
    );
  }

  const findZoneLayer = (zone: ZoneId): EditorLayer | null => {
    if (selectedLayer && (selectedLayer.type === zone || selectedLayer.mask.zone === zone)) {
      return selectedLayer;
    }
    const reversed = [...layers].reverse();
    return reversed.find((l) => l.type === zone || l.mask.zone === zone) ?? null;
  };

  const develop = selectedLayer?.develop ?? DEFAULT_DEVELOP;
  const curves: CurvesParams = selectedLayer?.curves ?? createDefaultCurves();
  const colorWheels: ColorWheelsParams =
    selectedLayer?.colorWheels ?? createDefaultColorWheels();
  const colorEditor: ColorEditorParams =
    selectedLayer?.colorEditor ?? createDefaultColorEditor();
  const detail: DetailParams = selectedLayer?.detail ?? DEFAULT_DETAIL;
  const effects: EffectsParams = selectedLayer?.effects ?? DEFAULT_EFFECTS;

  const activeRangeMeta =
    COLOR_RANGE_META.find((m) => m.id === selectedColorRange) ?? COLOR_RANGE_META[1];
  const activeRangeValues: ColorSliceAdjustment = colorEditor.ranges[selectedColorRange] ?? {
    hue: 0,
    saturation: 0,
    luminance: 0,
  };

  const updateRangeField = (patch: Partial<ColorSliceAdjustment>) => {
    onUpdateColorEditor((prev) => ({
      ...prev,
      ranges: {
        ...prev.ranges,
        [selectedColorRange]: {
          ...prev.ranges[selectedColorRange],
          ...patch,
        },
      },
    }));
  };

  const resetActiveRange = () => {
    updateRangeField({ hue: 0, saturation: 0, luminance: 0 });
  };

  const developDirty = hasDevelopAdjustments(develop);
  const curvesDirty = hasCurvesAdjustments(curves);
  const colorWheelsDirty = hasColorWheelsAdjustments(colorWheels);
  const colorEditorDirty = hasColorEditorAdjustments(colorEditor);
  const detailDirty = hasDetailAdjustments(detail) || hasEffectsAdjustments(effects);

  return (
    <aside className="flex h-full w-[294px] shrink-0 flex-col border-l border-[#1f1f23] bg-[#121214] select-none lg:w-[308px]">
      {/* Header */}
      <div className="flex h-8 items-center justify-between border-b border-[#1f1f23] px-2.5">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3 w-3 text-[#c6a87c]" />
          <h2 className="text-[10px] font-semibold tracking-[0.08em] text-[#efece6] uppercase">
            Inspector
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            title="Capa destino activa"
            className="max-w-[140px] truncate font-mono text-[9px] text-[#7c7c85]"
          >
            {selectedLayer ? selectedLayer.name : "Sin capa"}
          </span>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Colapsar inspector"
            title="Colapsar inspector"
            className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#7c7c85] hover:bg-[#222227] hover:text-[#efece6]"
          >
            <PanelRightClose className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Scrollable flat hairline inspector stack */}
      <div className="c1-scroll flex-1 overflow-y-auto">
        {/* Live Histogram */}
        <Histogram data={histogram} />

        {/* Reusable Studio Presets */}
        <PresetsPanel
          presets={presets}
          activePresetId={activePresetId}
          onApplyPreset={onApplyPreset}
          onSavePreset={onSavePreset}
          onDeletePreset={onDeletePreset}
        />

        {/* BLOCK 1: Revelado y Color */}
        <section className="border-b border-[#1f1f23]">
          <div className="flex h-7 items-center justify-between bg-[#151518] px-2.5">
            <button
              type="button"
              onClick={() => setDevelopOpen((o) => !o)}
              className="flex flex-1 items-center gap-1.5 text-left"
            >
              {developOpen ? (
                <ChevronDown className="h-3 w-3 text-[#7c7c85]" />
              ) : (
                <ChevronRight className="h-3 w-3 text-[#7c7c85]" />
              )}
              <span className="text-[10px] font-semibold tracking-[0.08em] text-[#d4d4da] uppercase">
                Revelado
              </span>
              {developDirty && (
                <span className="h-1 w-1 rounded-full bg-[#c6a87c]" />
              )}
            </button>
            <button
              type="button"
              onClick={onResetDevelop}
              title="Restablecer Revelado en la capa activa"
              className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#66666e] hover:bg-[#222227] hover:text-[#efece6]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          </div>

          {developOpen && (
            <div className="space-y-1.5 border-t border-[#1f1f23] bg-[#111113] px-2.5 py-2">
              <PrecisionSlider
                id="dev-exposure"
                label="Exposición"
                value={develop.exposure}
                min={-2}
                max={2}
                step={0.05}
                decimals={2}
                suffix=" EV"
                bipolar
                signed
                onChange={(v) => onUpdateDevelop({ exposure: v })}
              />
              <PrecisionSlider
                id="dev-contrast"
                label="Contraste"
                value={develop.contrast}
                min={-100}
                max={100}
                bipolar
                signed
                onChange={(v) => onUpdateDevelop({ contrast: v })}
              />
              <PrecisionSlider
                id="dev-highlights"
                label="Altas luces"
                value={develop.highlights}
                min={-100}
                max={100}
                bipolar
                signed
                onChange={(v) => onUpdateDevelop({ highlights: v })}
              />
              <PrecisionSlider
                id="dev-shadows"
                label="Sombras"
                value={develop.shadows}
                min={-100}
                max={100}
                bipolar
                signed
                onChange={(v) => onUpdateDevelop({ shadows: v })}
              />
              <PrecisionSlider
                id="dev-temperature"
                label="Temperatura"
                value={develop.temperature}
                min={-100}
                max={100}
                bipolar
                signed
                trackGradient="linear-gradient(90deg, #4b7bb8 0%, #3a3a42 50%, #c88d4b 100%)"
                onChange={(v) => onUpdateDevelop({ temperature: v })}
              />
              <PrecisionSlider
                id="dev-saturation"
                label="Saturación"
                value={develop.saturation}
                min={-100}
                max={100}
                bipolar
                signed
                onChange={(v) => onUpdateDevelop({ saturation: v })}
              />
            </div>
          )}
        </section>

        {/* BLOCK 2: Ruedas Cromáticas (3-Way Color Balance) */}
        <section className="border-b border-[#1f1f23]">
          <div className="flex h-7 items-center justify-between bg-[#151518] px-2.5">
            <button
              type="button"
              id="toggle-section-color-wheels"
              onClick={() => setColorWheelsOpen((o) => !o)}
              className="flex flex-1 items-center gap-1.5 text-left"
            >
              {colorWheelsOpen ? (
                <ChevronDown className="h-3 w-3 text-[#7c7c85]" />
              ) : (
                <ChevronRight className="h-3 w-3 text-[#7c7c85]" />
              )}
              <Disc className="h-3 w-3 text-[#8e8b84]" />
              <span className="text-[10px] font-semibold tracking-[0.08em] text-[#d4d4da] uppercase">
                Ruedas de Color
              </span>
              {colorWheelsDirty && (
                <span className="h-1 w-1 rounded-full bg-[#c6a87c]" />
              )}
            </button>
            <button
              type="button"
              onClick={onResetColorWheels}
              title="Restablecer todas las ruedas cromáticas"
              className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#66666e] hover:bg-[#222227] hover:text-[#efece6]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          </div>

          {colorWheelsOpen && (
            <div className="border-t border-[#1f1f23] bg-[#111113] px-2.5 py-2.5">
              <ColorWheels
                wheels={colorWheels}
                onChangeWheel={onUpdateColorWheel}
                onResetAll={onResetColorWheels}
              />
            </div>
          )}
        </section>

        {/* BLOCK 3: Curvas (Luma, RGB, R, G, B) */}
        <section className="border-b border-[#1f1f23]">
          <div className="flex h-7 items-center justify-between bg-[#151518] px-2.5">
            <button
              type="button"
              id="toggle-section-curves"
              onClick={() => setCurvesOpen((o) => !o)}
              className="flex flex-1 items-center gap-1.5 text-left"
            >
              {curvesOpen ? (
                <ChevronDown className="h-3 w-3 text-[#7c7c85]" />
              ) : (
                <ChevronRight className="h-3 w-3 text-[#7c7c85]" />
              )}
              <Activity className="h-3 w-3 text-[#8e8b84]" />
              <span className="text-[10px] font-semibold tracking-[0.08em] text-[#d4d4da] uppercase">
                Curvas
              </span>
              {curvesDirty && (
                <span className="h-1 w-1 rounded-full bg-[#c6a87c]" />
              )}
            </button>
            <button
              type="button"
              onClick={onResetAllCurves}
              title="Restablecer todas las curvas"
              className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#66666e] hover:bg-[#222227] hover:text-[#efece6]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          </div>

          {curvesOpen && (
            <div className="border-t border-[#1f1f23] bg-[#111113] px-2.5 py-2">
              <CurveEditor
                curves={curves}
                histogram={histogram}
                onChangeChannel={onUpdateCurveChannel}
                onResetAll={onResetAllCurves}
              />
            </div>
          )}
        </section>

        {/* BLOCK 4: Color Editor / Slice HSL */}
        <section className="border-b border-[#1f1f23]">
          <div className="flex h-7 items-center justify-between bg-[#151518] px-2.5">
            <button
              type="button"
              id="toggle-section-color-editor"
              onClick={() => setColorEditorOpen((o) => !o)}
              className="flex flex-1 items-center gap-1.5 text-left"
            >
              {colorEditorOpen ? (
                <ChevronDown className="h-3 w-3 text-[#7c7c85]" />
              ) : (
                <ChevronRight className="h-3 w-3 text-[#7c7c85]" />
              )}
              <Palette className="h-3 w-3 text-[#8e8b84]" />
              <span className="text-[10px] font-semibold tracking-[0.08em] text-[#d4d4da] uppercase">
                Color Editor (HSL)
              </span>
              {colorEditorDirty && (
                <span className="h-1 w-1 rounded-full bg-[#c6a87c]" />
              )}
            </button>
            <button
              type="button"
              onClick={onResetColorEditor}
              title="Restablecer Color Editor"
              className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#66666e] hover:bg-[#222227] hover:text-[#efece6]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          </div>

          {colorEditorOpen && (
            <div className="space-y-2 border-t border-[#1f1f23] bg-[#111113] px-2.5 py-2">
              {/* Quick Skin Tone Mode Toggle */}
              <button
                type="button"
                id="btn-skin-tone-mode"
                onClick={() => {
                  const nextMode = !colorEditor.skinToneMode;
                  onUpdateColorEditor((prev) => ({
                    ...prev,
                    skinToneMode: nextMode,
                  }));
                  if (nextMode) {
                    setSelectedColorRange("oranges");
                  }
                }}
                className={`flex w-full items-center justify-between rounded-[2px] border px-2 py-1 text-[10px] font-medium transition-colors ${
                  colorEditor.skinToneMode
                    ? "border-[#c6a87c]/70 bg-[#c6a87c]/12 text-[#efece6]"
                    : "border-[#26262a] bg-[#18181b] text-[#9a9aa2] hover:border-[#3c3c44] hover:text-[#efece6]"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <UserRound className="h-3 w-3 text-[#d2844c]" />
                  <span>Tono de piel</span>
                </span>
                <span className="font-mono text-[9px] uppercase text-[#c6a87c]">
                  {colorEditor.skinToneMode ? "ON" : "OFF"}
                </span>
              </button>

              {colorEditor.skinToneMode && (
                <PrecisionSlider
                  id="hsl-skin-uniformity"
                  label="Uniformidad"
                  value={colorEditor.skinUniformity}
                  min={0}
                  max={100}
                  suffix="%"
                  onChange={(v) =>
                    onUpdateColorEditor((prev) => ({ ...prev, skinUniformity: v }))
                  }
                />
              )}

              {/* 7 color range swatch selector */}
              <div className="grid grid-cols-7 gap-1">
                {COLOR_RANGE_META.map((range) => {
                  const isSelected = selectedColorRange === range.id;
                  const val = colorEditor.ranges[range.id];
                  const modified =
                    val &&
                    (Math.abs(val.hue) > 0.1 ||
                      Math.abs(val.saturation) > 0.1 ||
                      Math.abs(val.luminance) > 0.1);
                  const mutedInSkin =
                    colorEditor.skinToneMode &&
                    range.id !== "reds" &&
                    range.id !== "oranges" &&
                    range.id !== "yellows";

                  return (
                    <button
                      key={range.id}
                      type="button"
                      id={`hsl-range-${range.id}`}
                      onClick={() => setSelectedColorRange(range.id)}
                      title={range.label}
                      className={`relative flex h-6 items-center justify-center rounded-[2px] border transition-colors ${
                        isSelected
                          ? "border-[#efece6]/70 bg-[#222227]"
                          : "border-[#222227] bg-[#161619] hover:border-[#38383f]"
                      } ${mutedInSkin ? "opacity-30" : ""}`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: range.swatch }}
                      />
                      {modified && (
                        <span className="absolute right-0.5 top-0.5 h-1 w-1 rounded-full bg-[#c6a87c]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected range label + individual reset */}
              <div className="flex items-center justify-between text-[10px]">
                <span className="flex items-center gap-1.5 text-[#d4d4da]">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: activeRangeMeta.swatch }}
                  />
                  {activeRangeMeta.label}
                </span>
                <button
                  type="button"
                  onClick={resetActiveRange}
                  className="text-[9.5px] text-[#7c7c85] hover:text-[#c6a87c]"
                >
                  Reset
                </button>
              </div>

              {/* Hue / Saturation / Luminance sliders */}
              <div className="space-y-1.5 border-t border-[#1f1f23] pt-1.5">
                <PrecisionSlider
                  id="hsl-hue"
                  label="Matiz"
                  value={activeRangeValues.hue}
                  min={-30}
                  max={30}
                  step={1}
                  suffix="°"
                  bipolar
                  signed
                  onChange={(v) => updateRangeField({ hue: v })}
                />
                <PrecisionSlider
                  id="hsl-sat"
                  label="Saturación"
                  value={activeRangeValues.saturation}
                  min={-100}
                  max={100}
                  bipolar
                  signed
                  onChange={(v) => updateRangeField({ saturation: v })}
                />
                <PrecisionSlider
                  id="hsl-luma"
                  label="Luminancia"
                  value={activeRangeValues.luminance}
                  min={-100}
                  max={100}
                  bipolar
                  signed
                  onChange={(v) => updateRangeField({ luminance: v })}
                />
              </div>
            </div>
          )}
        </section>

        {/* BLOCK 5: Detalle, Estructura y Acabado Fílmico */}
        <section className="border-b border-[#1f1f23]">
          <div className="flex h-7 items-center justify-between bg-[#151518] px-2.5">
            <button
              type="button"
              id="toggle-section-detail"
              onClick={() => setDetailOpen((o) => !o)}
              className="flex flex-1 items-center gap-1.5 text-left"
            >
              {detailOpen ? (
                <ChevronDown className="h-3 w-3 text-[#7c7c85]" />
              ) : (
                <ChevronRight className="h-3 w-3 text-[#7c7c85]" />
              )}
              <Film className="h-3 w-3 text-[#8e8b84]" />
              <span className="text-[10px] font-semibold tracking-[0.08em] text-[#d4d4da] uppercase">
                Detalle y Grano
              </span>
              {detailDirty && (
                <span className="h-1 w-1 rounded-full bg-[#c6a87c]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onResetDetail();
                onResetEffects();
              }}
              title="Restablecer Detalle, Viñeta y Grano"
              className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#66666e] hover:bg-[#222227] hover:text-[#efece6]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          </div>

          {detailOpen && (
            <div className="space-y-2.5 border-t border-[#1f1f23] bg-[#111113] px-2.5 py-2">
              <div className="space-y-1.5">
                <p className="text-[9px] font-semibold tracking-[0.08em] text-[#6c6c75] uppercase">
                  Micro-contraste
                </p>
                <PrecisionSlider
                  id="detail-clarity"
                  label="Claridad"
                  value={detail.clarity}
                  min={-100}
                  max={100}
                  bipolar
                  signed
                  onChange={(v) => onUpdateDetail({ clarity: v })}
                />
                <PrecisionSlider
                  id="detail-structure"
                  label="Estructura"
                  value={detail.structure}
                  min={-100}
                  max={100}
                  bipolar
                  signed
                  onChange={(v) => onUpdateDetail({ structure: v })}
                />
              </div>

              <div className="space-y-1.5 border-t border-[#1f1f23] pt-2">
                <p className="text-[9px] font-semibold tracking-[0.08em] text-[#6c6c75] uppercase">
                  Viñeta
                </p>
                <PrecisionSlider
                  id="fx-vignette-amount"
                  label="Intensidad"
                  value={effects.vignetteAmount}
                  min={-100}
                  max={100}
                  bipolar
                  signed
                  onChange={(v) => onUpdateEffects({ vignetteAmount: v })}
                />
                <PrecisionSlider
                  id="fx-vignette-feather"
                  label="Pluma"
                  value={effects.vignetteFeather}
                  min={0}
                  max={100}
                  defaultValue={55}
                  suffix="%"
                  onChange={(v) => onUpdateEffects({ vignetteFeather: v })}
                />
                <PrecisionSlider
                  id="fx-vignette-midpoint"
                  label="Punto medio"
                  value={effects.vignetteMidpoint}
                  min={0}
                  max={100}
                  defaultValue={48}
                  suffix="%"
                  onChange={(v) => onUpdateEffects({ vignetteMidpoint: v })}
                />
              </div>

              <div className="space-y-1.5 border-t border-[#1f1f23] pt-2">
                <p className="text-[9px] font-semibold tracking-[0.08em] text-[#6c6c75] uppercase">
                  Grano fílmico
                </p>
                <PrecisionSlider
                  id="fx-grain-amount"
                  label="Cantidad"
                  value={effects.grainAmount}
                  min={0}
                  max={100}
                  suffix="%"
                  onChange={(v) => onUpdateEffects({ grainAmount: v })}
                />
                <PrecisionSlider
                  id="fx-grain-size"
                  label="Tamaño"
                  value={effects.grainSize}
                  min={0}
                  max={100}
                  defaultValue={32}
                  suffix="%"
                  onChange={(v) => onUpdateEffects({ grainSize: v })}
                />
              </div>
            </div>
          )}
        </section>

        {/* BLOCK 6: IA por Zonas */}
        <section className="border-b border-[#1f1f23]">
          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            className="flex h-7 w-full items-center justify-between bg-[#151518] px-2.5 text-left"
          >
            <span className="flex items-center gap-1.5">
              {aiOpen ? (
                <ChevronDown className="h-3 w-3 text-[#7c7c85]" />
              ) : (
                <ChevronRight className="h-3 w-3 text-[#7c7c85]" />
              )}
              <Wand2 className="h-3 w-3 text-[#8e8b84]" />
              <span className="text-[10px] font-semibold tracking-[0.08em] text-[#d4d4da] uppercase">
                IA por Zonas
              </span>
            </span>
          </button>

          {aiOpen && (
            <div className="divide-y divide-[#1c1c20] border-t border-[#1f1f23]">
              {ZONE_LIST.map((zone) => {
                const meta = LAYER_TYPE_META[zone];
                const Icon = ZONE_ICONS[zone];
                const zoneLayer = findZoneLayer(zone);
                const params = zoneLayer?.zoneParams[zone] ?? DEFAULT_ZONE_PARAMS[zone];
                const isExpanded = expandedZone === zone;
                const maskShown = Boolean(zoneLayer?.mask.overlayVisible);
                const isBusy = segmentingZone === zone;

                const hasActiveValues = (() => {
                  if (zone === "skin") {
                    const p = params as ZoneParamsMap["skin"];
                    return (
                      p.smoothing > 0 ||
                      p.evenTone > 0 ||
                      Math.abs(p.localTemp ?? 0) > 0 ||
                      p.shineControl > 0 ||
                      (p.blemishCleanup ?? 0) > 0
                    );
                  }
                  if (zone === "eyes") {
                    const p = params as ZoneParamsMap["eyes"];
                    return p.brighten > 0 || p.reduceRedness > 0 || p.catchlight > 0;
                  }
                  if (zone === "clothing") {
                    const p = params as ZoneParamsMap["clothing"];
                    return p.softenWrinkles > 0 || p.removeLint > 0 || p.toneShift !== 0;
                  }
                  const p = params as ZoneParamsMap["background"];
                  return p.cleanDistractions > 0 || p.blur > 0 || p.vignette > 0;
                })();

                return (
                  <div key={zone} className="bg-[#121214]">
                    <div className="flex h-7 items-center gap-1.5 px-2.5 hover:bg-[#17171a]">
                      <button
                        type="button"
                        onClick={() => setExpandedZone(isExpanded ? null : zone)}
                        className="flex flex-1 items-center gap-2 text-left"
                      >
                        <Icon className="h-3 w-3 text-[#9a9aa2]" />
                        <span className="text-[10.5px] font-medium text-[#d8d8e0]">
                          {meta.label}
                        </span>
                        {hasActiveValues && (
                          <span className="h-1 w-1 rounded-full bg-[#c6a87c]" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleZoneMaskOverlay(zone)}
                        title={
                          maskShown
                            ? `Ocultar máscara de ${meta.label}`
                            : `Ver máscara de ${meta.label}`
                        }
                        className={`flex h-5 items-center gap-1 rounded-[2px] border px-1.5 text-[9.5px] font-medium transition-colors ${
                          maskShown
                            ? "border-[#e03e3e]/60 bg-[#e03e3e]/15 text-[#f3b6b6]"
                            : "border-transparent bg-transparent text-[#7c7c85] hover:bg-[#222227] hover:text-[#efece6]"
                        }`}
                      >
                        {maskShown ? (
                          <EyeOff className="h-2.5 w-2.5" />
                        ) : (
                          <Eye className="h-2.5 w-2.5" />
                        )}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="space-y-2 border-t border-[#1c1c20] bg-[#101012] px-2.5 py-2">
                        {zone === "skin" && (
                          <>
                            {/* 1. Limpieza */}
                            <div className="space-y-1.5">
                              <p className="text-[9px] font-semibold tracking-[0.08em] text-[#6c6c75] uppercase">
                                1 · Limpieza
                              </p>
                              <PrecisionSlider
                                id="zone-skin-blemish"
                                label="Micro-imperfecciones"
                                value={(params as ZoneParamsMap["skin"]).blemishCleanup ?? 0}
                                min={0}
                                max={100}
                                suffix="%"
                                onChange={(v) =>
                                  onUpdateZoneParams("skin", { blemishCleanup: v })
                                }
                              />
                              <PrecisionSlider
                                id="zone-skin-shine"
                                label="Brillos locales"
                                value={(params as ZoneParamsMap["skin"]).shineControl}
                                min={0}
                                max={100}
                                suffix="%"
                                onChange={(v) =>
                                  onUpdateZoneParams("skin", { shineControl: v })
                                }
                              />
                            </div>

                            {/* 2. Suavidad (Separación de frecuencias real) */}
                            <div className="space-y-1.5 border-t border-[#1c1c20] pt-2">
                              <p className="text-[9px] font-semibold tracking-[0.08em] text-[#6c6c75] uppercase">
                                2 · Suavidad (HF/LF)
                              </p>
                              <PrecisionSlider
                                id="zone-skin-smooth"
                                label="Suavidad"
                                value={(params as ZoneParamsMap["skin"]).smoothing}
                                min={0}
                                max={100}
                                suffix="%"
                                onChange={(v) =>
                                  onUpdateZoneParams("skin", { smoothing: v })
                                }
                              />
                              <PrecisionSlider
                                id="zone-skin-texture"
                                label="Preservar Textura"
                                value={(params as ZoneParamsMap["skin"]).texturePreserve ?? 75}
                                min={0}
                                max={100}
                                defaultValue={75}
                                suffix="%"
                                onChange={(v) =>
                                  onUpdateZoneParams("skin", { texturePreserve: v })
                                }
                              />
                            </div>

                            {/* 3. Matizador entre tonos */}
                            <div className="space-y-1.5 border-t border-[#1c1c20] pt-2">
                              <p className="text-[9px] font-semibold tracking-[0.08em] text-[#6c6c75] uppercase">
                                3 · Matizador
                              </p>
                              <PrecisionSlider
                                id="zone-skin-even"
                                label="Igualado de Tono"
                                value={(params as ZoneParamsMap["skin"]).evenTone}
                                min={0}
                                max={100}
                                suffix="%"
                                onChange={(v) =>
                                  onUpdateZoneParams("skin", { evenTone: v })
                                }
                              />
                              <PrecisionSlider
                                id="zone-skin-local-temp"
                                label="Temperatura Local"
                                value={(params as ZoneParamsMap["skin"]).localTemp ?? 0}
                                min={-100}
                                max={100}
                                defaultValue={0}
                                bipolar
                                signed
                                trackGradient="linear-gradient(90deg, #4b7bb8 0%, #3a3a42 50%, #c88d4b 100%)"
                                onChange={(v) =>
                                  onUpdateZoneParams("skin", { localTemp: v })
                                }
                              />
                              <PrecisionSlider
                                id="zone-skin-mat-opacity"
                                label="Opacidad"
                                value={(params as ZoneParamsMap["skin"]).skinToneOpacity ?? 100}
                                min={0}
                                max={100}
                                defaultValue={100}
                                suffix="%"
                                onChange={(v) =>
                                  onUpdateZoneParams("skin", { skinToneOpacity: v })
                                }
                              />
                            </div>

                            <button
                              type="button"
                              id="btn-split-skin-layers"
                              onClick={onSplitSkinLayers}
                              title="Crea 3 capas separadas en el stack: Limpieza, Suavidad (HF/LF) y Matizador"
                              className="flex w-full items-center justify-center gap-1.5 rounded-[2px] border border-[#26262a] bg-[#18181b] py-1 text-[9.5px] font-medium text-[#c4c4cc] transition-colors hover:border-[#c6a87c]/55 hover:text-[#d6be99]"
                            >
                              <Layers className="h-2.5 w-2.5 text-[#c6a87c]" />
                              <span>Separar en 3 capas</span>
                            </button>
                          </>
                        )}

                        {zone === "eyes" && (
                          <>
                            <PrecisionSlider
                              id="zone-eyes-brighten"
                              label="Aclarar mirada"
                              value={(params as ZoneParamsMap["eyes"]).brighten}
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) => onUpdateZoneParams("eyes", { brighten: v })}
                            />
                            <PrecisionSlider
                              id="zone-eyes-redness"
                              label="Reducir rojeces"
                              value={(params as ZoneParamsMap["eyes"]).reduceRedness}
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) =>
                                onUpdateZoneParams("eyes", { reduceRedness: v })
                              }
                            />
                            <PrecisionSlider
                              id="zone-eyes-catchlight"
                              label="Catchlight"
                              value={(params as ZoneParamsMap["eyes"]).catchlight}
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) => onUpdateZoneParams("eyes", { catchlight: v })}
                            />
                          </>
                        )}

                        {zone === "clothing" && (
                          <>
                            <PrecisionSlider
                              id="zone-clothing-wrinkles"
                              label="Suavizar arrugas"
                              value={(params as ZoneParamsMap["clothing"]).softenWrinkles}
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) =>
                                onUpdateZoneParams("clothing", { softenWrinkles: v })
                              }
                            />
                            <PrecisionSlider
                              id="zone-clothing-lint"
                              label="Quitar pelusas"
                              value={(params as ZoneParamsMap["clothing"]).removeLint}
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) =>
                                onUpdateZoneParams("clothing", { removeLint: v })
                              }
                            />
                            <PrecisionSlider
                              id="zone-clothing-tone"
                              label="Ajuste de tono"
                              value={(params as ZoneParamsMap["clothing"]).toneShift}
                              min={-100}
                              max={100}
                              bipolar
                              signed
                              onChange={(v) =>
                                onUpdateZoneParams("clothing", { toneShift: v })
                              }
                            />
                          </>
                        )}

                        {zone === "background" && (
                          <>
                            <PrecisionSlider
                              id="zone-bg-clean"
                              label="Limpiar distracciones"
                              value={
                                (params as ZoneParamsMap["background"]).cleanDistractions
                              }
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) =>
                                onUpdateZoneParams("background", { cleanDistractions: v })
                              }
                            />
                            <PrecisionSlider
                              id="zone-bg-blur"
                              label="Desenfoque"
                              value={(params as ZoneParamsMap["background"]).blur}
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) =>
                                onUpdateZoneParams("background", { blur: v })
                              }
                            />
                            <PrecisionSlider
                              id="zone-bg-vignette"
                              label="Oscurecer bordes"
                              value={(params as ZoneParamsMap["background"]).vignette}
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) =>
                                onUpdateZoneParams("background", { vignette: v })
                              }
                            />
                          </>
                        )}

                        <div className="flex items-center gap-1 pt-0.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onRunAutoSegment(zone)}
                            className="flex flex-1 items-center justify-center gap-1 rounded-[2px] border border-[#26262a] bg-[#18181b] px-2 py-1 text-[9.5px] font-medium text-[#c4c4cc] transition-colors hover:border-[#c6a87c]/55 hover:text-[#d6be99] disabled:opacity-45"
                          >
                            {isBusy ? (
                              <Loader2 className="h-2.5 w-2.5 animate-spin text-[#c6a87c]" />
                            ) : (
                              <Sparkles className="h-2.5 w-2.5 text-[#c6a87c]" />
                            )}
                            <span>{isBusy ? "Segmentando…" : "Auto-IA"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onLinkOrCreateZoneLayer(zone)}
                            title={
                              zoneLayer
                                ? `Enfocar capa "${zoneLayer.name}"`
                                : `Crear nueva capa de ${meta.label}`
                            }
                            className="flex items-center justify-center gap-1 rounded-[2px] border border-[#26262a] bg-[#18181b] px-2 py-1 text-[9.5px] font-medium text-[#a0a0a8] transition-colors hover:border-[#3c3c44] hover:text-[#efece6]"
                          >
                            <Link2 className="h-2.5 w-2.5" />
                            <span>{zoneLayer ? "Capa" : "Crear"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onResetZone(zone)}
                            title={`Restablecer ${meta.label}`}
                            aria-label={`Restablecer ${meta.label}`}
                            className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[2px] border border-[#26262a] bg-[#18181b] text-[#66666e] hover:bg-[#222227] hover:text-[#efece6]"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between text-[9px] text-[#5c5c64]">
                          <span className="truncate">
                            {zoneLayer ? zoneLayer.name : "Sin máscara"}
                          </span>
                          <span className="font-mono uppercase">
                            {zoneLayer?.mask.source ?? "—"}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Footer AI provider switch */}
      <div className="flex h-7 items-center justify-between gap-2 border-t border-[#1f1f23] bg-[#101012] px-2.5 text-[9.5px] text-[#66666e]">
        <span className="truncate font-mono">{providerId}</span>
        <button
          type="button"
          id="btn-toggle-ai-provider"
          onClick={onToggleAiMode}
          title="Alternar entre segmentación real MediaPipe Tasks Vision y modo offline local"
          className={`shrink-0 rounded-[2px] border px-1.5 py-[1px] font-mono text-[8.5px] uppercase transition-colors ${
            aiMode === "mediapipe"
              ? "border-[#c6a87c]/50 bg-[#c6a87c]/12 text-[#d6be99]"
              : "border-[#26262a] bg-[#18181b] text-[#8e8e96] hover:text-[#efece6]"
          }`}
        >
          {aiMode === "mediapipe" ? "MediaPipe" : "Local"}
        </button>
      </div>
    </aside>
  );
}
