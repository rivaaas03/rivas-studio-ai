"use client";

import React, { useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { SyncOptions } from "@/types/editor";

interface SyncModalProps {
  open: boolean;
  sourceName: string;
  targetCount: number;
  syncing: boolean;
  onClose: () => void;
  onConfirm: (options: SyncOptions) => void;
}

export function SyncModal({
  open,
  sourceName,
  targetCount,
  syncing,
  onClose,
  onConfirm,
}: SyncModalProps) {
  const [options, setOptions] = useState<SyncOptions>({
    includeColor: true,
    includeZones: true,
    includeLayerStructure: true,
  });

  if (!open) return null;

  const canSync =
    targetCount > 0 &&
    (options.includeColor || options.includeZones || options.includeLayerStructure);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sincronizar sesión"
        className="w-full max-w-sm rounded-[15px] border border-white/[0.08] bg-[#18181b] shadow-[0_2px_2px_rgba(0,0,0,0.05)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div>
            <h2 className="text-[14px] font-medium tracking-[-0.015em] text-[#f4f4f5]">
              Sincronizar sesión
            </h2>
            <p className="font-mono text-[11px] font-normal tracking-[-0.006em] text-[#71717a]">
              {sourceName} → <span className="tabular-nums text-[#fc5f2b]">{targetCount}</span>{" "}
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
          <label className="flex cursor-pointer items-start gap-2.5 px-4 py-3 hover:bg-white/[0.03]">
            <input
              type="checkbox"
              checked={options.includeLayerStructure}
              onChange={(e) =>
                setOptions((o) => ({ ...o, includeLayerStructure: e.target.checked }))
              }
              className="mt-0.5 accent-[#fc5f2b]"
            />
            <div>
              <span className="block text-[12.5px] font-medium tracking-[-0.005em] text-[#f4f4f5]">
                Stack de capas completo
              </span>
              <span className="block text-[11.5px] tracking-[-0.005em] text-[#71717a]">
                Orden z-order, opacidad y modos de fusión.
              </span>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 px-4 py-3 hover:bg-white/[0.03]">
            <input
              type="checkbox"
              checked={options.includeColor}
              onChange={(e) =>
                setOptions((o) => ({ ...o, includeColor: e.target.checked }))
              }
              className="mt-0.5 accent-[#fc5f2b]"
            />
            <div>
              <span className="block text-[12.5px] font-medium tracking-[-0.005em] text-[#f4f4f5]">
                Revelado y Color
              </span>
              <span className="block text-[11.5px] tracking-[-0.005em] text-[#71717a]">
                Exposición, curvas, ruedas cromáticas, HSL, detalle y grano.
              </span>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 px-4 py-3 hover:bg-white/[0.03]">
            <input
              type="checkbox"
              checked={options.includeZones}
              onChange={(e) =>
                setOptions((o) => ({ ...o, includeZones: e.target.checked }))
              }
              className="mt-0.5 accent-[#fc5f2b]"
            />
            <div>
              <span className="block text-[12.5px] font-medium tracking-[-0.005em] text-[#f4f4f5]">
                IA por Zonas
              </span>
              <span className="block text-[11.5px] tracking-[-0.005em] text-[#71717a]">
                Piel, ojos, ropa y fondo con re-segmentación automática.
              </span>
            </div>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/[0.08] bg-transparent px-3.5 py-1.5 text-[12px] font-normal text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canSync || syncing}
            onClick={() => onConfirm(options)}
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
