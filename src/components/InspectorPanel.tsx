"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Link2,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  DevelopParams,
  EditorLayer,
  HistogramData,
  ZoneId,
  ZoneParamsMap,
} from "@/types/editor";
import { DEFAULT_DEVELOP, DEFAULT_ZONE_PARAMS, LAYER_TYPE_META } from "@/engine/defaults";
import { Histogram } from "./Histogram";
import { PrecisionSlider } from "./PrecisionSlider";

interface InspectorPanelProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  histogram: HistogramData | null;
  layers: EditorLayer[];
  selectedLayer: EditorLayer | null;
  segmentingZone: ZoneId | null;
  providerId: string;
  onUpdateDevelop: (patch: Partial<DevelopParams>) => void;
  onResetDevelop: () => void;
  onUpdateZoneParams: <Z extends ZoneId>(
    zone: Z,
    patch: Partial<ZoneParamsMap[Z]>
  ) => void;
  onResetZone: (zone: ZoneId) => void;
  onToggleZoneMaskOverlay: (zone: ZoneId) => void;
  onRunAutoSegment: (zone: ZoneId) => void;
  onLinkOrCreateZoneLayer: (zone: ZoneId) => void;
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
  onUpdateDevelop,
  onResetDevelop,
  onUpdateZoneParams,
  onResetZone,
  onToggleZoneMaskOverlay,
  onRunAutoSegment,
  onLinkOrCreateZoneLayer,
}: InspectorPanelProps) {
  const [developOpen, setDevelopOpen] = useState(true);
  const [aiOpen, setAiOpen] = useState(true);
  const [expandedZone, setExpandedZone] = useState<ZoneId | null>("skin");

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

  // Helper to locate a layer mapped to a zone (either selected layer if matching, or most recent matching layer)
  const findZoneLayer = (zone: ZoneId): EditorLayer | null => {
    if (selectedLayer && (selectedLayer.type === zone || selectedLayer.mask.zone === zone)) {
      return selectedLayer;
    }
    const reversed = [...layers].reverse();
    return reversed.find((l) => l.type === zone || l.mask.zone === zone) ?? null;
  };

  const develop = selectedLayer?.develop ?? DEFAULT_DEVELOP;

  return (
    <aside className="flex h-full w-[296px] shrink-0 flex-col border-l border-[#272521] bg-[#141416] select-none lg:w-[308px]">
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
      <div className="c1-scroll flex-1 space-y-3 overflow-y-auto p-3">
        {/* Live Histogram */}
        <Histogram data={histogram} />

        {/* Active Layer Target Pill */}
        <div className="flex items-center justify-between rounded border border-[#272521] bg-[#1b1b1f] px-2.5 py-1.5 text-[11px]">
          <span className="text-[#7c7c88]">Editando capa</span>
          <span className="truncate max-w-[160px] font-medium text-[#efece6]">
            {selectedLayer ? selectedLayer.name : "Auto-crear al ajustar"}
          </span>
        </div>

        {/* BLOCK 1: Revelado y Color */}
        <section className="overflow-hidden rounded border border-[#272521] bg-[#17171b]">
          <div className="flex items-center justify-between border-b border-[#272521] bg-[#1b1b1f] px-2.5 py-2">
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
            <div className="space-y-3 p-3">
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

        {/* BLOCK 2: IA por Zonas (tipo Evoto) */}
        <section className="overflow-hidden rounded border border-[#272521] bg-[#17171b]">
          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            className="flex w-full items-center justify-between border-b border-[#272521] bg-[#1b1b1f] px-2.5 py-2 text-left"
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
                    return p.smoothing > 0 || p.evenTone > 0 || p.shineControl > 0;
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
                    {/* Zone accordion row */}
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

                      {/* Quick Ver máscara toggle */}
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
                      <div className="space-y-2 border-t border-[#222228] bg-[#131317] px-2.5 py-2">
                        {/* Zone sliders */}
                        {zone === "skin" && (
                          <>
                            <PrecisionSlider
                              id="zone-skin-smooth"
                              label="Suavizado"
                              value={(params as ZoneParamsMap["skin"]).smoothing}
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) => onUpdateZoneParams("skin", { smoothing: v })}
                            />
                            <PrecisionSlider
                              id="zone-skin-even"
                              label="Unificar tono"
                              value={(params as ZoneParamsMap["skin"]).evenTone}
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) => onUpdateZoneParams("skin", { evenTone: v })}
                            />
                            <PrecisionSlider
                              id="zone-skin-shine"
                              label="Control de brillos"
                              value={(params as ZoneParamsMap["skin"]).shineControl}
                              min={0}
                              max={100}
                              suffix="%"
                              onChange={(v) =>
                                onUpdateZoneParams("skin", { shineControl: v })
                              }
                            />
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

                        {/* Zone actions bar */}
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

      {/* Footer status: Ready for local AI backends */}
      <div className="flex items-center justify-between border-t border-[#272521] bg-[#111114] px-3 py-2 text-[10px] text-[#6f6f7a]">
        <span className="truncate font-mono">{providerId}</span>
        <span className="shrink-0 text-[#8e8b84]">ONNX / MediaPipe ready</span>
      </div>
    </aside>
  );
}
