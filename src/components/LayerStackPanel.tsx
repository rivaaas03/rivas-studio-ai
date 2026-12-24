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
    <aside className="flex h-full w-[252px] shrink-0 flex-col border-r border-[#1f1f23] bg-[#121214] select-none lg:w-[264px]">
      {/* Header */}
      <div className="flex h-8 items-center justify-between border-b border-[#1f1f23] px-2.5">
        <div className="flex items-center gap-1.5">
          <Layers className="h-3 w-3 text-[#c6a87c]" />
          <h2 className="text-[10px] font-semibold tracking-[0.08em] text-[#efece6] uppercase">
            Capas
          </h2>
        </div>
        <span className="font-mono text-[9.5px] tabular-nums text-[#6c6c75]">
          {layers.length}
        </span>
      </div>

      {/* Add layer bar */}
      <div className="border-b border-[#1f1f23] px-2 py-1.5">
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
                className="flex flex-col items-center gap-0.5 rounded-[2px] border border-[#222227] bg-[#17171a] px-1 py-1 text-[8.5px] font-medium text-[#9a9aa2] transition-colors hover:border-[#38383f] hover:bg-[#1e1e23] hover:text-[#efece6] disabled:opacity-35"
              >
                <Icon className="h-2.5 w-2.5" />
                <span className="truncate">{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active layer Blend & Opacity bar */}
      <div className="space-y-1.5 border-b border-[#1f1f23] bg-[#101012] px-2.5 py-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="layer-blend-select"
            className="text-[9.5px] tracking-[0.06em] text-[#6d6d75] uppercase"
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
            className="h-5 w-32 rounded-[2px] border border-[#26262a] bg-[#18181b] px-1.5 text-[10px] font-medium text-[#efece6] outline-none transition-colors hover:border-[#3c3c44] focus:border-[#c6a87c] disabled:opacity-35"
          >
            {BLEND_MODES.map((m) => (
              <option key={m.value} value={m.value} className="bg-[#18181b] text-[#efece6]">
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
      <div className="c1-scroll flex-1 overflow-y-auto">
        {!hasActivePhoto ? (
          <div className="px-3 py-8 text-center text-[10.5px] text-[#6c6c75]">
            Sin fotografía activa.
          </div>
        ) : (
          <div className="divide-y divide-[#1c1c20]">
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
                  className={`group relative border-l-2 px-2 py-1.5 transition-colors ${
                    isSelected
                      ? "border-l-[#c6a87c] bg-[#1a1a1d]"
                      : "border-l-transparent bg-transparent hover:bg-[#161619]"
                  } ${!layer.visible ? "opacity-50" : ""} ${
                    isDragTarget ? "ring-1 ring-inset ring-[#c6a87c]" : ""
                  }`}
                >
                  {isDragTarget && (
                    <div className="pointer-events-none absolute -top-[1px] left-0 right-0 h-[2px] bg-[#c6a87c]" />
                  )}

                  <div className="flex items-center gap-1.5">
                    <GripVertical className="h-3 w-3 shrink-0 cursor-grab text-[#45454d] active:cursor-grabbing" />

                    {/* Visibility eye toggle */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateLayer(layer.id, (l) => ({ ...l, visible: !l.visible }));
                      }}
                      aria-label={layer.visible ? "Ocultar capa" : "Mostrar capa"}
                      title={layer.visible ? "Ocultar capa" : "Mostrar capa"}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] text-[#8e8e96] hover:bg-[#26262b] hover:text-[#efece6]"
                    >
                      {layer.visible ? (
                        <Eye className="h-3 w-3" />
                      ) : (
                        <EyeOff className="h-3 w-3 text-[#55555f]" />
                      )}
                    </button>

                    {/* Minimal type icon */}
                    <div
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border border-[#232327] bg-[#0d0d0f]"
                      title={meta.description}
                    >
                      <Icon className="h-2.5 w-2.5 text-[#c4c4cc]" />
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
                          className="h-4 w-full rounded-[1px] bg-[#0b0b0d] px-1 text-[10.5px] font-medium text-[#efece6] outline-none ring-1 ring-[#c6a87c]"
                        />
                      ) : (
                        <p
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setRenameDraft(layer.name);
                            setRenamingId(layer.id);
                          }}
                          title="Doble clic para renombrar"
                          className={`truncate text-[10.5px] ${
                            isSelected ? "font-medium text-[#efece6]" : "text-[#c8c8d0]"
                          }`}
                        >
                          {layer.name}
                        </p>
                      )}
                      <div className="flex items-center gap-1 font-mono text-[9px] text-[#6d6d75]">
                        <span className="capitalize">{layer.blendMode}</span>
                        <span>·</span>
                        <span className="tabular-nums">{layer.opacity}%</span>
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
                      className={`relative h-5 w-4 shrink-0 overflow-hidden rounded-[1px] border transition-colors ${
                        layer.mask.overlayVisible
                          ? "border-[#e03e3e]"
                          : layer.mask.enabled && hasMaskData
                            ? "border-[#4b4b54]"
                            : "border-[#232327] opacity-35"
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
                        <span className="block h-full w-full bg-[#2a2a30]" />
                      )}
                      {layer.mask.overlayVisible && (
                        <span className="absolute inset-0 bg-[#e03e3e]/45" />
                      )}
                    </button>
                  </div>

                  {/* Quick action row */}
                  <div
                    className={`mt-1 flex items-center justify-between border-t border-[#232327] pt-1 ${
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
                        className="flex h-4 w-4 items-center justify-center rounded-[2px] text-[#7c7c85] hover:bg-[#26262b] hover:text-[#efece6] disabled:opacity-25"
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
                        className="flex h-4 w-4 items-center justify-center rounded-[2px] text-[#7c7c85] hover:bg-[#26262b] hover:text-[#efece6] disabled:opacity-25"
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
                        className={`ml-1 rounded-[2px] px-1 py-[1px] font-mono text-[8.5px] uppercase transition-colors ${
                          layer.mask.enabled && hasMaskData
                            ? "bg-[#26262b] text-[#c8c8d0] hover:bg-[#323238]"
                            : "text-[#5f5f68] hover:bg-[#222227]"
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
                        className="flex h-4 w-4 items-center justify-center rounded-[2px] text-[#7c7c85] hover:bg-[#26262b] hover:text-[#efece6]"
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
                        className="flex h-4 w-4 items-center justify-center rounded-[2px] text-[#7c7c85] hover:bg-[#3a2020] hover:text-[#e57373]"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Locked Base Image Row */}
            <div className="flex items-center gap-2 border-l-2 border-l-transparent bg-[#0f0f11] px-2.5 py-2 text-[#5f5f68]">
              <Lock className="h-2.5 w-2.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] font-medium text-[#787882]">
                  Original (RAW)
                </p>
              </div>
              <span className="font-mono text-[8.5px] uppercase tracking-[0.06em] text-[#4c4c54]">
                Base
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Mask Edge Refinement & Brush Drawer */}
      <div className="border-t border-[#1f1f23] bg-[#101012] p-2.5">
        {selectedLayer && selectedLayer.mask.dataUrl && (
          <div className="mb-2 space-y-1.5 border-b border-[#1f1f23] pb-2">
            <div className="flex items-center justify-between text-[9px] font-semibold tracking-[0.07em] text-[#7c7c85] uppercase">
              <span>Borde de máscara</span>
              <span className="font-mono text-[#9a9aa2]">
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

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[9.5px] font-semibold tracking-[0.07em] text-[#a0a0a8] uppercase">
            <Wand2 className="h-3 w-3 text-[#c6a87c]" />
            <span>Pincel</span>
          </div>
          <button
            type="button"
            id="btn-toggle-brush"
            disabled={!selectedLayer}
            onClick={() => onBrushChange((b) => ({ ...b, active: !b.active }))}
            className={`rounded-[2px] border px-2 py-0.5 text-[9.5px] font-medium uppercase tracking-[0.05em] transition-colors disabled:opacity-35 ${
              brush.active
                ? "border-[#c6a87c] bg-[#c6a87c]/12 text-[#d6be99]"
                : "border-[#26262a] bg-[#18181b] text-[#9a9aa2] hover:text-[#efece6]"
            }`}
          >
            {brush.active ? "Activo" : "Editar"}
          </button>
        </div>

        {brush.active && selectedLayer && (
          <div className="mt-2 space-y-2">
            {/* Paint / Erase + Undo / Redo */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onBrushChange((b) => ({ ...b, mode: "paint" }))}
                className={`flex flex-1 items-center justify-center gap-1 rounded-[2px] border py-1 text-[9.5px] font-medium transition-colors ${
                  brush.mode === "paint"
                    ? "border-[#c6a87c] bg-[#c6a87c]/12 text-[#d6be99]"
                    : "border-[#26262a] bg-[#18181b] text-[#7c7c85]"
                }`}
              >
                <Brush className="h-2.5 w-2.5" />
                Pintar
              </button>
              <button
                type="button"
                onClick={() => onBrushChange((b) => ({ ...b, mode: "erase" }))}
                className={`flex flex-1 items-center justify-center gap-1 rounded-[2px] border py-1 text-[9.5px] font-medium transition-colors ${
                  brush.mode === "erase"
                    ? "border-[#e03e3e] bg-[#e03e3e]/12 text-[#f3b6b6]"
                    : "border-[#26262a] bg-[#18181b] text-[#7c7c85]"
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
                className="flex h-6 w-6 items-center justify-center rounded-[2px] border border-[#26262a] bg-[#18181b] text-[#9a9aa2] hover:border-[#3c3c44] hover:text-[#efece6] disabled:opacity-30"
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
                className="flex h-6 w-6 items-center justify-center rounded-[2px] border border-[#26262a] bg-[#18181b] text-[#9a9aa2] hover:border-[#3c3c44] hover:text-[#efece6] disabled:opacity-30"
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
                className="rounded-[2px] border border-[#26262a] bg-[#18181b] py-1 text-[9.5px] text-[#a0a0a8] hover:bg-[#222227] hover:text-[#efece6]"
              >
                Invertir
              </button>
              <button
                type="button"
                onClick={() => onMaskAction(selectedLayer.id, "fill-white")}
                className="rounded-[2px] border border-[#26262a] bg-[#18181b] py-1 text-[9.5px] text-[#a0a0a8] hover:bg-[#222227] hover:text-[#efece6]"
              >
                Todo
              </button>
              <button
                type="button"
                onClick={() => onMaskAction(selectedLayer.id, "fill-black")}
                className="rounded-[2px] border border-[#26262a] bg-[#18181b] py-1 text-[9.5px] text-[#a0a0a8] hover:bg-[#222227] hover:text-[#efece6]"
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
