"use client";

import React, { useContext, useState } from "react";
import {
  Activity,
  Check,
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
  Pipette,
  RotateCcw,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Undo2,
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
  InspectorMode,
  SkinRetouchStage,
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
  hasZoneAdjustments,
} from "@/engine/defaults";
import { createDefaultCurves } from "@/engine/curveUtils";
import {
  createDefaultHueCurves,
  hasHueCurvesAdjustments,
} from "@/engine/hueCurveUtils";
import {
  HueCurveChannel,
  HueCurvePoint,
  HueCurvesParams,
  ScopeMode,
} from "@/types/editor";
import { Histogram } from "./Histogram";
import { PrecisionSlider, StudioInteractionContext } from "./PrecisionSlider";
import { CurveEditor } from "./CurveEditor";
import { ColorWheels } from "./ColorWheels";
import { HueCurvesEditor } from "./HueCurvesEditor";
import { PresetsPanel } from "./PresetsPanel";

interface InspectorPanelProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeMode: InspectorMode;
  onModeChange: (mode: InspectorMode) => void;
  canRevertMode: boolean;
  onRevertMode: (mode: InspectorMode) => void;
  onResetMode: (mode: InspectorMode) => void;
  histogram: HistogramData | null;
  vectorscope?: Uint8Array | null;
  scopeMode?: ScopeMode;
  onScopeModeChange?: (mode: ScopeMode) => void;
  layers: EditorLayer[];
  selectedLayer: EditorLayer | null;
  segmentingZone: ZoneId | null;
  providerId: string;
  aiMode: "mediapipe" | "simulated";
  onToggleAiMode: () => void;
  showShadowClipping?: boolean;
  showHighlightClipping?: boolean;
  onToggleShadowClipping?: () => void;
  onToggleHighlightClipping?: () => void;
  presets: StudioPreset[];
  activePresetId: string | null;
  onApplyPreset: (preset: StudioPreset) => void;
  onHoverPreset?: (preset: StudioPreset | null) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (presetId: string) => void;
  onUpdateDevelop: (patch: Partial<DevelopParams>) => void;
  onUpdateCurveChannel: (channel: CurveChannel, points: CurvePoint[]) => void;
  onResetAllCurves: () => void;
  onUpdateColorWheel: (id: ColorWheelId, next: ColorWheelValue) => void;
  onResetColorWheels: () => void;
  hueCurveChannel?: HueCurveChannel;
  onHueCurveChannelChange?: (channel: HueCurveChannel) => void;
  huePickerActive?: boolean;
  onToggleHuePicker?: () => void;
  onUpdateHueCurve?: (channel: HueCurveChannel, nextPoints: HueCurvePoint[]) => void;
  onResetHueCurveChannel?: (channel: HueCurveChannel) => void;
  onResetAllHueCurves?: () => void;
  onUpdateColorEditor: (updater: (prev: ColorEditorParams) => ColorEditorParams) => void;
  onResetColorEditor: () => void;
  onUpdateDetail: (patch: Partial<DetailParams>) => void;
  onResetDetail: () => void;
  onUpdateEffects: (patch: Partial<EffectsParams>) => void;
  onUpdateZoneParams: <Z extends ZoneId>(
    zone: Z,
    patch: Partial<ZoneParamsMap[Z]>
  ) => void;
  onResetZone: (zone: ZoneId) => void;
  onToggleZoneMaskOverlay: (zone: ZoneId) => void;
  onRunAutoSegment: (zone: ZoneId) => void;
  onLinkOrCreateZoneLayer: (zone: ZoneId) => void;
  onSplitSkinLayers: () => void;
  skinRetouchStage?: SkinRetouchStage;
  onRunAiSkinRetouch?: () => void;
  bgCleanLoading?: boolean;
  onCleanBackgroundWithGemini?: () => void;
}

const MODE_TABS: {
  id: InspectorMode;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: "develop", label: "Revelado", title: "Revelado: Balance, Tono y Presencia", icon: SlidersHorizontal },
  { id: "masks", label: "Máscaras", title: "Máscaras e IA por Zonas (Piel, Ojos, Ropa, Fondo)", icon: Wand2 },
  { id: "color", label: "Color", title: "Color: Lift/Gamma/Gain/Offset, Curvas Vectoriales y Vectorscopio", icon: Disc },
  { id: "detail", label: "Fílmico", title: "Detalle, Viñeta y Grano Fílmico", icon: Film },
];

const ZONE_ICONS: Record<ZoneId, React.ComponentType<{ className?: string }>> = {
  skin: Sparkles,
  eyes: Eye,
  clothing: Shirt,
  background: ImageIcon,
};

const ZONE_LIST: ZoneId[] = ["skin", "eyes", "clothing", "background"];

// Discreet editorial gradients reserved strictly for Temperatura, Matiz and Saturación
const GRADIENT_TEMP = "linear-gradient(90deg, #4b7bb8 0%, #3a3a42 50%, #c88d4b 100%)";
const GRADIENT_TINT = "linear-gradient(90deg, #4c8666 0%, #3a3a42 50%, #a85f8c 100%)";
const GRADIENT_SAT = "linear-gradient(90deg, #4d4d54 0%, #6c6c73 50%, #bd6b4b 100%)";

