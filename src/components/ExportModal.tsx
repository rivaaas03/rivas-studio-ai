"use client";

import React, { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { ExportFormat, PhotoAsset } from "@/types/editor";
import { PrecisionSlider } from "./PrecisionSlider";

interface ExportModalProps {
  open: boolean;
  photo: PhotoAsset | null;
  exporting: boolean;
  onClose: () => void;
  onConfirm: (format: ExportFormat, quality: number, maxEdge?: number) => void;
}

type ExportPresetId = "web" | "client" | "master" | "custom";

const EXPORT_PRESETS: {
  id: Exclude<ExportPresetId, "custom">;
  label: string;
  meta: string;
  format: ExportFormat;
  quality: number;
  maxEdge: number;
}[] = [
  {
    id: "web",
    label: "Web / Reel (sRGB)",
    meta: "JPG · 86% · 1920 px",
    format: "image/jpeg",
    quality: 86,
    maxEdge: 1920,
  },
  {
    id: "client",
    label: "Entrega Cliente",
    meta: "JPG · 95% · Original",
    format: "image/jpeg",
    quality: 95,
    maxEdge: 0,
  },
  {
    id: "master",
    label: "Master (PNG)",
    meta: "PNG · Sin pérdida · Original",
    format: "image/png",
    quality: 100,
    maxEdge: 0,
  },
];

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
  const [presetId, setPresetId] = useState<ExportPresetId>("client");
  const [format, setFormat] = useState<ExportFormat>("image/jpeg");
  const [quality, setQuality] = useState(95);
  const [maxEdge, setMaxEdge] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !exporting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, exporting, onClose]);

  if (!open || !photo) return null;

  const applyPreset = (p: (typeof EXPORT_PRESETS)[number]) => {
    setPresetId(p.id);
    setFormat(p.format);
    setQuality(p.quality);
    setMaxEdge(p.maxEdge);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Exportar fotografía"
        className="w-full max-w-sm rounded-[15px] border border-white/[0.06] bg-[#1a1a1a] shadow-[0_2px_2px_rgba(0,0,0,0.05)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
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
          {/* Quick Export Presets */}
          <div>
            <span className="mb-2 block font-mono text-[10px] uppercase tracking-[0.06em] text-[#71717a]">
              Perfiles rápidos
            </span>
            <div className="space-y-1.5">
              {EXPORT_PRESETS.map((p) => {
                const active = presetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    id={`export-preset-${p.id}`}
                    onClick={() => applyPreset(p)}
                    className={`flex w-full items-center justify-between rounded-[7.5px] border px-3 py-2 text-left transition-colors ${
                      active
                        ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/12 text-[#f4f4f5]"
                        : "border-white/[0.06] bg-[#121212] text-[#d4d4d8] hover:border-white/[0.2] hover:text-[#f4f4f5]"
                    }`}
                  >
                    <span className="text-[12px] font-medium tracking-[-0.005em]">
                      {p.label}
                    </span>
                    <span className="font-mono text-[10px] tracking-[-0.006em] text-[#71717a]">
                      {p.meta}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-white/[0.06] pt-3">
            <span className="mb-2 block font-mono text-[10px] uppercase tracking-[0.06em] text-[#71717a]">
              Opciones avanzadas
            </span>
            <div className="space-y-3">
              <div>
                <span className="mb-1.5 block text-[11px] font-normal text-[#a1a1aa]">
                  Formato
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {FORMAT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setPresetId("custom");
                        setFormat(opt.value);
                      }}
                      className={`rounded-[7.5px] border px-2 py-1.5 font-mono text-[11px] font-normal tracking-[-0.006em] transition-colors ${
                        format === opt.value
                          ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/14 text-[#f4f4f5]"
                          : "border-white/[0.06] bg-[#121212] text-[#a1a1aa] hover:border-white/[0.2] hover:text-[#f4f4f5]"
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
                  defaultValue={95}
                  suffix="%"
                  onChange={(v) => {
                    setPresetId("custom");
                    setQuality(v);
                  }}
                />
              )}

              <div>
                <span className="mb-1.5 block text-[11px] font-normal text-[#a1a1aa]">
                  Resolución
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { label: "Original", value: 0 },
                    { label: "2048 px", value: 2048 },
                    { label: "1920 px", value: 1920 },
                  ].map((res) => (
                    <button
                      key={res.value}
                      type="button"
                      onClick={() => {
                        setPresetId("custom");
                        setMaxEdge(res.value);
                      }}
                      className={`rounded-[7.5px] border px-2 py-1.5 font-mono text-[10.5px] font-normal transition-colors ${
                        maxEdge === res.value
                          ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/14 text-[#f4f4f5]"
                          : "border-white/[0.06] bg-[#121212] text-[#a1a1aa] hover:border-white/[0.2] hover:text-[#f4f4f5]"
                      }`}
                    >
                      {res.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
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
            disabled={exporting}
            onClick={() => onConfirm(format, quality / 100, maxEdge)}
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
