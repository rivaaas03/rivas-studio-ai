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
  Plus,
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
  skin: Sparkles,
  eyes: Eye,
  clothing: Shirt,
  background: ImageIcon,
};

const CREATE_BUTTONS: LayerType[] = ["color", "skin", "eyes", "clothing", "background"];

export function LayerStackPanel({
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
    <aside className="flex h-full w-[264px] shrink-0 flex-col border-r border-[#272521] bg-[#141416] select-none lg:w-[276px]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#272521] px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-[#c6a87c]" />
          <h2 className="text-[11px] font-semibold tracking-[0.06em] text-[#efece6] uppercase">
            Stack de Capas
          </h2>
        </div>
        <span className="font-mono text-[10px] tabular-nums text-[#6f6f7a]">
          {layers.length} {layers.length === 1 ? "capa" : "capas"}
        </span>
      </div>

      {/* Add layer bar */}
      <div className="border-b border-[#272521] px-2.5 py-2">
        <div className="mb-1.5 flex items-center gap-1 text-[10px] tracking-[0.04em] text-[#6f6f7a] uppercase">
          <Plus className="h-2.5 w-2.5" />
          <span>Nueva capa</span>
        </div>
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
                title={`Crear capa de ${meta.label}`}
                className="flex flex-col items-center gap-1 rounded border border-[#272521] bg-[#1b1b1f] px-1 py-1.5 text-[9px] font-medium text-[#b4b4be] transition-colors hover:border-[#3c3934] hover:bg-[#222228] hover:text-[#efece6] disabled:opacity-40"
              >
                <Icon className="h-3 w-3" />
                <span className="truncate">{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active layer Blend & Opacity bar (Photoshop DNA) */}
      <div className="space-y-2 border-b border-[#272521] bg-[#121215] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="layer-blend-select"
            className="text-[10px] tracking-[0.04em] text-[#6f6f7a] uppercase"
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
            className="h-6 w-36 rounded border border-[#272521] bg-[#1b1b1f] px-2 text-[11px] font-medium text-[#efece6] outline-none transition-colors hover:border-[#3c3934] focus:border-[#c6a87c] disabled:opacity-40"
          >
            {BLEND_MODES.map((m) => (
              <option key={m.value} value={m.value} className="bg-[#1b1b1f] text-[#efece6]">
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

      {/* Reorderable layers list */}
      <div className="c1-scroll flex-1 overflow-y-auto px-2 py-2">
        {!hasActivePhoto ? (
          <div className="px-2 py-8 text-center text-[11px] text-[#6f6f7a]">
            Importa una foto o carga la sesión de prueba para editar capas.
          </div>
        ) : (
          <div className="space-y-1">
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
                  className={`group relative rounded border px-2 py-1.5 transition-colors ${
                    isSelected
                      ? "border-[#c6a87c]/70 bg-[#1f1d1b]"
                      : "border-[#272521] bg-[#1b1b1f] hover:border-[#3c3934]"
                  } ${!layer.visible ? "opacity-55" : ""} ${
                    isDragTarget ? "ring-1 ring-[#c6a87c]" : ""
                  }`}
                >
                  {isDragTarget && (
                    <div className="pointer-events-none absolute -top-1 left-2 right-2 h-[2px] rounded-full bg-[#c6a87c]" />
                  )}

                  <div className="flex items-center gap-1.5">
                    <GripVertical className="h-3 w-3 shrink-0 cursor-grab text-[#52525c] active:cursor-grabbing" />

                    {/* Visibility eye toggle */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateLayer(layer.id, (l) => ({ ...l, visible: !l.visible }));
                      }}
                      aria-label={layer.visible ? "Ocultar capa" : "Mostrar capa"}
                      title={layer.visible ? "Ocultar capa" : "Mostrar capa"}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#a6a299] hover:bg-[#2a2a32] hover:text-[#efece6]"
                    >
                      {layer.visible ? (
                        <Eye className="h-3 w-3" />
                      ) : (
                        <EyeOff className="h-3 w-3 text-[#6f6f7a]" />
                      )}
                    </button>

                    {/* Mini type badge */}
                    <div
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#272521] bg-[#0a0a0b]"
                      title={meta.description}
                    >
                      <Icon className="h-3 w-3 text-[#d4d4dc]" />
                    </div>

                    {/* Name & subtitle */}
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
                          className="h-4 w-full rounded bg-[#0a0a0b] px-1 text-[11px] font-medium text-[#efece6] outline-none ring-1 ring-[#c6a87c]"
                        />
                      ) : (
                        <p
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setRenameDraft(layer.name);
                            setRenamingId(layer.id);
                          }}
                          title="Doble clic para renombrar"
                          className="truncate text-[11px] font-medium text-[#efece6]"
                        >
                          {layer.name}
                        </p>
                      )}
                      <div className="flex items-center gap-1.5 text-[9.5px] text-[#7c7c88]">
                        <span className="capitalize">{layer.blendMode}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">{layer.opacity}%</span>
                      </div>
                    </div>

                    {/* Mask thumbnail indicator */}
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
                      className={`relative h-5 w-4 shrink-0 overflow-hidden rounded-[2px] border transition-colors ${
                        layer.mask.overlayVisible
                          ? "border-[#e03e3e] ring-1 ring-[#e03e3e]/70"
                          : layer.mask.enabled && hasMaskData
                            ? "border-[#5a5a66]"
                            : "border-[#272521] opacity-40"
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
                        <span className="block h-full w-full bg-[#3c3934]" />
                      )}
                      {layer.mask.overlayVisible && (
                        <span className="absolute inset-0 bg-[#e03e3e]/45" />
                      )}
                    </button>
                  </div>

                  {/* Quick action row (visible on hover or when selected) */}
                  <div
                    className={`mt-1.5 flex items-center justify-between border-t border-[#26262c] pt-1 ${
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
                        title="Subir capa (adelante)"
                        className="flex h-5 w-5 items-center justify-center rounded text-[#8e8b84] hover:bg-[#2a2a32] hover:text-[#efece6] disabled:opacity-25"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={isBottom}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveLayer(layer.id, "down");
                        }}
                        aria-label="Bajar capa"
                        title="Bajar capa (atrás)"
                        className="flex h-5 w-5 items-center justify-center rounded text-[#8e8b84] hover:bg-[#2a2a32] hover:text-[#efece6] disabled:opacity-25"
                      >
                        <ArrowDown className="h-3 w-3" />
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
                        className={`ml-1 rounded px-1.5 py-0.5 text-[9.5px] font-medium transition-colors ${
                          layer.mask.enabled && hasMaskData
                            ? "bg-[#2a2a32] text-[#d4d4dc] hover:bg-[#35353f]"
                            : "text-[#6f6f7a] hover:bg-[#2a2a32]"
                        }`}
                      >
                        {layer.mask.enabled && hasMaskData ? "Máscara ON" : "Máscara OFF"}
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
                        className="flex h-5 w-5 items-center justify-center rounded text-[#8e8b84] hover:bg-[#2a2a32] hover:text-[#efece6]"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteLayer(layer.id);
                        }}
                        aria-label="Eliminar capa"
                        title="Eliminar capa"
                        className="flex h-5 w-5 items-center justify-center rounded text-[#8e8b84] hover:bg-[#3a2020] hover:text-[#e57373]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Locked Base Image Row */}
            <div className="mt-2 flex items-center gap-2 rounded border border-[#222228] bg-[#111114] px-2.5 py-1.5 text-[#6f6f7a]">
              <Lock className="h-3 w-3 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-medium text-[#8e8b84]">
                  Original (RAW base)
                </p>
                <p className="text-[9.5px]">No destructivo · bloqueado</p>
              </div>
              <span className="font-mono text-[9px] uppercase text-[#585864]">Base</span>
            </div>
          </div>
        )}
      </div>

      {/* Mask Edge Refinement & Brush Drawer */}
      <div className="border-t border-[#272521] bg-[#121215] p-2.5">
        {selectedLayer && selectedLayer.mask.dataUrl && (
          <div className="mb-2.5 space-y-1.5 border-b border-[#222228] pb-2">
            <div className="flex items-center justify-between text-[9.5px] font-semibold tracking-[0.05em] text-[#8e8b84] uppercase">
              <span>Refinamiento de borde</span>
              <span className="font-mono text-[#a6a299]">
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
              label="Expansión / Contracción"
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

        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.05em] text-[#b4b4be] uppercase">
            <Wand2 className="h-3 w-3 text-[#c6a87c]" />
            <span>Pincel de máscara</span>
          </div>
          <button
            type="button"
            id="btn-toggle-brush"
            disabled={!selectedLayer}
            onClick={() => onBrushChange((b) => ({ ...b, active: !b.active }))}
            className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors disabled:opacity-40 ${
              brush.active
                ? "border-[#c6a87c] bg-[#c6a87c]/15 text-[#d6be99]"
                : "border-[#272521] bg-[#1b1b1f] text-[#a6a299] hover:text-[#efece6]"
            }`}
          >
            {brush.active ? "Activo" : "Editar"}
          </button>
        </div>

        {brush.active && selectedLayer && (
          <div className="space-y-2">
            {/* Paint / Erase + Undo / Redo */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onBrushChange((b) => ({ ...b, mode: "paint" }))}
                className={`flex flex-1 items-center justify-center gap-1 rounded border py-1 text-[10px] font-medium transition-colors ${
                  brush.mode === "paint"
                    ? "border-[#c6a87c] bg-[#c6a87c]/15 text-[#d6be99]"
                    : "border-[#272521] bg-[#1b1b1f] text-[#8e8b84]"
                }`}
              >
                <Brush className="h-3 w-3" />
                Pintar
              </button>
              <button
                type="button"
                onClick={() => onBrushChange((b) => ({ ...b, mode: "erase" }))}
                className={`flex flex-1 items-center justify-center gap-1 rounded border py-1 text-[10px] font-medium transition-colors ${
                  brush.mode === "erase"
                    ? "border-[#e03e3e] bg-[#e03e3e]/15 text-[#f3b6b6]"
                    : "border-[#272521] bg-[#1b1b1f] text-[#8e8b84]"
                }`}
              >
                <Eraser className="h-3 w-3" />
                Borrar
              </button>
              <button
                type="button"
                id="btn-mask-undo"
                disabled={!canUndoMask}
                onClick={onUndoMask}
                title="Deshacer trazo de máscara (Ctrl+Z)"
                aria-label="Deshacer trazo de máscara"
                className="flex h-[26px] w-[26px] items-center justify-center rounded border border-[#272521] bg-[#1b1b1f] text-[#a6a299] hover:border-[#3c3934] hover:text-[#efece6] disabled:opacity-30"
              >
                <Undo2 className="h-3 w-3" />
              </button>
              <button
                type="button"
                id="btn-mask-redo"
                disabled={!canRedoMask}
                onClick={onRedoMask}
                title="Rehacer trazo de máscara (Ctrl+Shift+Z)"
                aria-label="Rehacer trazo de máscara"
                className="flex h-[26px] w-[26px] items-center justify-center rounded border border-[#272521] bg-[#1b1b1f] text-[#a6a299] hover:border-[#3c3934] hover:text-[#efece6] disabled:opacity-30"
              >
                <Redo2 className="h-3 w-3" />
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
                className="rounded border border-[#272521] bg-[#1b1b1f] py-1 text-[10px] text-[#b4b4be] hover:bg-[#222228] hover:text-[#efece6]"
              >
                Invertir
              </button>
              <button
                type="button"
                onClick={() => onMaskAction(selectedLayer.id, "fill-white")}
                className="rounded border border-[#272521] bg-[#1b1b1f] py-1 text-[10px] text-[#b4b4be] hover:bg-[#222228] hover:text-[#efece6]"
              >
                Todo
              </button>
              <button
                type="button"
                onClick={() => onMaskAction(selectedLayer.id, "fill-black")}
                className="rounded border border-[#272521] bg-[#1b1b1f] py-1 text-[10px] text-[#b4b4be] hover:bg-[#222228] hover:text-[#efece6]"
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
