"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Brush,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Lock,
  Redo2,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
} from "lucide-react";
import {
  BlendMode,
  BrushToolState,
  EditorLayer,
  LayerType,
} from "@/types/editor";
import { BLEND_MODES, LAYER_TYPE_META } from "@/engine/defaults";
import { PrecisionSlider } from "./PrecisionSlider";

interface LayerStackPanelProps {
  layers: EditorLayer[]; // bottom-to-top internally
  selectedLayerId: string | null;
  brush: BrushToolState;
  hasActivePhoto: boolean;
  canUndoMask: boolean;
  canRedoMask: boolean;
  onSelectLayer: (layerId: string) => void;
  onAddLayer: (type: LayerType) => void;
  onUpdateLayer: (layerId: string, updater: (layer: EditorLayer) => EditorLayer) => void;
  onMoveLayer: (layerId: string, direction: "up" | "down") => void;
  onReorderLayers: (draggedId: string, targetId: string) => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onToggleMaskOverlay: (layerId: string) => void;
  onBrushChange: (updater: (b: BrushToolState) => BrushToolState) => void;
  onMaskAction: (layerId: string, action: "invert" | "fill-white" | "fill-black") => void;
  onUndoMask: () => void;
  onRedoMask: () => void;
}

const LAYER_ICONS: Record<LayerType, React.ComponentType<{ className?: string }>> = {
  color: SlidersHorizontal,
  "ai-fill": Wand2,
  skin: Sparkles,
  eyes: Eye,
  clothing: Shirt,
  background: ImageIcon,
};

const CREATE_BUTTONS: LayerType[] = ["color", "skin", "eyes", "clothing", "background"];