export const InspectorPanel = React.memo(function InspectorPanel({
  collapsed,
  onToggleCollapse,
  activeMode,
  onModeChange,
  canRevertMode,
  onRevertMode,
  onResetMode,
  histogram,
  vectorscope = null,
  scopeMode = "histogram",
  onScopeModeChange,
  layers,
  selectedLayer,
  segmentingZone,
  providerId,
  aiMode,
  onToggleAiMode,
  showShadowClipping,
  showHighlightClipping,
  onToggleShadowClipping,
  onToggleHighlightClipping,
  presets,
  activePresetId,
  onApplyPreset,
  onHoverPreset,
  onSavePreset,
  onDeletePreset,
  onUpdateDevelop,
  onUpdateCurveChannel,
  onResetAllCurves,
  onUpdateColorWheel,
  onResetColorWheels,
  hueCurveChannel = "hueVsHue",
  onHueCurveChannelChange,
  huePickerActive = false,
  onToggleHuePicker,
  onUpdateHueCurve,
  onResetHueCurveChannel,
  onResetAllHueCurves,
  onUpdateColorEditor,
  onResetColorEditor,
  onUpdateDetail,
  onResetDetail,
  onUpdateEffects,
  onUpdateZoneParams,
  onResetZone,
  onToggleZoneMaskOverlay,
  onRunAutoSegment,
  onLinkOrCreateZoneLayer,
  onSplitSkinLayers,
  skinRetouchStage = "idle",
  onRunAiSkinRetouch,
  bgCleanLoading = false,
  onCleanBackgroundWithGemini,
}: InspectorPanelProps) {
  const notifyDrag = useContext(StudioInteractionContext);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [toneOpen, setToneOpen] = useState(true);
  const [presenceOpen, setPresenceOpen] = useState(false);
  const [curvesOpen, setCurvesOpen] = useState(false);
  const [hueCurvesOpen, setHueCurvesOpen] = useState(true);
  const [colorWheelsOpen, setColorWheelsOpen] = useState(true);
  const [colorEditorOpen, setColorEditorOpen] = useState(false);
  const [expandedZone, setExpandedZone] = useState<ZoneId | null>("skin");
  const [selectedColorRange, setSelectedColorRange] = useState<ColorRangeId>("oranges");

  if (collapsed) {
    return (
      <div className="hidden h-full w-9 shrink-0 flex-col items-center border-l border-white/[0.06] bg-[#121212] py-2 select-none lg:flex">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expandir inspector"
          title="Expandir inspector"
          className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-white/[0.06] bg-[#1a1a1a] text-[#a3a3a3] hover:border-white/[0.16] hover:text-[#f5f5f5]"
        >
          <PanelRightOpen className="h-3 w-3" strokeWidth={1.5} />
        </button>
        <span className="mt-8 [writing-mode:vertical-rl] rotate-180 font-mono text-[10px] tracking-[0.12em] text-[#737373] uppercase">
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
  const hueCurves: HueCurvesParams =
    selectedLayer?.hueCurves ?? createDefaultHueCurves();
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

  const balanceDirty =
    Math.abs(develop.temperature) > 0.1 || Math.abs(develop.tint ?? 0) > 0.1;
  const toneDirty =
    Math.abs(develop.exposure) > 0.001 ||
    Math.abs(develop.contrast) > 0.1 ||
    Math.abs(develop.highlights) > 0.1 ||
    Math.abs(develop.shadows) > 0.1 ||
    Math.abs(develop.whites ?? 0) > 0.1 ||
    Math.abs(develop.blacks ?? 0) > 0.1;
  const presenceDirty =
    Math.abs(detail.structure) > 0.1 ||
    Math.abs(detail.clarity) > 0.1 ||
    Math.abs(develop.vibrance ?? 0) > 0.1 ||
    Math.abs(develop.saturation) > 0.1;

  const developDirty = hasDevelopAdjustments(develop) || hasDetailAdjustments(detail);
  const curvesDirty = hasCurvesAdjustments(curves);
  const colorWheelsDirty = hasColorWheelsAdjustments(colorWheels);
  const hueCurvesDirty = hasHueCurvesAdjustments(hueCurves);
  const colorEditorDirty = hasColorEditorAdjustments(colorEditor);
  const detailDirty = hasDetailAdjustments(detail) || hasEffectsAdjustments(effects);
  const masksDirty = layers.some((l) => hasZoneAdjustments(l.zoneParams));

  const modeDirtyMap: Record<InspectorMode, boolean> = {
    develop: developDirty,
    masks: masksDirty,
    color: colorWheelsDirty || hueCurvesDirty || curvesDirty || colorEditorDirty,
    detail: detailDirty,
  };

  const activeModeLabel =
    MODE_TABS.find((t) => t.id === activeMode)?.label ?? "Revelado";

  return (
    <aside className="flex h-full min-h-0 w-full shrink-0 flex-col overflow-x-hidden border-t border-white/[0.06] bg-[#121212] select-none lg:w-[312px] lg:border-l lg:border-t-0">
      {/* Layer Context Header */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#1a1a1a] px-3">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3 w-3 text-[#fc5f2b]" />
          <h2 className="text-[11.5px] font-medium tracking-[0.01em] text-[#f4f4f5]">
            Inspector
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          {selectedLayer && (
            <span
              className={`rounded-[4px] px-1 py-[1px] font-mono text-[9.5px] uppercase tracking-[-0.006em] ${
                !selectedLayer.visible || selectedLayer.opacity <= 0
                  ? "bg-[#fc5f2b]/18 text-[#fc5f2b]"
                  : selectedLayer.mask.enabled && selectedLayer.mask.dataUrl
                    ? "bg-white/[0.08] text-[#e4e4e7]"
                    : "text-[#52525b]"
              }`}
            >
              {!selectedLayer.visible
                ? "Oculta"
                : selectedLayer.opacity <= 0
                  ? "0%"
                  : selectedLayer.mask.enabled && selectedLayer.mask.dataUrl
                    ? "MSK"
                    : "Global"}
            </span>
          )}
          <span
            title="Capa destino activa"
            className="max-w-[120px] truncate font-mono text-[10.5px] tracking-[-0.006em] text-[#71717a]"
          >
            {selectedLayer ? selectedLayer.name : "Sin capa"}
          </span>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Colapsar inspector"
            title="Colapsar inspector"
            className="hidden h-6 w-6 items-center justify-center rounded-[7.5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5] lg:flex"
          >
            <PanelRightClose className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Lightroom-inspired Mode Icon Bar */}
      <div
        role="tablist"
        aria-label="Modos del inspector"
        className="grid shrink-0 grid-cols-4 border-b border-white/[0.06] bg-[#141414]"
      >
        {MODE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeMode === tab.id;
          const dirty = modeDirtyMap[tab.id];
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`inspector-mode-${tab.id}`}
              aria-selected={active}
              title={tab.title}
              onClick={() => onModeChange(tab.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 transition-colors ${
                active
                  ? "bg-[#1a1a1a]/70 text-[#f4f4f5]"
                  : "text-[#71717a] hover:bg-white/[0.03] hover:text-[#d4d4d8]"
              }`}
            >
              <div className="relative flex items-center justify-center">
                <Icon
                  className={`h-3.5 w-3.5 ${active ? "text-[#fc5f2b]" : ""}`}
                  strokeWidth={1.5}
                />
                {dirty && (
                  <span
                    className={`absolute -right-1.5 -top-0.5 h-1.5 w-1.5 rounded-full ${
                      active ? "bg-[#fc5f2b]" : "bg-[#fc5f2b]/70"
                    }`}
                  />
                )}
              </div>
              <span className="text-[10px] font-medium tracking-[0.01em]">
                {tab.label}
              </span>
              {active && (
                <span className="absolute inset-x-3 bottom-0 h-[1.5px] rounded-full bg-[#fc5f2b]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Active Mode Body */}
      <div className="c1-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {/* =======================================================
            MODE 1: REVELADO (Balance, Tono, Presencia)
            ======================================================= */}
        {activeMode === "develop" && (
          <div>
            <Histogram
              data={histogram}
              vectorscope={vectorscope}
              scopeMode={scopeMode}
              onScopeModeChange={onScopeModeChange}
              showShadowClipping={showShadowClipping}
              showHighlightClipping={showHighlightClipping}
              onToggleShadowClipping={onToggleShadowClipping}
              onToggleHighlightClipping={onToggleHighlightClipping}
            />

            <PresetsPanel
              presets={presets}
              activePresetId={activePresetId}
              onApplyPreset={onApplyPreset}
              onHoverPreset={onHoverPreset}
              onSavePreset={onSavePreset}
              onDeletePreset={onDeletePreset}
            />

            {/* Subgroup 1: Balance (collapsible accordion, closed by default) */}
            <section className="border-b border-white/[0.06]">
              <div className="flex h-8 items-center justify-between px-3 hover:bg-white/[0.02]">
                <button
                  type="button"
                  id="toggle-section-balance"
                  aria-expanded={balanceOpen}
                  onClick={() => setBalanceOpen((o) => !o)}
                  className="flex flex-1 items-center gap-1.5 text-left"
                >
                  <ChevronRight
                    className={`h-3 w-3 text-[#737373] transition-transform duration-200 ${
                      balanceOpen ? "rotate-90" : ""
                    }`}
                    strokeWidth={1.5}
                  />
                  <span className="font-mono text-[10px] font-normal tracking-[0.08em] text-[#a3a3a3] uppercase">
                    Balance
                  </span>
                  {balanceDirty && (
                    <span className="h-1 w-1 rounded-full bg-[#fc5f2b]" />
                  )}
                </button>
                <button
                  type="button"
                  id="btn-wb-neutral"
                  onClick={() => onUpdateDevelop({ temperature: 0, tint: 0 })}
                  title="Equilibrio de blancos neutro (Temperatura y Matiz a 0)"
                  aria-label="Equilibrio de blancos neutro"
                  className={`flex h-5 w-5 items-center justify-center rounded-[5px] border transition-colors ${
                    balanceDirty
                      ? "border-white/[0.1] bg-[#1a1a1a] text-[#e5e5e5] hover:border-white/[0.2]"
                      : "border-transparent text-[#525252] hover:bg-white/[0.05] hover:text-[#a3a3a3]"
                  }`}
                >
                  <Pipette className="h-2.5 w-2.5" strokeWidth={1.5} />
                </button>
              </div>

              <div
                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                  balanceOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <div className="space-y-2 px-3 pb-3 pt-1">
                    <PrecisionSlider
                      id="dev-temperature"
                      label="Temperatura"
                      value={develop.temperature}
                      min={-100}
                      max={100}
                      bipolar
                      signed
                      trackGradient={GRADIENT_TEMP}
                      onChange={(v) => onUpdateDevelop({ temperature: v })}
                    />
                    <PrecisionSlider
                      id="dev-tint"
                      label="Matiz"
                      value={develop.tint ?? 0}
                      min={-100}
                      max={100}
                      bipolar
                      signed
                      trackGradient={GRADIENT_TINT}
                      onChange={(v) => onUpdateDevelop({ tint: v })}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Subgroup 2: Luz / Tono (open by default) */}
            <section className="border-b border-white/[0.06]">
              <div className="flex h-8 items-center justify-between px-3 hover:bg-white/[0.02]">
                <button
                  type="button"
                  id="toggle-section-tone"
                  aria-expanded={toneOpen}
                  onClick={() => setToneOpen((o) => !o)}
                  className="flex flex-1 items-center gap-1.5 text-left"
                >
                  <ChevronRight
                    className={`h-3 w-3 text-[#737373] transition-transform duration-200 ${
                      toneOpen ? "rotate-90" : ""
                    }`}
                    strokeWidth={1.5}
                  />
                  <span className="font-mono text-[10px] font-normal tracking-[0.08em] text-[#e5e5e5] uppercase">
                    Luz · Tono
                  </span>
                  {toneDirty && (
                    <span className="h-1 w-1 rounded-full bg-[#fc5f2b]" />
                  )}
                </button>
                {toneDirty && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDevelop({
                        exposure: 0,
                        contrast: 0,
                        highlights: 0,
                        shadows: 0,
                        whites: 0,
                        blacks: 0,
                      })
                    }
                    title="Restablecer Luz y Tono"
                    className="flex h-5 w-5 items-center justify-center rounded-[5px] text-[#737373] hover:bg-white/[0.05] hover:text-[#f5f5f5]"
                  >
                    <RotateCcw className="h-2.5 w-2.5" strokeWidth={1.5} />
                  </button>
                )}
              </div>

              <div
                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                  toneOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <div className="space-y-2 px-3 pb-3 pt-1">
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
                      id="dev-whites"
                      label="Blancos"
                      value={develop.whites ?? 0}
                      min={-100}
                      max={100}
                      bipolar
                      signed
                      onChange={(v) => onUpdateDevelop({ whites: v })}
                    />
                    <PrecisionSlider
                      id="dev-blacks"
                      label="Negros"
                      value={develop.blacks ?? 0}
                      min={-100}
                      max={100}
                      bipolar
                      signed
                      onChange={(v) => onUpdateDevelop({ blacks: v })}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Subgroup 3: Presencia (collapsible accordion, closed by default) */}
            <section className="border-b border-white/[0.06]">
              <div className="flex h-8 items-center justify-between px-3 hover:bg-white/[0.02]">
                <button
                  type="button"
                  id="toggle-section-presence"
                  aria-expanded={presenceOpen}
                  onClick={() => setPresenceOpen((o) => !o)}
                  className="flex flex-1 items-center gap-1.5 text-left"
                >
                  <ChevronRight
                    className={`h-3 w-3 text-[#737373] transition-transform duration-200 ${
                      presenceOpen ? "rotate-90" : ""
                    }`}
                    strokeWidth={1.5}
                  />
                  <span className="font-mono text-[10px] font-normal tracking-[0.08em] text-[#a3a3a3] uppercase">
                    Presencia
                  </span>
                  {presenceDirty && (
                    <span className="h-1 w-1 rounded-full bg-[#fc5f2b]" />
                  )}
                </button>
                {presenceDirty && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateDetail({ structure: 0, clarity: 0 });
                      onUpdateDevelop({ vibrance: 0, saturation: 0 });
                    }}
                    title="Restablecer Presencia"
                    className="flex h-5 w-5 items-center justify-center rounded-[5px] text-[#737373] hover:bg-white/[0.05] hover:text-[#f5f5f5]"
                  >
                    <RotateCcw className="h-2.5 w-2.5" strokeWidth={1.5} />
                  </button>
                )}
              </div>

              <div
                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                  presenceOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <div className="space-y-2 px-3 pb-3 pt-1">
                    <PrecisionSlider
                      id="dev-texture"
                      label="Textura"
                      value={detail.structure}
                      min={-100}
                      max={100}
                      bipolar
                      signed
                      onChange={(v) => onUpdateDetail({ structure: v })}
                    />
                    <PrecisionSlider
                      id="dev-clarity"
                      label="Claridad"
                      value={detail.clarity}
                      min={-100}
                      max={100}
                      bipolar
                      signed
                      onChange={(v) => onUpdateDetail({ clarity: v })}
                    />
                    <PrecisionSlider
                      id="dev-vibrance"
                      label="Intensidad"
                      value={develop.vibrance ?? 0}
                      min={-100}
                      max={100}
                      bipolar
                      signed
                      onChange={(v) => onUpdateDevelop({ vibrance: v })}
                    />
                    <PrecisionSlider
                      id="dev-saturation"
                      label="Saturación"
                      value={develop.saturation}
                      min={-100}
                  max={100}
                  bipolar
                  signed
                  trackGradient={GRADIENT_SAT}
                  onChange={(v) => onUpdateDevelop({ saturation: v })}
                />
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* =======================================================
            MODE 2: MÁSCARAS / PIEL (IA por Zonas)
            ======================================================= */}
        {activeMode === "masks" && (
          <div>
            {/* Compact AI segmentation provider switcher */}
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-[#141414] px-3 py-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#e4e4e7]">Motor de máscaras</p>
                <p className="truncate font-mono text-[10px] tracking-[-0.006em] text-[#71717a]">
                  {providerId}
                </p>
              </div>
              <button
                type="button"
                id="btn-toggle-ai-provider"
                onClick={onToggleAiMode}
                title="Alternar entre segmentación real MediaPipe Tasks Vision y modo offline local"
                className={`shrink-0 rounded-[7.5px] border px-2 py-0.5 font-mono text-[10px] uppercase transition-colors ${
                  aiMode === "mediapipe"
                    ? "border-[#fc5f2b]/55 bg-[#fc5f2b]/14 text-[#fc5f2b]"
                    : "border-white/[0.06] bg-[#121212] text-[#a1a1aa] hover:text-[#f4f4f5]"
                }`}
              >
                {aiMode === "mediapipe" ? "MediaPipe" : "Local"}
              </button>
            </div>

            <div className="divide-y divide-white/[0.06]">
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
                  <div key={zone} className="bg-[#121212]">
                    <div className="flex h-9 items-center gap-1.5 px-3 hover:bg-[#1a1a1a]/70">
                      <button
                        type="button"
                        onClick={() => setExpandedZone(isExpanded ? null : zone)}
                        className="flex flex-1 items-center gap-2 text-left"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3 w-3 text-[#71717a]" />
                        ) : (
                          <ChevronRight className="h-3 w-3 text-[#71717a]" />
                        )}
                        <Icon className="h-3 w-3 text-[#a1a1aa]" />
                        <span className="text-[11.5px] font-normal tracking-[-0.005em] text-[#e4e4e7]">
                          {meta.label}
                        </span>
                        {hasActiveValues && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#fc5f2b]" />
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
                        className={`flex h-5 items-center gap-1 rounded-[7.5px] border px-1.5 text-[10px] font-normal transition-colors ${
                          maskShown
                            ? "border-[#fc5f2b]/60 bg-[#fc5f2b]/14 text-[#fc5f2b]"
                            : "border-transparent bg-transparent text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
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
                      <div className="space-y-2.5 border-t border-white/[0.06] bg-[#121212] px-3 py-2.5">
                        {zone === "skin" && (
                          <>
                            <div className="space-y-1.5">
                              <p className="font-mono text-[10px] tracking-[0.06em] text-[#71717a] uppercase">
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

                            <div className="space-y-1.5 border-t border-white/[0.06] pt-2">
                              <p className="font-mono text-[10px] tracking-[0.06em] text-[#71717a] uppercase">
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

                            <div className="space-y-1.5 border-t border-white/[0.06] pt-2">
                              <p className="font-mono text-[10px] tracking-[0.06em] text-[#71717a] uppercase">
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
                                trackGradient={GRADIENT_TEMP}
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

                            <div className="flex flex-col gap-1.5">
                              {onRunAiSkinRetouch && (
                                <button
                                  type="button"
                                  id="btn-ai-skin-retouch"
                                  disabled={
                                    skinRetouchStage === "analyzing" ||
                                    skinRetouchStage === "retouching"
                                  }
                                  onClick={onRunAiSkinRetouch}
                                  title="Diagnóstico facial local (protege ojos, cejas y labios) + retoque bajo demanda con fal.ai en capa 'Piel — IA' sobre Revelado Base"
                                  className={`studio-press flex w-full items-center justify-center gap-1.5 rounded-[7.5px] border py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed ${
                                    skinRetouchStage === "done"
                                      ? "border-emerald-500/45 bg-emerald-500/12 text-emerald-300"
                                      : "border-[#fc5f2b]/50 bg-[#fc5f2b]/14 text-[#fc5f2b] hover:bg-[#fc5f2b]/22 disabled:opacity-65"
                                  }`}
                                >
                                  {skinRetouchStage === "analyzing" ? (
                                    <>
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                      <span>Analizando rostro...</span>
                                    </>
                                  ) : skinRetouchStage === "retouching" ? (
                                    <>
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                      <span>Retocando piel...</span>
                                    </>
                                  ) : skinRetouchStage === "done" ? (
                                    <>
                                      <Check className="h-3 w-3" />
                                      <span>Listo</span>
                                    </>
                                  ) : (
                                    <>
                                      <Sparkles className="h-3 w-3" />
                                      <span>Retocar piel (IA)</span>
                                    </>
                                  )}
                                </button>
                              )}

                              <button
                                type="button"
                                id="btn-split-skin-layers"
                                onClick={onSplitSkinLayers}
                                title="Crea 3 capas separadas en el stack: Limpieza, Suavidad (HF/LF) y Matizador"
                                className="flex w-full items-center justify-center gap-1.5 rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] py-1.5 text-[11px] font-normal text-[#e4e4e7] transition-colors hover:border-[#fc5f2b]/55 hover:text-[#fc5f2b]"
                              >
                                <Layers className="h-3 w-3 text-[#fc5f2b]" />
                                <span>Separar en 3 capas</span>
                              </button>
                            </div>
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

                            {onCleanBackgroundWithGemini && (
                              <button
                                type="button"
                                id="btn-bg-clean-gemini"
                                disabled={bgCleanLoading || isBusy}
                                onClick={onCleanBackgroundWithGemini}
                                title="Segmenta el fondo (reutilizando la capa existente) y lo limpia bajo demanda con Gemini"
                                className="studio-press mt-1 flex w-full items-center justify-center gap-1.5 rounded-[7.5px] border border-[#fc5f2b]/50 bg-[#fc5f2b]/14 py-1.5 text-[11px] font-medium text-[#fc5f2b] transition-colors hover:bg-[#fc5f2b]/22 disabled:cursor-not-allowed disabled:opacity-55"
                              >
                                {bgCleanLoading ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.5} />
                                    <span>Limpiando fondo…</span>
                                  </>
                                ) : (
                                  <>
                                    <Sparkles className="h-3 w-3" strokeWidth={1.5} />
                                    <span>Limpiar con Gemini</span>
                                  </>
                                )}
                              </button>
                            )}
                          </>
                        )}

                        <div className="flex items-center gap-1 pt-0.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onRunAutoSegment(zone)}
                            className="flex flex-1 items-center justify-center gap-1 rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] px-2 py-1 text-[11px] font-normal text-[#e4e4e7] transition-colors hover:border-[#fc5f2b]/55 hover:text-[#fc5f2b] disabled:opacity-45"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin text-[#fc5f2b]" />
                            ) : (
                              <Sparkles className="h-3 w-3 text-[#fc5f2b]" />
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
                            className="flex items-center justify-center gap-1 rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] px-2.5 py-1 text-[11px] font-normal text-[#a1a1aa] transition-colors hover:border-white/[0.2] hover:text-[#f4f4f5]"
                          >
                            <Link2 className="h-2.5 w-2.5" />
                            <span>{zoneLayer ? "Capa" : "Crear"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onResetZone(zone)}
                            title={`Restablecer ${meta.label}`}
                            aria-label={`Restablecer ${meta.label}`}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] text-[#71717a] hover:border-white/[0.2] hover:text-[#f4f4f5]"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between font-mono text-[10px] tracking-[-0.006em] text-[#52525b]">
                          <span className="truncate">
                            {zoneLayer ? zoneLayer.name : "Sin máscara"}
                          </span>
                          <span className="uppercase">
                            {zoneLayer?.mask.source ?? "—"}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* =======================================================
            MODE 3: COLOR (Scope, Lift/Gamma/Gain/Offset, Hue Curves, Curvas, HSL)
            ======================================================= */}
        {activeMode === "color" && (
          <div>
            <Histogram
              data={histogram}
              vectorscope={vectorscope}
              scopeMode={scopeMode}
              onScopeModeChange={onScopeModeChange}
              showShadowClipping={showShadowClipping}
              showHighlightClipping={showHighlightClipping}
              onToggleShadowClipping={onToggleShadowClipping}
              onToggleHighlightClipping={onToggleHighlightClipping}
            />

            {/* Ruedas Primarias (Lift, Gamma, Gain, Offset) */}
            <section className="border-b border-white/[0.06]">
              <div className="flex h-8 items-center justify-between bg-[#1a1a1a] px-3">
                <button
                  type="button"
                  id="toggle-section-color-wheels"
                  aria-expanded={colorWheelsOpen}
                  onClick={() => setColorWheelsOpen((o) => !o)}
                  className="flex flex-1 items-center gap-1.5 text-left"
                >
                  {colorWheelsOpen ? (
                    <ChevronDown className="h-3 w-3 text-[#71717a]" />
                  ) : (
                    <ChevronRight className="h-3 w-3 text-[#71717a]" />
                  )}
                  <Disc className="h-3 w-3 text-[#71717a]" />
                  <span className="text-[11px] font-medium tracking-[0.02em] text-[#e4e4e7]">
                    Ruedas Primarias
                  </span>
                  {colorWheelsDirty && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#fc5f2b]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onResetColorWheels}
                  title="Restablecer Lift, Gamma, Gain y Offset"
                  className="flex h-5 w-5 items-center justify-center rounded-[7.5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              </div>

              {colorWheelsOpen && (
                <div className="border-t border-white/[0.06] bg-[#121212] px-3 py-2.5">
                  <ColorWheels
                    wheels={colorWheels}
                    onChangeWheel={onUpdateColorWheel}
                    onResetAll={onResetColorWheels}
                    onDragStateChange={notifyDrag ?? undefined}
                  />
                </div>
              )}
            </section>

            {/* Curvas Vectoriales (Hue vs Hue / Hue vs Sat / Hue vs Lum) */}
            {onUpdateHueCurve &&
              onResetHueCurveChannel &&
              onResetAllHueCurves &&
              onHueCurveChannelChange &&
              onToggleHuePicker && (
                <section className="border-b border-white/[0.06]">
                  <div className="flex h-8 items-center justify-between bg-[#1a1a1a] px-3">
                    <button
                      type="button"
                      id="toggle-section-hue-curves"
                      aria-expanded={hueCurvesOpen}
                      onClick={() => setHueCurvesOpen((o) => !o)}
                      className="flex flex-1 items-center gap-1.5 text-left"
                    >
                      {hueCurvesOpen ? (
                        <ChevronDown className="h-3 w-3 text-[#71717a]" />
                      ) : (
                        <ChevronRight className="h-3 w-3 text-[#71717a]" />
                      )}
                      <Activity className="h-3 w-3 text-[#71717a]" />
                      <span className="text-[11px] font-medium tracking-[0.02em] text-[#e4e4e7]">
                        Curvas Vectoriales
                      </span>
                      {hueCurvesDirty && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#fc5f2b]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onResetAllHueCurves}
                      title="Restablecer todas las curvas Hue"
                      className="flex h-5 w-5 items-center justify-center rounded-[7.5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                    </button>
                  </div>

                  {hueCurvesOpen && (
                    <div className="border-t border-white/[0.06] bg-[#121212] px-3 py-2.5">
                      <HueCurvesEditor
                        hueCurves={hueCurves}
                        activeChannel={hueCurveChannel}
                        onActiveChannelChange={onHueCurveChannelChange}
                        pickerActive={huePickerActive}
                        onTogglePicker={onToggleHuePicker}
                        onChangeChannel={onUpdateHueCurve}
                        onResetChannel={onResetHueCurveChannel}
                        onResetAll={onResetAllHueCurves}
                        onDragStateChange={notifyDrag ?? undefined}
                      />
                    </div>
                  )}
                </section>
              )}

            {/* Curvas Tonales */}
            <section className="border-b border-white/[0.06]">
              <div className="flex h-8 items-center justify-between bg-[#1a1a1a] px-3">
                <button
                  type="button"
                  id="toggle-section-curves"
                  aria-expanded={curvesOpen}
                  onClick={() => setCurvesOpen((o) => !o)}
                  className="flex flex-1 items-center gap-1.5 text-left"
                >
                  {curvesOpen ? (
                    <ChevronDown className="h-3 w-3 text-[#71717a]" />
                  ) : (
                    <ChevronRight className="h-3 w-3 text-[#71717a]" />
                  )}
                  <Activity className="h-3 w-3 text-[#71717a]" />
                  <span className="text-[11px] font-medium tracking-[0.02em] text-[#e4e4e7]">
                    Curvas Tonales
                  </span>
                  {curvesDirty && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#fc5f2b]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onResetAllCurves}
                  title="Restablecer todas las curvas"
                  className="flex h-5 w-5 items-center justify-center rounded-[7.5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              </div>

              {curvesOpen && (
                <div className="border-t border-white/[0.06] bg-[#121212] px-3 py-2.5">
                  <CurveEditor
                    curves={curves}
                    histogram={histogram}
                    onChangeChannel={onUpdateCurveChannel}
                    onResetAll={onResetAllCurves}
                  />
                </div>
              )}
            </section>

            {/* Color Editor (HSL) */}
            <section className="border-b border-white/[0.06]">
              <div className="flex h-8 items-center justify-between bg-[#1a1a1a] px-3">
                <button
                  type="button"
                  id="toggle-section-color-editor"
                  onClick={() => setColorEditorOpen((o) => !o)}
                  className="flex flex-1 items-center gap-1.5 text-left"
                >
                  {colorEditorOpen ? (
                    <ChevronDown className="h-3 w-3 text-[#71717a]" />
                  ) : (
                    <ChevronRight className="h-3 w-3 text-[#71717a]" />
                  )}
                  <Palette className="h-3 w-3 text-[#71717a]" />
                  <span className="text-[11px] font-medium tracking-[0.02em] text-[#e4e4e7]">
                    Color Editor (HSL)
                  </span>
                  {colorEditorDirty && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#fc5f2b]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onResetColorEditor}
                  title="Restablecer Color Editor"
                  className="flex h-5 w-5 items-center justify-center rounded-[7.5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              </div>

              {colorEditorOpen && (
                <div className="space-y-2 border-t border-white/[0.06] bg-[#121212] px-3 py-2.5">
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
                    className={`flex w-full items-center justify-between rounded-[7.5px] border px-2.5 py-1.5 text-[11px] font-normal transition-colors ${
                      colorEditor.skinToneMode
                        ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/14 text-[#f4f4f5]"
                        : "border-white/[0.06] bg-[#1a1a1a] text-[#a1a1aa] hover:border-white/[0.2] hover:text-[#f4f4f5]"
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <UserRound className="h-3 w-3 text-[#d2844c]" />
                      <span>Tono de piel</span>
                    </span>
                    <span className="font-mono text-[10.5px] uppercase text-[#fc5f2b]">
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
                          className={`relative flex h-6 items-center justify-center rounded-[7.5px] border transition-colors ${
                            isSelected
                              ? "border-white/[0.65] bg-[#1a1a1a]"
                              : "border-white/[0.06] bg-[#1a1a1a]/60 hover:border-white/[0.2]"
                          } ${mutedInSkin ? "opacity-30" : ""}`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: range.swatch }}
                          />
                          {modified && (
                            <span className="absolute right-0.5 top-0.5 h-1 w-1 rounded-full bg-[#fc5f2b]" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5 text-[#e4e4e7]">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: activeRangeMeta.swatch }}
                      />
                      {activeRangeMeta.label}
                    </span>
                    <button
                      type="button"
                      onClick={resetActiveRange}
                      className="text-[10.5px] text-[#71717a] hover:text-[#fc5f2b]"
                    >
                      Reset
                    </button>
                  </div>

                  <div className="space-y-1.5 border-t border-white/[0.06] pt-2">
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
          </div>
        )}

        {/* =======================================================
            MODE 4: DETALLE / FÍLMICO (Micro-contraste, Viñeta, Grano)
            ======================================================= */}
        {activeMode === "detail" && (
          <div>
            <section className="border-b border-white/[0.06] px-3 py-2.5">
              <div className="mb-2 flex items-center justify-between">
                <p className="font-mono text-[10px] tracking-[0.08em] text-[#a1a1aa] uppercase">
                  Micro-contraste
                </p>
                {hasDetailAdjustments(detail) && (
                  <button
                    type="button"
                    onClick={onResetDetail}
                    title="Restablecer Micro-contraste"
                    className="flex h-5 w-5 items-center justify-center rounded-[5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
              <div className="space-y-2">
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
            </section>

            <section className="border-b border-white/[0.06] px-3 py-2.5">
              <div className="mb-2 flex items-center justify-between">
                <p className="font-mono text-[10px] tracking-[0.08em] text-[#a1a1aa] uppercase">
                  Viñeta
                </p>
                {Math.abs(effects.vignetteAmount) > 0.1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEffects({
                        vignetteAmount: DEFAULT_EFFECTS.vignetteAmount,
                        vignetteFeather: DEFAULT_EFFECTS.vignetteFeather,
                        vignetteMidpoint: DEFAULT_EFFECTS.vignetteMidpoint,
                      })
                    }
                    title="Restablecer Viñeta"
                    className="flex h-5 w-5 items-center justify-center rounded-[5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
              <div className="space-y-2">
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
            </section>

            <section className="px-3 py-2.5">
              <div className="mb-2 flex items-center justify-between">
                <p className="font-mono text-[10px] tracking-[0.08em] text-[#a1a1aa] uppercase">
                  Grano fílmico
                </p>
                {effects.grainAmount > 0.1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEffects({
                        grainAmount: DEFAULT_EFFECTS.grainAmount,
                        grainSize: DEFAULT_EFFECTS.grainSize,
                      })
                    }
                    title="Restablecer Grano fílmico"
                    className="flex h-5 w-5 items-center justify-center rounded-[5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
              <div className="space-y-2">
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
            </section>
          </div>
        )}
      </div>

      {/* Fixed Bottom Footer: Anterior / Restaurar (synced with history & JSON sidecar) */}
      <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-white/[0.06] bg-[#1a1a1a] px-3 py-2">
        <button
          type="button"
          id="btn-inspector-previous"
          disabled={!selectedLayer || !canRevertMode}
          onClick={() => onRevertMode(activeMode)}
          title={`Volver al estado previo en ${activeModeLabel}`}
          className="studio-press flex h-7 items-center justify-center gap-1.5 rounded-[7.5px] border border-white/[0.06] bg-[#121212] text-[11.5px] font-normal tracking-[-0.005em] text-[#e4e4e7] transition-colors hover:border-white/[0.2] hover:text-white disabled:opacity-35"
        >
          <Undo2 className="h-3 w-3 text-[#a1a1aa]" />
          <span>Anterior</span>
        </button>
        <button
          type="button"
          id="btn-inspector-reset-mode"
          disabled={!selectedLayer || !modeDirtyMap[activeMode]}
          onClick={() => onResetMode(activeMode)}
          title={`Restaurar todos los ajustes de ${activeModeLabel}`}
          className="studio-press flex h-7 items-center justify-center gap-1.5 rounded-[7.5px] border border-white/[0.06] bg-[#121212] text-[11.5px] font-normal tracking-[-0.005em] text-[#e4e4e7] transition-colors hover:border-[#fc5f2b]/55 hover:text-[#fc5f2b] disabled:opacity-35"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Restaurar</span>
        </button>
      </div>
    </aside>
  );
});
