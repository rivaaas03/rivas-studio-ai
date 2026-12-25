"use client";

import React, { useEffect, useState } from "react";
import { ClipboardCopy, ClipboardPaste, X } from "lucide-react";
import { AdjustmentBlockSelection } from "@/types/editor";

interface PasteAdjustmentsModalProps {
  open: boolean;
  mode: "copy" | "paste";
  sourceName: string;
  targetLabel: string;
  initialBlocks: AdjustmentBlockSelection;
  onClose: () => void;
  onConfirm: (blocks: AdjustmentBlockSelection) => void;
}

const BLOCK_ITEMS: {
  key: keyof AdjustmentBlockSelection;
  label: string;
  detail: string;
}[] = [
  {
    key: "develop",
    label: "Revelado",
    detail: "Balance, Tono (EV, Blancos/Negros) e Intensidad/Saturación.",
  },
  {
    key: "curves",
    label: "Curvas",
    detail: "Luma, RGB y canales R, G, B.",
  },
  {
    key: "colorWheels",
    label: "Ruedas Primarias",
    detail: "Lift, Gamma, Gain y Offset (4-Way).",
  },
  {
    key: "hueCurves",
    label: "Curvas Vectoriales",
    detail: "Hue vs Hue, Hue vs Sat y Hue vs Lum.",
  },
  {
    key: "colorEditor",
    label: "Color Editor (HSL)",
    detail: "Rangos cromáticos y modo Tono de Piel.",
  },
  {
    key: "detailEffects",
    label: "Detalle y Grano",
    detail: "Textura, Claridad, Viñeta y Grano fílmico.",
  },
  {
    key: "zones",
    label: "Máscaras e IA por zonas",
    detail: "Piel, ojos, ropa y fondo (excluido por defecto).",
  },
];

export function PasteAdjustmentsModal({
  open,
  mode,
  sourceName,
  targetLabel,
  initialBlocks,
  onClose,
  onConfirm,
}: PasteAdjustmentsModalProps) {
  const [blocks, setBlocks] = useState<AdjustmentBlockSelection>(initialBlocks);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const anySelected = Object.values(blocks).some(Boolean);
  const isCopy = mode === "copy";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isCopy ? "Copiar ajustes" : "Pegar ajustes"}
        className="w-full max-w-sm rounded-[15px] border border-white/[0.06] bg-[#1a1a1a] shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
          <div>
            <h2 className="text-[14px] font-medium tracking-[-0.015em] text-[#f4f4f5]">
              {isCopy ? "Copiar ajustes" : "Pegar ajustes"}
            </h2>
            <p className="font-mono text-[11px] font-normal tracking-[-0.006em] text-[#71717a]">
              {isCopy ? sourceName : `${sourceName} → ${targetLabel}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-7 w-7 items-center justify-center rounded-[7.5px] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {BLOCK_ITEMS.map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-start gap-2.5 px-4 py-2.5 hover:bg-white/[0.03]"
            >
              <input
                type="checkbox"
                checked={blocks[item.key]}
                onChange={(e) =>
                  setBlocks((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
                className="mt-0.5 accent-[#fc5f2b]"
              />
              <div className="min-w-0">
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

        <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-3">
          <span className="font-mono text-[10px] text-[#52525b]">
            {isCopy ? "Ctrl/Cmd+Shift+C" : "Ctrl/Cmd+Shift+V"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/[0.06] bg-transparent px-3 py-1.5 text-[12px] font-normal text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
            >
              Cancelar
            </button>
            <button
              type="button"
              id={isCopy ? "btn-confirm-copy-adj" : "btn-confirm-paste-adj"}
              disabled={!anySelected}
              onClick={() => onConfirm(blocks)}
              className="flex items-center gap-1.5 rounded-full bg-[#fc5f2b] px-4 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#ff7142] disabled:opacity-45"
            >
              {isCopy ? (
                <ClipboardCopy className="h-3 w-3" />
              ) : (
                <ClipboardPaste className="h-3 w-3" />
              )}
              <span>{isCopy ? "Copiar" : "Pegar"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