function LayerStackPanelInner({
  layers,
  selectedLayerId,
  brush,
  hasActivePhoto,
  canUndoMask,
  canRedoMask,
  onSelectLayer,
  onAddLayer,
  onUpdateLayer,
  onMoveLayer,
  onReorderLayers,
  onDuplicateLayer,
  onDeleteLayer,
  onToggleMaskOverlay,
  onBrushChange,
  onMaskAction,
  onUndoMask,
  onRedoMask,
}: LayerStackPanelProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  // Display Photoshop-style: top of stack (rendered last) at the top of the UI list
  const displayLayers = [...layers].reverse();
  const selectedLayer = layers.find((l) => l.id === selectedLayerId) ?? null;

  return (
    <aside className="c1-scroll flex h-full min-h-0 w-full shrink-0 flex-col overflow-y-auto overflow-x-hidden border-t border-white/[0.06] bg-[#121212] select-none lg:w-[270px] lg:overflow-hidden lg:border-r lg:border-t-0">
      {/* Header */}
      <div className="flex h-9 items-center justify-between border-b border-white/[0.06] bg-[#1a1a1a] px-3">
        <div className="flex items-center gap-1.5">
          <Layers className="h-3 w-3 text-[#fc5f2b]" />
          <h2 className="text-[11.5px] font-medium tracking-[0.01em] text-[#f4f4f5]">
            Capas
          </h2>
        </div>
        <span className="font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums text-[#71717a]">
          {layers.length}
        </span>
      </div>

      {/* Add layer bar */}
      <div className="border-b border-white/[0.06] px-2.5 py-2">
        <div className="grid grid-cols-5 gap-1">
          {CREATE_BUTTONS.map((type) => {
            const Icon = LAYER_ICONS[type];
            const meta = LAYER_TYPE_META[type];
            return (
              <button
                key={type}
                type="button"
                id={`btn-add-layer-${type}`}
                disabled={!hasActivePhoto}
                onClick={() => onAddLayer(type)}
                title={`Nueva capa de ${meta.label}`}
                className="flex flex-col items-center gap-0.5 rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] px-1 py-1.5 text-[9.5px] font-normal tracking-[-0.005em] text-[#a1a1aa] transition-colors hover:border-white/[0.2] hover:text-[#f4f4f5] disabled:opacity-35"
              >
                <Icon className="h-3 w-3" />
                <span className="truncate">{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active layer Blend & Opacity bar */}
      <div className="space-y-2 border-b border-white/[0.06] bg-[#121212] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="layer-blend-select"
            className="text-[11px] font-normal tracking-[-0.005em] text-[#71717a]"
          >
            Fusión
          </label>
          <select
            id="layer-blend-select"
            disabled={!selectedLayer}
            value={selectedLayer?.blendMode ?? "normal"}
            onChange={(e) => {
              if (!selectedLayer) return;
              const nextMode = e.target.value as BlendMode;
              onUpdateLayer(selectedLayer.id, (l) => ({ ...l, blendMode: nextMode }));
            }}
            className="h-6 w-32 rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] px-2 text-[11px] font-normal text-[#f4f4f5] outline-none transition-colors hover:border-white/[0.2] focus:border-[#fc5f2b] disabled:opacity-35"
          >
            {BLEND_MODES.map((m) => (
              <option key={m.value} value={m.value} className="bg-[#1a1a1a] text-[#f4f4f5]">
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <PrecisionSlider
          id="layer-opacity-slider"
          label="Opacidad"
          value={selectedLayer?.opacity ?? 100}
          min={0}
          max={100}
          defaultValue={100}
          suffix="%"
          disabled={!selectedLayer}
          onChange={(val) => {
            if (!selectedLayer) return;
            onUpdateLayer(selectedLayer.id, (l) => ({ ...l, opacity: Math.round(val) }));
          }}
        />
      </div>

      {/* Reorderable hairline layer rows */}
      <div className="c1-scroll lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {!hasActivePhoto ? (
          <div className="px-3 py-8 text-center text-[12px] text-[#71717a]">
            Sin fotografía activa.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {displayLayers.map((layer, displayIdx) => {
              const Icon = LAYER_ICONS[layer.type];
              const meta = LAYER_TYPE_META[layer.type];
              const isSelected = layer.id === selectedLayerId;
              const isTop = displayIdx === 0;
              const isBottom = displayIdx === displayLayers.length - 1;
              const hasMaskData = Boolean(layer.mask.dataUrl);
              const isDragTarget = dragOverId === layer.id && draggedId !== layer.id;

              return (
                <div
                  key={layer.id}
                  draggable={renamingId !== layer.id}
                  onDragStart={(e) => {
                    setDraggedId(layer.id);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", layer.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (draggedId && draggedId !== layer.id) {
                      setDragOverId(layer.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverId === layer.id) setDragOverId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const sourceId = draggedId || e.dataTransfer.getData("text/plain");
                    setDraggedId(null);
                    setDragOverId(null);
                    if (sourceId && sourceId !== layer.id) {
                      onReorderLayers(sourceId, layer.id);
                    }
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  onClick={() => onSelectLayer(layer.id)}
                  className={`group relative border-l-2 px-2.5 py-2 transition-colors ${
                    isSelected
                      ? "border-l-[#fc5f2b] bg-[#1a1a1a]"
                      : "border-l-transparent bg-transparent hover:bg-[#1a1a1a]/55"
                  } ${!layer.visible ? "opacity-50" : ""} ${
                    isDragTarget ? "ring-1 ring-inset ring-[#fc5f2b]" : ""
                  }`}
                >
                  {isDragTarget && (
                    <div className="pointer-events-none absolute -top-[1px] left-0 right-0 h-[2px] bg-[#fc5f2b]" />
                  )}

                  <div className="flex items-center gap-1.5">
                    <GripVertical className="h-3 w-3 shrink-0 cursor-grab text-[#3f3f46] active:cursor-grabbing" />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateLayer(layer.id, (l) => ({ ...l, visible: !l.visible }));
                      }}
                      aria-label={layer.visible ? "Ocultar capa" : "Mostrar capa"}
                      title={layer.visible ? "Ocultar capa" : "Mostrar capa"}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-[#a1a1aa] hover:bg-white/[0.08] hover:text-[#f4f4f5]"
                    >
                      {layer.visible ? (
                        <Eye className="h-3 w-3" />
                      ) : (
                        <EyeOff className="h-3 w-3 text-[#52525b]" />
                      )}
                    </button>

                    <div
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7.5px] border border-white/[0.06] bg-[#121212]"
                      title={meta.description}
                    >
                      <Icon className="h-3 w-3 text-[#d4d4d8]" />
                    </div>

                    <div className="min-w-0 flex-1">
                      {renamingId === layer.id ? (
                        <input
                          autoFocus
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => {
                            const nextName = renameDraft.trim() || layer.name;
                            onUpdateLayer(layer.id, (l) => ({ ...l, name: nextName }));
                            setRenamingId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              const nextName = renameDraft.trim() || layer.name;
                              onUpdateLayer(layer.id, (l) => ({ ...l, name: nextName }));
                              setRenamingId(null);
                            }
                            if (e.key === "Escape") {
                              setRenamingId(null);
                            }
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="h-5 w-full rounded-[5px] bg-[#121212] px-1.5 text-[11.5px] font-medium text-[#f4f4f5] outline-none ring-1 ring-[#fc5f2b]"
                        />
                      ) : (
                        <p
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setRenameDraft(layer.name);
                            setRenamingId(layer.id);
                          }}
                          title="Doble clic para renombrar"
                          className={`truncate text-[11.5px] tracking-[-0.005em] ${
                            isSelected ? "font-medium text-[#f4f4f5]" : "text-[#d4d4d8]"
                          }`}
                        >
                          {layer.name}
                        </p>
                      )}
                      <div className="flex items-center gap-1 font-mono text-[10.5px] font-normal tracking-[-0.006em] text-[#71717a]">
                        <span className="capitalize">{layer.blendMode}</span>
                        <span>·</span>
                        <span className="tabular-nums">{layer.opacity}%</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleMaskOverlay(layer.id);
                      }}
                      title={
                        layer.mask.overlayVisible
                          ? "Ocultar superposición de máscara"
                          : hasMaskData
                            ? "Mostrar máscara en el lienzo"
                            : "Capa sin máscara recortada"
                      }
                      className={`relative h-5 w-4 shrink-0 overflow-hidden rounded-[4px] border transition-colors ${
                        layer.mask.overlayVisible
                          ? "border-[#fc5f2b]"
                          : layer.mask.enabled && hasMaskData
                            ? "border-white/[0.25]"
                            : "border-white/[0.06] opacity-35"
                      }`}
                    >
                      {hasMaskData ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={layer.mask.dataUrl}
                          alt={`Máscara de ${layer.name}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="block h-full w-full bg-[#27272a]" />
                      )}
                      {layer.mask.overlayVisible && (
                        <span className="absolute inset-0 bg-[#fc5f2b]/45" />
                      )}
                    </button>
                  </div>

                  {/* Quick action row */}
                  <div
                    className={`mt-1.5 items-center justify-between border-t border-white/[0.06] pt-1 ${
                      isSelected ? "flex" : "hidden group-hover:flex"
                    }`}
                  >
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={isTop}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveLayer(layer.id, "up");
                        }}
                        aria-label="Subir capa"
                        title="Subir capa"
                        className="flex h-5 w-5 items-center justify-center rounded-[5px] text-[#71717a] hover:bg-white/[0.08] hover:text-[#f4f4f5] disabled:opacity-25"
                      >
                        <ArrowUp className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBottom}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveLayer(layer.id, "down");
                        }}
                        aria-label="Bajar capa"
                        title="Bajar capa"
                        className="flex h-5 w-5 items-center justify-center rounded-[5px] text-[#71717a] hover:bg-white/[0.08] hover:text-[#f4f4f5] disabled:opacity-25"
                      >
                        <ArrowDown className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateLayer(layer.id, (l) => ({
                            ...l,
                            mask: { ...l.mask, enabled: !l.mask.enabled },
                          }));
                        }}
                        title={
                          layer.mask.enabled
                            ? "Desactivar recorte de máscara"
                            : "Activar recorte de máscara"
                        }
                        className={`ml-1 rounded-[5px] px-1.5 py-[1px] font-mono text-[10px] tracking-[-0.006em] uppercase transition-colors ${
                          layer.mask.enabled && hasMaskData
                            ? "bg-white/[0.08] text-[#e4e4e7]"
                            : "text-[#52525b] hover:bg-white/[0.06]"
                        }`}
                      >
                        {layer.mask.enabled && hasMaskData ? "Msk ON" : "Msk OFF"}
                      </button>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateLayer(layer.id);
                        }}
                        aria-label="Duplicar capa"
                        title="Duplicar capa"
                        className="flex h-5 w-5 items-center justify-center rounded-[5px] text-[#71717a] hover:bg-white/[0.08] hover:text-[#f4f4f5]"
                      >
                        <Copy className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteLayer(layer.id);
                        }}
                        aria-label="Eliminar capa"
                        title="Eliminar capa"
                        className="flex h-5 w-5 items-center justify-center rounded-[5px] text-[#71717a] hover:bg-[#fc5f2b]/15 hover:text-[#fc5f2b]"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Locked Base Image Row */}
            <div className="flex items-center gap-2 border-l-2 border-l-transparent bg-[#0e0e10] px-3 py-2 text-[#52525b]">
              <Lock className="h-2.5 w-2.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-normal text-[#71717a]">
                  Original (RAW)
                </p>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[-0.006em] text-[#52525b]">
                Base
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Mask Edge Refinement & Brush Drawer */}
      <div className="border-t border-white/[0.06] bg-[#121212] p-3">
        {selectedLayer && selectedLayer.mask.dataUrl && (
          <div className="mb-2.5 space-y-1.5 border-b border-white/[0.06] pb-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium tracking-[-0.005em] text-[#a1a1aa]">
                Borde de máscara
              </span>
              <span className="font-mono text-[10px] tracking-[-0.006em] text-[#71717a]">
                {selectedLayer.mask.source}
              </span>
            </div>
            <PrecisionSlider
              id="mask-feather"
              label="Calado (Feather)"
              value={selectedLayer.mask.feather ?? 0}
              min={0}
              max={100}
              defaultValue={0}
              suffix="%"
              onChange={(v) =>
                onUpdateLayer(selectedLayer.id, (l) => ({
                  ...l,
                  mask: { ...l.mask, feather: v },
                }))
              }
            />
            <PrecisionSlider
              id="mask-expand"
              label="Expansión"
              value={selectedLayer.mask.expand ?? 0}
              min={-100}
              max={100}
              defaultValue={0}
              suffix="%"
              bipolar
              signed
              onChange={(v) =>
                onUpdateLayer(selectedLayer.id, (l) => ({
                  ...l,
                  mask: { ...l.mask, expand: v },
                }))
              }
            />
          </div>
        )}

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium tracking-[-0.005em] text-[#e4e4e7]">
            <Wand2 className="h-3 w-3 text-[#fc5f2b]" />
            <span>Pincel</span>
          </div>
          <button
            type="button"
            id="btn-toggle-brush"
            disabled={!selectedLayer}
            onClick={() => onBrushChange((b) => ({ ...b, active: !b.active }))}
            className={`rounded-[7.5px] border px-2.5 py-0.5 text-[11px] font-normal transition-colors disabled:opacity-35 ${
              brush.active
                ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/14 text-[#fc5f2b]"
                : "border-white/[0.06] bg-[#1a1a1a] text-[#a1a1aa] hover:text-[#f4f4f5]"
            }`}
          >
            {brush.active ? "Activo" : "Editar"}
          </button>
        </div>

        {brush.active && selectedLayer && (
          <div className="mt-2.5 space-y-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onBrushChange((b) => ({ ...b, mode: "paint" }))}
                className={`flex flex-1 items-center justify-center gap-1 rounded-[7.5px] border py-1 text-[11px] transition-colors ${
                  brush.mode === "paint"
                    ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/14 text-[#f4f4f5]"
                    : "border-white/[0.06] bg-[#1a1a1a] text-[#71717a]"
                }`}
              >
                <Brush className="h-2.5 w-2.5" />
                Pintar
              </button>
              <button
                type="button"
                onClick={() => onBrushChange((b) => ({ ...b, mode: "erase" }))}
                className={`flex flex-1 items-center justify-center gap-1 rounded-[7.5px] border py-1 text-[11px] transition-colors ${
                  brush.mode === "erase"
                    ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/14 text-[#fc5f2b]"
                    : "border-white/[0.06] bg-[#1a1a1a] text-[#71717a]"
                }`}
              >
                <Eraser className="h-2.5 w-2.5" />
                Borrar
              </button>
              <button
                type="button"
                id="btn-mask-undo"
                disabled={!canUndoMask}
                onClick={onUndoMask}
                title="Deshacer trazo de máscara (Ctrl+Z)"
                aria-label="Deshacer trazo de máscara"
                className="flex h-6 w-6 items-center justify-center rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] text-[#a1a1aa] hover:border-white/[0.2] hover:text-[#f4f4f5] disabled:opacity-30"
              >
                <Undo2 className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                id="btn-mask-redo"
                disabled={!canRedoMask}
                onClick={onRedoMask}
                title="Rehacer trazo de máscara (Ctrl+Shift+Z)"
                aria-label="Rehacer trazo de máscara"
                className="flex h-6 w-6 items-center justify-center rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] text-[#a1a1aa] hover:border-white/[0.2] hover:text-[#f4f4f5] disabled:opacity-30"
              >
                <Redo2 className="h-2.5 w-2.5" />
              </button>
            </div>

            <PrecisionSlider
              id="brush-size"
              label="Tamaño"
              value={Math.round(brush.size * 100)}
              min={2}
              max={24}
              defaultValue={8}
              suffix="%"
              onChange={(v) => onBrushChange((b) => ({ ...b, size: v / 100 }))}
            />
            <PrecisionSlider
              id="brush-hardness"
              label="Dureza"
              value={brush.hardness}
              min={0}
              max={100}
              defaultValue={45}
              suffix="%"
              onChange={(v) => onBrushChange((b) => ({ ...b, hardness: v }))}
            />

            <div className="grid grid-cols-3 gap-1 pt-0.5">
              <button
                type="button"
                onClick={() => onMaskAction(selectedLayer.id, "invert")}
                className="rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] py-1 text-[10.5px] text-[#a1a1aa] hover:border-white/[0.2] hover:text-[#f4f4f5]"
              >
                Invertir
              </button>
              <button
                type="button"
                onClick={() => onMaskAction(selectedLayer.id, "fill-white")}
                className="rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] py-1 text-[10.5px] text-[#a1a1aa] hover:border-white/[0.2] hover:text-[#f4f4f5]"
              >
                Todo
              </button>
              <button
                type="button"
                onClick={() => onMaskAction(selectedLayer.id, "fill-black")}
                className="rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] py-1 text-[10.5px] text-[#a1a1aa] hover:border-white/[0.2] hover:text-[#f4f4f5]"
              >
                Limpiar
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function areLayerStackPropsEqual(
  prev: LayerStackPanelProps,
  next: LayerStackPanelProps
): boolean {
  if (
    prev.selectedLayerId !== next.selectedLayerId ||
    prev.brush !== next.brush ||
    prev.hasActivePhoto !== next.hasActivePhoto ||
    prev.canUndoMask !== next.canUndoMask ||
    prev.canRedoMask !== next.canRedoMask ||
    prev.onSelectLayer !== next.onSelectLayer ||
    prev.onAddLayer !== next.onAddLayer ||
    prev.onUpdateLayer !== next.onUpdateLayer ||
    prev.onMoveLayer !== next.onMoveLayer ||
    prev.onReorderLayers !== next.onReorderLayers ||
    prev.onDuplicateLayer !== next.onDuplicateLayer ||
    prev.onDeleteLayer !== next.onDeleteLayer ||
    prev.onToggleMaskOverlay !== next.onToggleMaskOverlay ||
    prev.onBrushChange !== next.onBrushChange ||
    prev.onMaskAction !== next.onMaskAction ||
    prev.onUndoMask !== next.onUndoMask ||
    prev.onRedoMask !== next.onRedoMask
  ) {
    return false;
  }

  if (prev.layers.length !== next.layers.length) return false;
  for (let i = 0; i < prev.layers.length; i++) {
    const a = prev.layers[i];
    const b = next.layers[i];
    if (
      a.id !== b.id ||
      a.name !== b.name ||
      a.type !== b.type ||
      a.visible !== b.visible ||
      a.opacity !== b.opacity ||
      a.blendMode !== b.blendMode ||
      a.mask.enabled !== b.mask.enabled ||
      a.mask.overlayVisible !== b.mask.overlayVisible ||
      a.mask.revision !== b.mask.revision ||
      (a.mask.feather ?? 0) !== (b.mask.feather ?? 0) ||
      (a.mask.expand ?? 0) !== (b.mask.expand ?? 0) ||
      a.mask.dataUrl.length !== b.mask.dataUrl.length
    ) {
      return false;
    }
  }
  return true;
}

export const LayerStackPanel = React.memo(LayerStackPanelInner, areLayerStackPropsEqual);
