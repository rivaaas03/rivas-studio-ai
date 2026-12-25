"use client";

import React, { useState } from "react";
import { Bookmark, ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { StudioPreset } from "@/types/editor";

interface PresetsPanelProps {
  presets: StudioPreset[];
  activePresetId: string | null;
  onApplyPreset: (preset: StudioPreset) => void;
  onHoverPreset?: (preset: StudioPreset | null) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (presetId: string) => void;
}

export const PresetsPanel = React.memo(function PresetsPanel({
  presets,
  activePresetId,
  onApplyPreset,
  onHoverPreset,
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
    <section
      className="border-b border-white/[0.06]"
      onMouseLeave={() => onHoverPreset?.(null)}
    >
      <div className="flex h-8 items-center justify-between bg-[#1a1a1a] px-2.5">
        <button
          type="button"
          id="toggle-section-presets"
          onClick={() => {
            if (open) onHoverPreset?.(null);
            setOpen((o) => !o);
          }}
          className="flex flex-1 items-center gap-1.5 text-left"
        >
          {open ? (
            <ChevronDown className="h-3 w-3 text-[#71717a]" />
          ) : (
            <ChevronRight className="h-3 w-3 text-[#71717a]" />
          )}
          <Bookmark className="h-3 w-3 text-[#71717a]" />
          <span className="text-[11px] font-medium tracking-[0.02em] text-[#e4e4e7]">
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
          className="flex h-5 items-center gap-1 rounded-[7.5px] px-1.5 text-[10.5px] text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#fc5f2b]"
        >
          <Plus className="h-2.5 w-2.5" />
          <span>Guardar</span>
        </button>
      </div>

      {open && (
        <div className="space-y-1.5 border-t border-white/[0.06] bg-[#121212] px-2.5 py-2">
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
                className="h-7 flex-1 rounded-[7.5px] border border-[#fc5f2b]/60 bg-[#1a1a1a] px-2 text-[11.5px] text-[#f4f4f5] outline-none placeholder:text-[#71717a]"
              />
              <button
                type="button"
                onClick={commitSave}
                disabled={!draftName.trim()}
                className="h-7 rounded-full bg-[#fc5f2b] px-3 text-[11px] font-medium text-white hover:bg-[#ff7142] disabled:opacity-40"
              >
                OK
              </button>
            </div>
          )}

          <div
            className="divide-y divide-white/[0.06]"
            onMouseLeave={() => onHoverPreset?.(null)}
          >
            {presets.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <div
                  key={preset.id}
                  onMouseEnter={() => onHoverPreset?.(preset)}
                  onMouseLeave={() => onHoverPreset?.(null)}
                  className={`group flex items-center justify-between gap-2 px-1.5 py-1.5 transition-colors ${
                    active
                      ? "bg-[#1a1a1a] text-[#f4f4f5]"
                      : "text-[#a1a1aa] hover:bg-[#1a1a1a]/70 hover:text-[#f4f4f5]"
                  }`}
                >
                  <button
                    type="button"
                    onFocus={() => onHoverPreset?.(preset)}
                    onBlur={() => onHoverPreset?.(null)}
                    onClick={() => {
                      onHoverPreset?.(null);
                      onApplyPreset(preset);
                    }}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate text-[11.5px] tracking-[-0.005em]">
                      {active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#fc5f2b]" />}
                      <span className="truncate">{preset.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] font-normal tracking-[-0.006em] text-[#71717a]">
                      {preset.category}
                    </span>
                  </button>
                  {!preset.builtIn && (
                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      title={`Eliminar preset ${preset.name}`}
                      aria-label={`Eliminar preset ${preset.name}`}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[7.5px] text-[#71717a] opacity-0 transition-opacity hover:text-[#fc5f2b] group-hover:opacity-100"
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
});
