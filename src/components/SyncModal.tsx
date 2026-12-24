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
        className="w-full max-w-sm rounded-md border border-[#272521] bg-[#141416] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#272521] px-4 py-3">
          <div>
            <h2 className="text-[13px] font-semibold text-[#efece6]">
              Sincronizar sesión (Lote)
            </h2>
            <p className="text-[11px] text-[#8e8b84]">
              Copiar ajustes desde <span className="text-[#efece6]">{sourceName}</span> a{" "}
              <span className="font-mono tabular-nums text-[#c6a87c]">{targetCount}</span>{" "}
              {targetCount === 1 ? "foto" : "fotos"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar sincronización"
            className="flex h-6 w-6 items-center justify-center rounded text-[#8e8b84] hover:bg-[#222228] hover:text-[#efece6]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-2.5 p-4">
          <label className="flex cursor-pointer items-start gap-2.5 rounded border border-[#272521] bg-[#1b1b1f] p-2.5 hover:border-[#3c3934]">
            <input
              type="checkbox"
              checked={options.includeLayerStructure}
              onChange={(e) =>
                setOptions((o) => ({ ...o, includeLayerStructure: e.target.checked }))
              }
              className="mt-0.5 accent-[#c6a87c]"
            />
            <div>
              <span className="block text-[12px] font-medium text-[#efece6]">
                Stack de capas completo
              </span>
              <span className="block text-[11px] text-[#8e8b84]">
                Replica orden z-order, opacidad y modos de fusión en cada foto.
              </span>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 rounded border border-[#272521] bg-[#1b1b1f] p-2.5 hover:border-[#3c3934]">
            <input
              type="checkbox"
              checked={options.includeColor}
              onChange={(e) =>
                setOptions((o) => ({ ...o, includeColor: e.target.checked }))
              }
              className="mt-0.5 accent-[#c6a87c]"
            />
            <div>
              <span className="block text-[12px] font-medium text-[#efece6]">
                Revelado y Color
              </span>
              <span className="block text-[11px] text-[#8e8b84]">
                Exposición, contraste, altas luces, sombras, temperatura y saturación.
              </span>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 rounded border border-[#272521] bg-[#1b1b1f] p-2.5 hover:border-[#3c3934]">
            <input
              type="checkbox"
              checked={options.includeZones}
              onChange={(e) =>
                setOptions((o) => ({ ...o, includeZones: e.target.checked }))
              }
              className="mt-0.5 accent-[#c6a87c]"
            />
            <div>
              <span className="block text-[12px] font-medium text-[#efece6]">
                Retoque IA por Zonas (auto-recalcula máscaras)
              </span>
              <span className="block text-[11px] text-[#8e8b84]">
                Aplica parámetros de Piel, Ojos, Ropa y Fondo re-segmentando cada sujeto.
              </span>
            </div>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#272521] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#272521] bg-[#1b1b1f] px-3 py-1.5 text-[12px] font-medium text-[#b4b4be] hover:bg-[#222228] hover:text-[#efece6]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canSync || syncing}
            onClick={() => onConfirm(options)}
            className="flex items-center gap-1.5 rounded bg-[#c6a87c] px-3.5 py-1.5 text-[12px] font-semibold text-[#0a0a0b] transition-colors hover:bg-[#d6be99] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Sincronizando…" : "Aplicar a la sesión"}
          </button>
        </div>
      </div>
    </div>
  );
}
