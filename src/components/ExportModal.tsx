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
        className="w-full max-w-sm rounded-[2px] border border-[#26262a] bg-[#141417] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1f1f23] px-3.5 py-2.5">
          <div>
            <h2 className="text-[11.5px] font-semibold tracking-[0.04em] text-[#efece6] uppercase">
              Exportar fotografía
            </h2>
            <p className="font-mono text-[10px] tabular-nums text-[#7c7c85]">
              {photo.name} · {photo.width}×{photo.height} px
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar diálogo de exportación"
            className="flex h-6 w-6 items-center justify-center rounded-[2px] text-[#7c7c85] hover:bg-[#222227] hover:text-[#efece6]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-3.5 p-3.5">
          <div>
            <span className="mb-1.5 block text-[10px] font-medium tracking-[0.06em] text-[#8e8e96] uppercase">
              Formato
            </span>
            <div className="grid grid-cols-3 gap-1">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormat(opt.value)}
                  className={`rounded-[2px] border px-2 py-1.5 font-mono text-[10.5px] font-medium transition-colors ${
                    format === opt.value
                      ? "border-[#c6a87c] bg-[#c6a87c]/12 text-[#d6be99]"
                      : "border-[#26262a] bg-[#18181b] text-[#a6a6ae] hover:border-[#3c3c44] hover:text-[#efece6]"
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
              label="Calidad"
              value={quality}
              min={50}
              max={100}
              defaultValue={92}
              suffix="%"
              onChange={setQuality}
            />
          )}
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
            disabled={exporting}
            onClick={() => onConfirm(format, quality / 100)}
            className="flex items-center gap-1.5 rounded-[2px] bg-[#c6a87c] px-3 py-1 text-[10.5px] font-semibold text-[#0b0b0d] transition-colors hover:bg-[#d6be99] disabled:opacity-50"
          >
            <Download className="h-3 w-3" />
            {exporting ? "Renderizando…" : "Descargar"}
          </button>
        </div>
      </div>
    </div>
  );
}
