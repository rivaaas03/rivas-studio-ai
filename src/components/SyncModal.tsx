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
        className="w-full max-w-sm rounded-[2px] border border-[#26262a] bg-[#141417] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1f1f23] px-3.5 py-2.5">
          <div>
            <h2 className="text-[11.5px] font-semibold tracking-[0.04em] text-[#efece6] uppercase">
              Sincronizar sesión
            </h2>
            <p className="font-mono text-[10px] text-[#7c7c85]">
              {sourceName} → <span className="tabular-nums text-[#c6a87c]">{targetCount}</span>{" "}
              {targetCount === 1 ? "foto" : "fotos"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar sincronización"
            className="flex h-6 w-6 items-center justify-center rounded-[2px] text-[#7c7c85] hover:bg-[#222227] hover:text-[#efece6]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="divide-y divide-[#1f1f23]">
          <label className="flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5 hover:bg-[#19191d]">
            <input
              type="checkbox"
              checked={options.includeLayerStructure}
              onChange={(e) =>
                setOptions((o) => ({ ...o, includeLayerStructure: e.target.checked }))
              }
              className="mt-0.5 accent-[#c6a87c]"
            />
            <div>
              <span className="block text-[11px] font-medium text-[#efece6]">
                Stack de capas completo
              </span>
              <span className="block text-[10px] text-[#7c7c85]">
                Orden z-order, opacidad y modos de fusión.
              </span>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5 hover:bg-[#19191d]">
            <input
              type="checkbox"
              checked={options.includeColor}
              onChange={(e) =>
                setOptions((o) => ({ ...o, includeColor: e.target.checked }))
              }
              className="mt-0.5 accent-[#c6a87c]"
            />
            <div>
              <span className="block text-[11px] font-medium text-[#efece6]">
                Revelado y Color
              </span>
              <span className="block text-[10px] text-[#7c7c85]">
                Exposición, curvas, ruedas cromáticas, HSL, detalle y grano.
              </span>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5 hover:bg-[#19191d]">
            <input
              type="checkbox"
              checked={options.includeZones}
              onChange={(e) =>
                setOptions((o) => ({ ...o, includeZones: e.target.checked }))
              }
              className="mt-0.5 accent-[#c6a87c]"
            />
            <div>
              <span className="block text-[11px] font-medium text-[#efece6]">
                IA por Zonas
              </span>
              <span className="block text-[10px] text-[#7c7c85]">
                Piel, ojos, ropa y fondo con re-segmentación automática.
              </span>
            </div>
          </label>
        </div>

        <div className="flex items-center justify-end gap-1.5 border-t border-[#1f1f23] px-3.5 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[2px] border border-[#26262a] bg-[#18181b] px-2.5 py-1 text-[10.5px] font-medium text-[#a6a6ae] hover:bg-[#222227] hover:text-[#efece6]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canSync || syncing}
            onClick={() => onConfirm(options)}
            className="flex items-center gap-1.5 rounded-[2px] bg-[#c6a87c] px-3 py-1 text-[10.5px] font-semibold text-[#0b0b0d] transition-colors hover:bg-[#d6be99] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Sincronizando…" : "Aplicar"}
          </button>
        </div>
      </div>
    </div>
  );
}
