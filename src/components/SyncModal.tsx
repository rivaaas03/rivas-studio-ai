"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { AdjustmentBlockSelection, SyncOptions } from "@/types/editor";

interface SyncModalProps {
  open: boolean;
  sourceName: string;
  targetCount: number;
  selectedSubsetCount?: number;
  syncing: boolean;
  onClose: () => void;
  onConfirm: (options: SyncOptions) => void;
}

export function SyncModal({
  open,
  sourceName,
  targetCount,
  selectedSubsetCount = 0,
  syncing,
  onClose,
  onConfirm,
}: SyncModalProps) {
  const [blocks, setBlocks] = useState<AdjustmentBlockSelection>({
    develop: true,
    curves: true,
    colorWheels: true,
    hueCurves: true,
    colorEditor: true,
    detailEffects: true,
    zones: false,
  });
  const [includeLayerStructure, setIncludeLayerStructure] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const anyBlock = Object.values(blocks).some(Boolean) || includeLayerStructure;
  const canSync = targetCount > 0 && anyBlock;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sincronizar sesión"
        className="w-full max-w-sm rounded-[15px] border border-white/[0.06] bg-[#1a1a1a] shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
          <div>
            <h2 className="text-[14px] font-medium tracking-[-0.015em] text-[#f4f4f5]">
              {selectedSubsetCount > 0
                ? "Sincronizar seleccionadas"
                : "Sincronizar sesión"}
            </h2>
            <p className="font-mono text-[11px] font-normal tracking-[-0.006em] text-[#71717a]">
              {sourceName} →{" "}
              <span className="tabular-nums text-[#fc5f2b]">{targetCount}</span>{" "}
              {targetCount === 1 ? "foto" : "fotos"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar sincronización"
            className="flex h-7 w-7 items-center justify-center rounded-[7.5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="divide-y divide-white/[0.06]">
          <label className="flex cursor-pointer items-start gap-2.5 px-4 py-2.5 hover:bg-white/[0.03]">
            <input
              type="checkbox"
              checked={includeLayerStructure}
              onChange={(e) => setIncludeLayerStructure(e.target.checked)}
              className="mt-0.5 accent-[#fc5f2b]"
            />
            <div>
              <span className="block text-[12px] font-medium tracking-[-0.005em] text-[#f4f4f5]">
                Stack de capas completo
              </span>
              <span className="block text-[11px] tracking-[-0.005em] text-[#71717a]">
                Reemplaza z-order, opacidad y modos de fusión.
              </span>
            </div>
          </label>

          {(
            [
              { key: "develop", label: "Revelado", detail: "Balance, Tono, Blancos/Negros e Intensidad." },
              { key: "curves", label: "Curvas", detail: "Luma, RGB y canales R, G, B." },
              { key: "colorWheels", label: "Ruedas Primarias", detail: "Lift, Gamma, Gain y Offset (4-Way)." },
              { key: "hueCurves", label: "Curvas Vectoriales", detail: "Hue vs Hue, Hue vs Sat y Hue vs Lum." },
              { key: "colorEditor", label: "Color Editor (HSL)", detail: "Rangos cromáticos y Tono de piel." },
              { key: "detailEffects", label: "Detalle y Grano", detail: "Textura, Claridad, Viñeta y Grano." },
              { key: "zones", label: "Máscaras e IA por zonas", detail: "Re-segmentación automática de piel/ojos/fondo." },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-start gap-2.5 px-4 py-2 hover:bg-white/[0.03]"
            >
              <input
                type="checkbox"
                checked={Boolean(blocks[item.key])}
                onChange={(e) =>
                  setBlocks((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
                className="mt-0.5 accent-[#fc5f2b]"
              />
              <div>
                <span className="block text-[12px] font-medium tracking-[-0.005em] text-[#f4f4f5]">
                  {item.label}
                </span>
                <span className="block text-[11px] tracking-[-0.005em] text-[#71717a]">
                  {item.detail}
                </span>
              </div>
            </label>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/[0.06] bg-transparent px-3.5 py-1.5 text-[12px] font-normal text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canSync || syncing}
            onClick={() =>
              onConfirm({
                includeColor:
                  blocks.develop ||
                  blocks.curves ||
                  blocks.colorWheels ||
                  blocks.colorEditor ||
                  blocks.detailEffects,
                includeZones: blocks.zones,
                includeLayerStructure,
                blocks,
              })
            }
            className="flex items-center gap-1.5 rounded-full bg-[#fc5f2b] px-4 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#ff7142] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Sincronizando…" : "Aplicar"}
          </button>
        </div>
      </div>
    </div>
  );
}
