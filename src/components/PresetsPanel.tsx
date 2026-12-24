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
    <section className="overflow-hidden rounded border border-[#272521] bg-[#17171b]">
      <div className="flex items-center justify-between border-b border-[#272521] bg-[#1b1b1f] px-2.5 py-1.5">
        <button
          type="button"
          id="toggle-section-presets"
          onClick={() => setOpen((o) => !o)}
          className="flex flex-1 items-center gap-1.5 text-left"
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-[#8e8b84]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-[#8e8b84]" />
          )}
          <Bookmark className="h-3 w-3 text-[#c6a87c]" />
          <span className="text-[11px] font-semibold tracking-[0.04em] text-[#efece6] uppercase">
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
          className="flex h-5 items-center gap-1 rounded px-1.5 text-[10px] text-[#c6a87c] hover:bg-[#26262d]"
        >
          <Plus className="h-3 w-3" />
          <span>Guardar</span>
        </button>
      </div>

      {open && (
        <div className="space-y-2 p-2.5">
          {saving && (
            <div className="flex items-center gap-1.5">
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
                className="h-7 flex-1 rounded-[2px] border border-[#c6a87c]/60 bg-[#0a0a0b] px-2 text-[11px] text-[#efece6] outline-none placeholder:text-[#6f6f7a]"
              />
              <button
                type="button"
                onClick={commitSave}
                disabled={!draftName.trim()}
                className="h-7 rounded-[2px] bg-[#c6a87c] px-2.5 text-[10.5px] font-semibold text-[#0a0a0b] hover:bg-[#d6be99] disabled:opacity-40"
              >
                OK
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-1">
            {presets.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <div
                  key={preset.id}
                  className={`group flex items-center justify-between gap-2 rounded-[2px] border px-2 py-1.5 transition-colors ${
                    active
                      ? "border-[#c6a87c]/70 bg-[#c6a87c]/12 text-[#efece6]"
                      : "border-[#272521] bg-[#141416] text-[#c8c8d2] hover:border-[#3c3934] hover:bg-[#1b1b1f]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                  >
                    <span className="truncate text-[11px] font-medium">
                      {preset.name}
                    </span>
                    <span className="shrink-0 font-mono text-[9px] uppercase text-[#8e8b84]">
                      {preset.category}
                    </span>
                  </button>
                  {!preset.builtIn && (
                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      title={`Eliminar preset ${preset.name}`}
                      aria-label={`Eliminar preset ${preset.name}`}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#6f6f7a] opacity-0 transition-opacity hover:bg-[#3a2020] hover:text-[#e57373] group-hover:opacity-100"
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
