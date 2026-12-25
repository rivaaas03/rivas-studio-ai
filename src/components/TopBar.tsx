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
  LayoutGrid,
  MoreHorizontal,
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

export const TopBar = React.memo(function TopBar({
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  useEffect(() => {
    if (!jsonMenuOpen && !mobileMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (jsonMenuOpen && menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setJsonMenuOpen(false);
      }
      if (
        mobileMenuOpen &&
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(e.target as Node)
      ) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [jsonMenuOpen, mobileMenuOpen]);

  const commitName = () => {
    const clean = draft.trim() || "Rivas Studio AI";
    setDraft(clean);
    setEditing(false);
    if (clean !== projectName) {
      onRenameProject(clean);
    }
  };

  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#111113] px-2.5 select-none md:gap-3 md:px-3">
      {/* Left: Brand mark + discreet Inicio link + editable project title */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 md:flex-none md:gap-2">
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

        <Link
          href="/library"
          id="link-top-library"
          title="Abrir Galería de sesión y revisión IA"
          className="studio-press inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[7.5px] px-2 text-[12px] font-normal tracking-[-0.005em] text-[#a1a1aa] hover:bg-[#18181b] hover:text-[#f4f4f5]"
        >
          <LayoutGrid className="h-3 w-3" />
          <span className="hidden sm:inline">Galería</span>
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
            id="autosave-indicator"
            title={
              saveStatus === "saving"
                ? "Guardando sesión en localStorage…"
                : saveStatus === "warning"
                  ? "Espacio de almacenamiento limitado — usa Exportar JSON"
                  : "Sesión guardada localmente"
            }
            className="hidden shrink-0 items-center gap-1 font-mono text-[10px] font-normal tracking-[-0.006em] text-[#71717a] sm:inline-flex"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                saveStatus === "saving"
                  ? "animate-pulse bg-[#fc5f2b]"
                  : saveStatus === "warning"
                    ? "bg-[#ef4444]"
                    : "bg-[#3fa174]/85"
              }`}
            />
            <span>
              {saveStatus === "saving"
                ? "Guardando…"
                : saveStatus === "warning"
                  ? "Límite local"
                  : "Guardado"}
            </span>
          </span>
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

      {/* Right: Desktop actions (Import, Sync, JSON) + Mobile 3-dots menu + Sunrise Coral Export CTA */}
      <div className="flex shrink-0 items-center gap-1.5">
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

        {/* Desktop/Tablet secondary buttons (>= md) */}
        <button
          type="button"
          id="btn-import-photos"
          onClick={() => photoInputRef.current?.click()}
          className="studio-press hidden h-7 items-center gap-1.5 rounded-[7.5px] border border-white/[0.08] bg-[#18181b] px-2.5 text-[12px] font-normal tracking-[-0.005em] text-[#e4e4e7] hover:border-white/[0.2] hover:text-white md:flex"
        >
          <ImagePlus className="h-3 w-3 text-[#a1a1aa]" />
          <span>Importar</span>
        </button>

        <button
          type="button"
          id="btn-sync-session"
          disabled={photoCount < 2 || !hasActivePhoto}
          onClick={onOpenSync}
          title="Copiar ajustes de la foto activa al resto de la sesión"
          className="hidden h-7 items-center gap-1.5 rounded-[7.5px] border border-white/[0.08] bg-[#18181b] px-2.5 text-[12px] font-normal tracking-[-0.005em] text-[#e4e4e7] transition-colors hover:border-white/[0.2] disabled:opacity-35 md:flex"
        >
          <RefreshCw className="h-3 w-3 text-[#a1a1aa]" />
          <span className="hidden lg:inline">Sincronizar</span>
          <span className="lg:hidden">Sync</span>
        </button>

        {/* JSON Sidecar dropdown (>= md) */}
        <div className="relative hidden md:block" ref={menuRef}>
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

        {/* Mobile 3-dots actions menu (< md) */}
        <div className="relative md:hidden" ref={mobileMenuRef}>
          <button
            type="button"
            id="btn-mobile-menu"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label="Más acciones"
            title="Más acciones"
            className="studio-press flex h-7 w-7 items-center justify-center rounded-[7.5px] border border-white/[0.08] bg-[#18181b] text-[#e4e4e7] hover:border-white/[0.2]"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>

          {mobileMenuOpen && (
            <div className="absolute right-0 top-9 z-50 w-60 rounded-[15px] border border-white/[0.08] bg-[#18181b] p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.55)]">
              <div className="px-2 pb-1 pt-0.5 font-mono text-[10px] uppercase tracking-[0.04em] text-[#71717a]">
                Vista
              </div>
              <div className="mb-1.5 grid grid-cols-3 gap-1 px-1">
                {(
                  [
                    { id: "split", label: "Dividido", icon: SplitSquareHorizontal },
                    { id: "side-by-side", label: "Lado", icon: Columns2 },
                    { id: "result", label: "Final", icon: Square },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = viewMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onViewModeChange(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex flex-col items-center gap-0.5 rounded-[7.5px] border px-1.5 py-1.5 text-[10px] transition-colors ${
                        active
                          ? "border-[#fc5f2b]/50 bg-[#fc5f2b]/14 text-[#fc5f2b]"
                          : "border-white/[0.08] bg-[#111113] text-[#a1a1aa]"
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="my-1 h-[1px] bg-white/[0.08]" />

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  photoInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2 rounded-[7.5px] px-2.5 py-2 text-left text-[12px] tracking-[-0.005em] text-[#e4e4e7] hover:bg-white/[0.06]"
              >
                <ImagePlus className="h-3.5 w-3.5 text-[#a1a1aa]" />
                Importar fotos
              </button>
              <button
                type="button"
                disabled={photoCount < 2 || !hasActivePhoto}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSync();
                }}
                className="flex w-full items-center gap-2 rounded-[7.5px] px-2.5 py-2 text-left text-[12px] tracking-[-0.005em] text-[#e4e4e7] hover:bg-white/[0.06] disabled:opacity-35"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#a1a1aa]" />
                Sincronizar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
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
                  setMobileMenuOpen(false);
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
                  setMobileMenuOpen(false);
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
          className="studio-press flex h-7 items-center gap-1.5 rounded-full bg-[#fc5f2b] px-3 text-[11.5px] font-medium tracking-[-0.005em] text-white transition-colors hover:bg-[#ff7142] disabled:opacity-35 md:px-3.5 md:text-[12px]"
        >
          <Download className="h-3 w-3" />
          <span>Exportar</span>
        </button>
      </div>
    </header>
  );
});
