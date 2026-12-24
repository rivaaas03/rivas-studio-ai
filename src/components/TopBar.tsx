"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Aperture,
  Columns2,
  Download,
  FileJson,
  Home,
  ImagePlus,
  Pencil,
  RefreshCw,
  RotateCcw,
  SplitSquareHorizontal,
  Square,
  Upload,
} from "lucide-react";
import { ViewMode } from "@/types/editor";

interface TopBarProps {
  projectName: string;
  saveStatus: "saved" | "saving" | "warning" | "idle";
  viewMode: ViewMode;
  photoCount: number;
  hasActivePhoto: boolean;
  onRenameProject: (name: string) => void;
  onImportPhotos: (files: FileList) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onOpenSync: () => void;
  onOpenExport: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onResetSamples: () => void;
}

export function TopBar({
  projectName,
  saveStatus,
  viewMode,
  photoCount,
  hasActivePhoto,
  onRenameProject,
  onImportPhotos,
  onViewModeChange,
  onOpenSync,
  onOpenExport,
  onExportJson,
  onImportJson,
  onResetSamples,
}: TopBarProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(projectName);
  const [jsonMenuOpen, setJsonMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  useEffect(() => {
    if (!jsonMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setJsonMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [jsonMenuOpen]);

  const commitName = () => {
    const clean = draft.trim() || "Rivas Studio AI";
    setDraft(clean);
    setEditing(false);
    if (clean !== projectName) {
      onRenameProject(clean);
    }
  };

  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#111113] px-3 select-none">
      {/* Left: Brand mark + discreet Inicio link + editable project title */}
      <div className="flex min-w-0 items-center gap-2">
        <Link
          href="/"
          id="btn-go-home"
          title="Volver a la pantalla de inicio"
          aria-label="Volver a la pantalla de inicio"
          className="studio-press flex h-7 w-7 shrink-0 items-center justify-center rounded-[7.5px] border border-white/[0.08] bg-[#18181b] text-[#f4f4f5] hover:border-[#fc5f2b]/60 hover:text-[#fc5f2b]"
        >
          <Aperture className="h-3.5 w-3.5" />
        </Link>

        <Link
          href="/"
          id="link-top-inicio"
          title="Ir al Inicio"
          className="studio-press hidden h-7 items-center gap-1.5 rounded-[7.5px] px-2 text-[12px] font-normal tracking-[-0.005em] text-[#a1a1aa] hover:bg-[#18181b] hover:text-[#f4f4f5] sm:inline-flex"
        >
          <Home className="h-3 w-3" />
          <span>Inicio</span>
        </Link>

        <div className="hidden h-4 w-[1px] bg-white/[0.08] sm:block" />

        <div className="flex min-w-0 items-center gap-1.5">
          {editing ? (
            <input
              ref={inputRef}
              id="project-name-input"
              type="text"
              value={draft}
              maxLength={48}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName();
                if (e.key === "Escape") {
                  setDraft(projectName);
                  setEditing(false);
                }
              }}
              className="h-7 w-48 rounded-[7.5px] border border-[#fc5f2b]/70 bg-[#18181b] px-2 text-[13px] font-medium tracking-[-0.015em] text-[#f4f4f5] outline-none"
            />
          ) : (
            <button
              type="button"
              id="project-name-button"
              onClick={() => {
                setDraft(projectName);
                setEditing(true);
              }}
              title="Haz clic para editar el nombre del proyecto"
              className="group flex min-w-0 items-center gap-1.5 rounded-[7.5px] px-2 py-0.5 text-left transition-colors hover:bg-[#18181b]"
            >
              <h1 className="truncate text-[13px] font-medium tracking-[-0.015em] text-[#f4f4f5]">
                {projectName}
              </h1>
              <Pencil className="h-2.5 w-2.5 shrink-0 text-[#71717a] opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          )}

          <span
            title={
              saveStatus === "saving"
                ? "Guardando sesión en localStorage…"
                : saveStatus === "warning"
                  ? "Espacio de almacenamiento limitado — usa Exportar JSON"
                  : "Sesión guardada localmente"
            }
            className={`hidden h-1.5 w-1.5 shrink-0 rounded-full sm:inline-block ${
              saveStatus === "saving"
                ? "bg-[#fc5f2b]"
                : saveStatus === "warning"
                  ? "bg-[#ef4444]"
                  : "bg-[#3fa174]/85"
            }`}
          />
        </div>
      </div>

      {/* Center: Contained subtle view switcher (mirrored in canvas pill) */}
      <div
        role="group"
        aria-label="Modo de visualización"
        className="hidden items-center gap-0.5 rounded-[15px] border border-white/[0.08] bg-[#18181b] p-0.5 shadow-[0_2px_2px_rgba(0,0,0,0.05)] md:flex"
      >
        {(
          [
            { id: "split", label: "Dividido", icon: SplitSquareHorizontal },
            { id: "side-by-side", label: "Lado a lado", icon: Columns2 },
            { id: "result", label: "Resultado", icon: Square },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = viewMode === item.id;
          return (
            <button
              key={item.id}
              id={`btn-view-${item.id}`}
              type="button"
              onClick={() => onViewModeChange(item.id)}
              title={item.label}
              className={`flex h-6 items-center gap-1.5 rounded-[11px] px-2.5 text-[11.5px] font-normal tracking-[-0.005em] transition-colors ${
                active
                  ? "bg-white/[0.08] text-[#f4f4f5]"
                  : "text-[#71717a] hover:text-[#f4f4f5]"
              }`}
            >
              <Icon className={`h-3 w-3 ${active ? "text-[#fc5f2b]" : ""}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Right: Import, Sync, JSON sidecar, Sunrise Coral Export CTA */}
      <div className="flex items-center gap-1.5">
        <input
          ref={photoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onImportPhotos(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <button
          type="button"
          id="btn-import-photos"
          onClick={() => photoInputRef.current?.click()}
          className="studio-press flex h-7 items-center gap-1.5 rounded-[7.5px] border border-white/[0.08] bg-[#18181b] px-2.5 text-[12px] font-normal tracking-[-0.005em] text-[#e4e4e7] hover:border-white/[0.2] hover:text-white"
        >
          <ImagePlus className="h-3 w-3 text-[#a1a1aa]" />
          <span className="hidden sm:inline">Importar</span>
        </button>

        <button
          type="button"
          id="btn-sync-session"
          disabled={photoCount < 2 || !hasActivePhoto}
          onClick={onOpenSync}
          title="Copiar ajustes de la foto activa al resto de la sesión"
          className="flex h-7 items-center gap-1.5 rounded-[7.5px] border border-white/[0.08] bg-[#18181b] px-2.5 text-[12px] font-normal tracking-[-0.005em] text-[#e4e4e7] transition-colors hover:border-white/[0.2] disabled:opacity-35"
        >
          <RefreshCw className="h-3 w-3 text-[#a1a1aa]" />
          <span className="hidden lg:inline">Sincronizar</span>
          <span className="lg:hidden">Sync</span>
        </button>

        {/* JSON Sidecar dropdown */}
        <div className="relative" ref={menuRef}>
          <input
            ref={jsonInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportJson(file);
                e.target.value = "";
              }
            }}
          />
          <button
            type="button"
            id="btn-json-menu"
            onClick={() => setJsonMenuOpen((o) => !o)}
            title="Importar o exportar proyecto JSON (sidecar)"
            className="flex h-7 items-center gap-1 rounded-[7.5px] border border-white/[0.08] bg-[#18181b] px-2 text-[11px] font-mono font-normal tracking-[-0.006em] text-[#a1a1aa] transition-colors hover:border-white/[0.2] hover:text-[#f4f4f5]"
          >
            <FileJson className="h-3 w-3" />
            <span className="hidden xl:inline">JSON</span>
          </button>

          {jsonMenuOpen && (
            <div className="absolute right-0 top-9 z-40 w-56 rounded-[15px] border border-white/[0.08] bg-[#18181b] p-1.5 shadow-[0_2px_2px_rgba(0,0,0,0.05)]">
              <button
                type="button"
                onClick={() => {
                  setJsonMenuOpen(false);
                  onExportJson();
                }}
                className="flex w-full items-center gap-2 rounded-[7.5px] px-2.5 py-2 text-left text-[12px] tracking-[-0.005em] text-[#e4e4e7] hover:bg-white/[0.06]"
              >
                <Download className="h-3.5 w-3.5 text-[#a1a1aa]" />
                Exportar proyecto (.json)
              </button>
              <button
                type="button"
                onClick={() => {
                  setJsonMenuOpen(false);
                  jsonInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2 rounded-[7.5px] px-2.5 py-2 text-left text-[12px] tracking-[-0.005em] text-[#e4e4e7] hover:bg-white/[0.06]"
              >
                <Upload className="h-3.5 w-3.5 text-[#a1a1aa]" />
                Importar proyecto (.json)
              </button>
              <div className="my-1 h-[1px] bg-white/[0.08]" />
              <button
                type="button"
                onClick={() => {
                  setJsonMenuOpen(false);
                  onResetSamples();
                }}
                className="flex w-full items-center gap-2 rounded-[7.5px] px-2.5 py-2 text-left text-[12px] tracking-[-0.005em] text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#fc5f2b]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restaurar sesión de prueba
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          id="btn-export-photo"
          disabled={!hasActivePhoto}
          onClick={onOpenExport}
          className="studio-press flex h-7 items-center gap-1.5 rounded-full bg-[#fc5f2b] px-3.5 text-[12px] font-medium tracking-[-0.005em] text-white transition-colors hover:bg-[#ff7142] disabled:opacity-35"
        >
          <Download className="h-3 w-3" />
          <span>Exportar</span>
        </button>
      </div>
    </header>
  );
}
