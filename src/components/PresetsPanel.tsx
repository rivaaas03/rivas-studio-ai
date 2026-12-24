"use client";

import React, { useState } from "react";
import { Bookmark, ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { StudioPreset } from "@/types/editor";

interface PresetsPanelProps {
  presets: StudioPreset[];
  activePresetId: string | null;
  onApplyPreset: (preset: StudioPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (presetId: string) => void;
}

export function PresetsPanel({
  presets,
  activePresetId,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
}: PresetsPanelProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftName, setDraftName] = useState("");

  const commitSave = () => {
    const clean = draftName.trim();
    if (!clean) return;
    onSavePreset(clean);
    setDraftName("");
    setSaving(false);
  };

  return (
    <section className="border-b border-[#1f1f23]">
      <div className="flex h-7 items-center justify-between bg-[#151518] px-2.5">
        <button
          type="button"
          id="toggle-section-presets"
          onClick={() => setOpen((o) => !o)}
          className="flex flex-1 items-center gap-1.5 text-left"
        >
          {open ? (
            <ChevronDown className="h-3 w-3 text-[#7c7c85]" />
          ) : (
            <ChevronRight className="h-3 w-3 text-[#7c7c85]" />
          )}
          <Bookmark className="h-3 w-3 text-[#8e8b84]" />
          <span className="text-[10px] font-semibold tracking-[0.08em] text-[#d4d4da] uppercase">
            Presets
          </span>
        </button>
        <button
          type="button"
          id="btn-new-preset"
          onClick={() => {
            setOpen(true);
            setSaving((s) => !s);
          }}
          title="Guardar ajustes actuales como preset reutilizable"
          className="flex h-5 items-center gap-1 rounded-[2px] px-1.5 text-[9.5px] text-[#9a9aa2] transition-colors hover:bg-[#222226] hover:text-[#c6a87c]"
        >
          <Plus className="h-2.5 w-2.5" />
          <span>Guardar</span>
        </button>
      </div>

      {open && (
        <div className="space-y-1.5 border-t border-[#1f1f23] bg-[#111113] px-2.5 py-2">
          {saving && (
            <div className="flex items-center gap-1 pb-1">
              <input
                autoFocus
                type="text"
                value={draftName}
                maxLength={32}
                placeholder="Nombre del preset…"
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitSave();
                  if (e.key === "Escape") {
                    setSaving(false);
                    setDraftName("");
                  }
                }}
                className="h-6 flex-1 rounded-[2px] border border-[#c6a87c]/60 bg-[#0b0b0d] px-2 text-[10.5px] text-[#efece6] outline-none placeholder:text-[#5c5c64]"
              />
              <button
                type="button"
                onClick={commitSave}
                disabled={!draftName.trim()}
                className="h-6 rounded-[2px] bg-[#c6a87c] px-2 text-[10px] font-semibold text-[#0b0b0d] hover:bg-[#d6be99] disabled:opacity-40"
              >
                OK
              </button>
            </div>
          )}

          <div className="divide-y divide-[#1b1b1f]">
            {presets.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <div
                  key={preset.id}
                  className={`group flex items-center justify-between gap-2 px-1.5 py-1 transition-colors ${
                    active
                      ? "bg-[#1d1c19] text-[#efece6]"
                      : "text-[#a6a6ae] hover:bg-[#17171a] hover:text-[#efece6]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                  >
                    <span className="truncate text-[10.5px]">
                      {preset.name}
                    </span>
                    <span className="shrink-0 font-mono text-[8.5px] tracking-[0.06em] uppercase text-[#66666e]">
                      {preset.category}
                    </span>
                  </button>
                  {!preset.builtIn && (
                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      title={`Eliminar preset ${preset.name}`}
                      aria-label={`Eliminar preset ${preset.name}`}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] text-[#66666e] opacity-0 transition-opacity hover:text-[#e57373] group-hover:opacity-100"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
