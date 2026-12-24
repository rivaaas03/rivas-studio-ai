"use client";

import React, { useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronRight,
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
  hasColorEditorAdjustments,
  hasCurvesAdjustments,
  hasDetailAdjustments,
  hasDevelopAdjustments,
  hasEffectsAdjustments,
} from "@/engine/defaults";
import { createDefaultCurves } from "@/engine/curveUtils";
import { Histogram } from "./Histogram";
import { PrecisionSlider } from "./PrecisionSlider";
import { CurveEditor } from "./CurveEditor";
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
  const [colorEditorOpen, setColorEditorOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(true);
  const [expandedZone, setExpandedZone] = useState<ZoneId | null>("skin");
  const [selectedColorRange, setSelectedColorRange] = useState<ColorRangeId>("oranges");

  if (collapsed) {
    return (
      <div className="flex h-full w-10 shrink-0 flex-col items-center border-l border-[#272521] bg-[#141416] py-2.5 select-none">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expandir inspector"
          title="Expandir inspector"
          className="flex h-7 w-7 items-center justify-center rounded border border-[#272521] bg-[#1b1b1f] text-[#b4b4be] hover:border-[#3c3934] hover:text-[#efece6]"
        >
          <PanelRightOpen className="h-3.5 w-3.5" />
        </button>
        <span className="mt-8 [writing-mode:vertical-rl] rotate-180 text-[10px] font-semibold tracking-[0.14em] text-[#6f6f7a] uppercase">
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
  const colorEditorDirty = hasColorEditorAdjustments(colorEditor);
  const detailDirty = hasDetailAdjustments(detail) || hasEffectsAdjustments(effects);

  return (
    <aside className="flex h-full w-[296px] shrink-0 flex-col border-l border-[#272521] bg-[#141416] select-none lg:w-[312px]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#272521] px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#c6a87c]" />
          <h2 className="text-[11px] font-semibold tracking-[0.06em] text-[#efece6] uppercase">
            Inspector
          </h2>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Colapsar inspector"
          title="Colapsar inspector"
          className="flex h-6 w-6 items-center justify-center rounded text-[#8e8b84] hover:bg-[#222228] hover:text-[#efece6]"
        >
          <PanelRightClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable Inspector Content */}
      <div className="c1-scroll flex-1 space-y-2.5 overflow-y-auto p-2.5">
        {/* Live Histogram */}
        <Histogram data={histogram} />

        {/* Active Layer Target Pill */}
        <div className="flex items-center justify-between rounded border border-[#272521] bg-[#1b1b1f] px-2.5 py-1 text-[11px]">
          <span className="text-[#7c7c88]">Editando capa</span>
          <span className="truncate max-w-[165px] font-medium text-[#efece6]">
            {selectedLayer ? selectedLayer.name : "Auto-crear al ajustar"}
          </span>
        </div>

        {/* Reusable Studio Presets */}
        <PresetsPanel
          presets={presets}
          activePresetId={activePresetId}
          onApplyPreset={onApplyPreset}
          onSavePreset={onSavePreset}
          onDeletePreset={onDeletePreset}
        />

        {/* BLOCK 1: Revelado y Color */}
        <section className="overflow-hidden rounded border border-[#272521] bg-[#17171b]">
          <div className="flex items-center justify-between border-b border-[#272521] bg-[#1b1b1f] px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => setDevelopOpen((o) => !o)}
              className="flex flex-1 items-center gap-1.5 text-left"
            >
              {developOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#8e8b84]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#8e8b84]" />
              )}
              <span className="text-[11px] font-semibold tracking-[0.04em] text-[#efece6] uppercase">
                Revelado y Color
              </span>
              {developDirty && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#c6a87c]" />
              )}
            </button>
            <button
              type="button"
              onClick={onResetDevelop}
              title="Restablecer Revelado y Color en la capa activa"
              className="flex h-5 w-5 items-center justify-center rounded text-[#6f6f7a] hover:bg-[#26262d] hover:text-[#efece6]"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>

          {developOpen && (
            <div className="space-y-2 p-2.5">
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
                trackGradient="linear-gradient(90deg, #4b7bb8 0%, #3c3934 50%, #c88d4b 100%)"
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

        {/* BLOCK 2: Curvas (RGB y Luma) */}
        <section className="overflow-hidden rounded border border-[#272521] bg-[#17171b]">
          <div className="flex items-center justify-between border-b border-[#272521] bg-[#1b1b1f] px-2.5 py-1.5">
            <button
              type="button"
              id="toggle-section-curves"
              onClick={() => setCurvesOpen((o) => !o)}
              className="flex flex-1 items-center gap-1.5 text-left"
            >
              {curvesOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#8e8b84]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#8e8b84]" />
              )}
              <Activity className="h-3 w-3 text-[#c6a87c]" />
              <span className="text-[11px] font-semibold tracking-[0.04em] text-[#efece6] uppercase">
                Curvas
              </span>
              {curvesDirty && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#c6a87c]" />
              )}
            </button>
            <button
              type="button"
              onClick={onResetAllCurves}
              title="Restablecer todas las curvas"
              className="flex h-5 w-5 items-center justify-center rounded text-[#6f6f7a] hover:bg-[#26262d] hover:text-[#efece6]"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>

          {curvesOpen && (
            <div className="p-2.5">
              <CurveEditor
                curves={curves}
                histogram={histogram}
                onChangeChannel={onUpdateCurveChannel}
                onResetAll={onResetAllCurves}
              />
            </div>
          )}
        </section>

        {/* BLOCK 3: Color Editor / Slice HSL */}
        <section className="overflow-hidden rounded border border-[#272521] bg-[#17171b]">
          <div className="flex items-center justify-between border-b border-[#272521] bg-[#1b1b1f] px-2.5 py-1.5">
            <button
              type="button"
              id="toggle-section-color-editor"
              onClick={() => setColorEditorOpen((o) => !o)}
              className="flex flex-1 items-center gap-1.5 text-left"
            >
              {colorEditorOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#8e8b84]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#8e8b84]" />
              )}
              <Palette className="h-3 w-3 text-[#c6a87c]" />
              <span className="text-[11px] font-semibold tracking-[0.04em] text-[#efece6] uppercase">
                Color Editor (HSL)
              </span>
              {colorEditorDirty && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#c6a87c]" />
              )}
            </button>
            <button
              type="button"
              onClick={onResetColorEditor}
              title="Restablecer Color Editor"
              className="flex h-5 w-5 items-center justify-center rounded text-[#6f6f7a] hover:bg-[#26262d] hover:text-[#efece6]"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>

          {colorEditorOpen && (
            <div className="space-y-2.5 p-2.5">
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
                className={`flex w-full items-center justify-between rounded-[2px] border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  colorEditor.skinToneMode
                    ? "border-[#c6a87c] bg-[#c6a87c]/15 text-[#efece6]"
                    : "border-[#272521] bg-[#1b1b1f] text-[#a6a299] hover:border-[#3c3934] hover:text-[#efece6]"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <UserRound className="h-3.5 w-3.5 text-[#d2844c]" />
                  <span>Modo Tono de Piel</span>
                </span>
                <span className="font-mono text-[9.5px] uppercase text-[#c6a87c]">
                  {colorEditor.skinToneMode ? "Activo" : "Off"}
                </span>
              </button>

              {colorEditor.skinToneMode && (
                <PrecisionSlider
                  id="hsl-skin-uniformity"
                  label="Uniformidad de piel"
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
                      className={`relative flex h-7 items-center justify-center rounded-[2px] border transition-colors ${
                        isSelected
                          ? "border-[#efece6] bg-[#222228]"
                          : "border-[#272521] bg-[#141416] hover:border-[#3c3934]"
                      } ${mutedInSkin ? "opacity-35" : ""}`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/40"
                        style={{ backgroundColor: range.swatch }}
                      />
                      {modified && (
                        <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[#c6a87c]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected range label + individual reset */}
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="flex items-center gap-1.5 font-medium text-[#efece6]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: activeRangeMeta.swatch }}
                  />
                  {activeRangeMeta.label}
                </span>
                <button
                  type="button"
                  onClick={resetActiveRange}
                  className="text-[10px] text-[#8e8b84] hover:text-[#c6a87c]"
                >
                  Reset rango
                </button>
              </div>

              {/* Hue / Saturation / Luminance sliders */}
              <div className="space-y-2 border-t border-[#222228] pt-2">
                <PrecisionSlider
                  id="hsl-hue"
                  label="Matiz (Hue)"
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

        {/* BLOCK 4: Detalle, Estructura y Acabado Fílmico */}
        <section className="overflow-hidden rounded border border-[#272521] bg-[#17171b]">
          <div className="flex items-center justify-between border-b border-[#272521] bg-[#1b1b1f] px-2.5 py-1.5">
            <button
              type="button"
              id="toggle-section-detail"
              onClick={() => setDetailOpen((o) => !o)}
              className="flex flex-1 items-center gap-1.5 text-left"
            >
              {detailOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#8e8b84]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#8e8b84]" />
              )}
              <Film className="h-3 w-3 text-[#c6a87c]" />
              <span className="text-[11px] font-semibold tracking-[0.04em] text-[#efece6] uppercase">
                Detalle y Fílmico
              </span>
              {detailDirty && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#c6a87c]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onResetDetail();
                onResetEffects();
              }}
              title="Restablecer Detalle, Viñeta y Grano"
              className="flex h-5 w-5 items-center justify-center rounded text-[#6f6f7a] hover:bg-[#26262d] hover:text-[#efece6]"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>

          {detailOpen && (
            <div className="space-y-3 p-2.5">
              {/* Claridad y Estructura */}
              <div className="space-y-2">
                <p className="text-[9.5px] font-semibold tracking-[0.06em] text-[#8e8b84] uppercase">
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

              {/* Viñeta */}
              <div className="space-y-2 border-t border-[#222228] pt-2.5">
                <p className="text-[9.5px] font-semibold tracking-[0.06em] text-[#8e8b84] uppercase">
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
                  label="Pluma (Feather)"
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

              {/* Grano de película */}
              <div className="space-y-2 border-t border-[#222228] pt-2.5">
                <p className="text-[9.5px] font-semibold tracking-[0.06em] text-[#8e8b84] uppercase">
                  Grano de película
                </p>
                <PrecisionSlider
                  id="fx-grain-amount"
                  label="Cantidad (Impacto)"
                  value={effects.grainAmount}
                  min={0}
                  max={100}
                  suffix="%"
                  onChange={(v) => onUpdateEffects({ grainAmount: v })}
                />
                <PrecisionSlider
                  id="fx-grain-size"
                  label="Tamaño / Rugosidad"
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

        {/* BLOCK 5: IA por Zonas (tipo Evoto) */}
        <section className="overflow-hidden rounded border border-[#272521] bg-[#17171b]">
          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            className="flex w-full items-center justify-between border-b border-[#272521] bg-[#1b1b1f] px-2.5 py-1.5 text-left"
          >
            <span className="flex items-center gap-1.5">
              {aiOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#8e8b84]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#8e8b84]" />
              )}
              <Wand2 className="h-3 w-3 text-[#c6a87c]" />
              <span className="text-[11px] font-semibold tracking-[0.04em] text-[#efece6] uppercase">
                IA por Zonas
              </span>
            </span>
            <span className="font-mono text-[9px] tracking-[0.04em] text-[#6f6f7a] uppercase">
              Evoto
            </span>
          </button>

          {aiOpen && (
            <div className="divide-y divide-[#25252b]">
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
                  <div key={zone} className="bg-[#16161a]">
                    <div className="flex items-center gap-1.5 px-2.5 py-2">
                      <button
                        type="button"
                        onClick={() => setExpandedZone(isExpanded ? null : zone)}
                        className="flex flex-1 items-center gap-2 text-left"
                      >
                        <Icon className="h-3.5 w-3.5 text-[#c8c8d2]" />
                        <span className="text-[11.5px] font-medium text-[#efece6]">
                          {meta.label}
                        </span>
                        {hasActiveValues && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#c6a87c]" />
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
                        className={`flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-medium transition-colors ${
                          maskShown
                            ? "border-[#e03e3e]/70 bg-[#e03e3e]/20 text-[#f7c5c5]"
                            : "border-[#272521] bg-[#1b1b1f] text-[#a6a299] hover:text-[#efece6]"
                        }`}
                      >
                        {maskShown ? (
                          <EyeOff className="h-2.5 w-2.5" />
                        ) : (
                          <Eye className="h-2.5 w-2.5" />
                        )}
                        <span className="hidden xl:inline">Máscara</span>
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="space-y-2.5 border-t border-[#222228] bg-[#131317] px-2.5 py-2.5">
                        {zone === "skin" && (
                          <>
                            {/* 1. Limpieza */}
                            <div className="space-y-1.5">
                              <p className="text-[9.5px] font-semibold tracking-[0.06em] text-[#8e8b84] uppercase">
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
                            <div className="space-y-1.5 border-t border-[#222228] pt-2">
                              <p className="text-[9.5px] font-semibold tracking-[0.06em] text-[#8e8b84] uppercase">
                                2 · Suavidad (Frecuencias)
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
                            <div className="space-y-1.5 border-t border-[#222228] pt-2">
                              <p className="text-[9.5px] font-semibold tracking-[0.06em] text-[#8e8b84] uppercase">
                                3 · Matizador entre tonos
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
                                trackGradient="linear-gradient(90deg, #4b7bb8 0%, #3c3934 50%, #c88d4b 100%)"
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
                              className="flex w-full items-center justify-center gap-1.5 rounded border border-[#272521] bg-[#1b1b1f] py-1.5 text-[10px] font-medium text-[#d4d4dc] transition-colors hover:border-[#c6a87c]/60 hover:text-[#d6be99]"
                            >
                              <Layers className="h-3 w-3 text-[#c6a87c]" />
                              <span>Separar piel en 3 capas</span>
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

                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onRunAutoSegment(zone)}
                            className="flex flex-1 items-center justify-center gap-1 rounded border border-[#272521] bg-[#1b1b1f] px-2 py-1.5 text-[10.5px] font-medium text-[#d4d4dc] transition-colors hover:border-[#c6a87c]/60 hover:text-[#d6be99] disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin text-[#c6a87c]" />
                            ) : (
                              <Sparkles className="h-3 w-3 text-[#c6a87c]" />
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
                            className="flex items-center justify-center gap-1 rounded border border-[#272521] bg-[#1b1b1f] px-2 py-1.5 text-[10.5px] font-medium text-[#b4b4be] transition-colors hover:border-[#3c3934] hover:text-[#efece6]"
                          >
                            <Link2 className="h-3 w-3" />
                            <span>{zoneLayer ? "Ir a capa" : "Crear capa"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onResetZone(zone)}
                            title={`Restablecer ${meta.label}`}
                            aria-label={`Restablecer ${meta.label}`}
                            className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded border border-[#272521] bg-[#1b1b1f] text-[#6f6f7a] hover:bg-[#222228] hover:text-[#efece6]"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between text-[9.5px] text-[#6f6f7a]">
                          <span>
                            {zoneLayer
                              ? `Vinculada: ${zoneLayer.name}`
                              : "Sin capa vinculada"}
                          </span>
                          <span className="font-mono uppercase">
                            {zoneLayer?.mask.source ?? "pendiente"}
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

      {/* Footer status: Toggle between real MediaPipe Tasks Vision & offline Local fallback */}
      <div className="flex items-center justify-between gap-2 border-t border-[#272521] bg-[#111114] px-3 py-2 text-[10px] text-[#6f6f7a]">
        <span className="truncate font-mono">{providerId}</span>
        <button
          type="button"
          id="btn-toggle-ai-provider"
          onClick={onToggleAiMode}
          title="Alternar entre segmentación real MediaPipe Tasks Vision y modo offline local"
          className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] uppercase transition-colors ${
            aiMode === "mediapipe"
              ? "border-[#c6a87c]/60 bg-[#c6a87c]/15 text-[#d6be99]"
              : "border-[#272521] bg-[#1b1b1f] text-[#a6a299] hover:text-[#efece6]"
          }`}
        >
          {aiMode === "mediapipe" ? "MediaPipe" : "Local"}
        </button>
      </div>
    </aside>
  );
}
