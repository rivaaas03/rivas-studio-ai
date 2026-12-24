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
        className="w-full max-w-sm rounded-[15px] border border-white/[0.08] bg-[#18181b] shadow-[0_2px_2px_rgba(0,0,0,0.05)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div>
            <h2 className="text-[14px] font-medium tracking-[-0.015em] text-[#f4f4f5]">
              Exportar fotografía
            </h2>
            <p className="font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums text-[#71717a]">
              {photo.name} · {photo.width}×{photo.height} px
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar diálogo de exportación"
            className="flex h-7 w-7 items-center justify-center rounded-[7.5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          <div>
            <span className="mb-2 block text-[11.5px] font-normal tracking-[-0.005em] text-[#a1a1aa]">
              Formato
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormat(opt.value)}
                  className={`rounded-[7.5px] border px-2 py-2 font-mono text-[11px] font-normal tracking-[-0.006em] transition-colors ${
                    format === opt.value
                      ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/14 text-[#f4f4f5]"
                      : "border-white/[0.08] bg-[#111113] text-[#a1a1aa] hover:border-white/[0.2] hover:text-[#f4f4f5]"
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
            disabled={exporting}
            onClick={() => onConfirm(format, quality / 100)}
            className="flex items-center gap-1.5 rounded-full bg-[#fc5f2b] px-4 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#ff7142] disabled:opacity-50"
          >
            <Download className="h-3 w-3" />
            {exporting ? "Renderizando…" : "Descargar"}
          </button>
        </div>
      </div>
    </div>
  );
}
