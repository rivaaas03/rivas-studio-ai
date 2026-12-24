"use client";

import React, { useState } from "react";
import { Download, X } from "lucide-react";
import { ExportFormat, PhotoAsset } from "@/types/editor";
import { PrecisionSlider } from "./PrecisionSlider";

interface ExportModalProps {
  open: boolean;
  photo: PhotoAsset | null;
  exporting: boolean;
  onClose: () => void;
  onConfirm: (format: ExportFormat, quality: number) => void;
}

const FORMAT_OPTIONS: { value: ExportFormat; label: string; ext: string }[] = [
  { value: "image/jpeg", label: "JPEG", ext: ".jpg" },
  { value: "image/png", label: "PNG (sin pérdida)", ext: ".png" },
  { value: "image/webp", label: "WEBP", ext: ".webp" },
];

export function ExportModal({
  open,
  photo,
  exporting,
  onClose,
  onConfirm,
}: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>("image/jpeg");
  const [quality, setQuality] = useState(92);

  if (!open || !photo) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Exportar fotografía"
        className="w-full max-w-sm rounded-md border border-[#272521] bg-[#141416] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#272521] px-4 py-3">
          <div>
            <h2 className="text-[13px] font-semibold text-[#efece6]">
              Exportar fotografía
            </h2>
            <p className="font-mono text-[11px] tabular-nums text-[#8e8b84]">
              {photo.name} · {photo.width}×{photo.height} px
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar diálogo de exportación"
            className="flex h-6 w-6 items-center justify-center rounded text-[#8e8b84] hover:bg-[#222228] hover:text-[#efece6]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          <div>
            <span className="mb-2 block text-[11px] font-medium text-[#a6a299]">
              Formato de salida
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormat(opt.value)}
                  className={`rounded border px-2 py-2 text-[11px] font-medium transition-colors ${
                    format === opt.value
                      ? "border-[#c6a87c] bg-[#c6a87c]/15 text-[#d6be99]"
                      : "border-[#272521] bg-[#1b1b1f] text-[#b4b4be] hover:border-[#3c3934] hover:text-[#efece6]"
                  }`}
                >
                  {opt.label.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>

          {format !== "image/png" && (
            <PrecisionSlider
              id="export-quality"
              label="Calidad de compresión"
              value={quality}
              min={50}
              max={100}
              defaultValue={92}
              suffix="%"
              onChange={setQuality}
            />
          )}

          <div className="rounded border border-[#272521] bg-[#0a0a0b] px-3 py-2 text-[11px] text-[#8e8b84]">
            Renderizado completo respetando z-order, opacidad, modos de fusión y
            máscaras activas (sin overlay rojo).
          </div>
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
            disabled={exporting}
            onClick={() => onConfirm(format, quality / 100)}
            className="flex items-center gap-1.5 rounded bg-[#c6a87c] px-3.5 py-1.5 text-[12px] font-semibold text-[#0a0a0b] transition-colors hover:bg-[#d6be99] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Renderizando…" : "Descargar"}
          </button>
        </div>
      </div>
    </div>
  );
}
