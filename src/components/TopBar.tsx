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
    <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[#efece6]/[0.14] bg-[#141416] px-3 select-none">
      {/* Left: Brand mark + discreet Inicio link + editable project title */}
      <div className="flex min-w-0 items-center gap-2">
        <Link
          href="/"
          id="btn-go-home"
          title="Volver a la pantalla de inicio"
          aria-label="Volver a la pantalla de inicio"
          className="studio-press flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-[#c6a87c]/35 bg-[#0a0a0b] text-[#c6a87c] hover:border-[#c6a87c] hover:bg-[#c6a87c]/[0.12]"
        >
          <Aperture className="h-3.5 w-3.5" />
        </Link>

        <Link
          href="/"
          id="link-top-inicio"
          title="Ir al Inicio"
          className="studio-press hidden h-6 items-center gap-1 rounded-[2px] border border-[#efece6]/[0.12] bg-[#1b1b1f] px-2 text-[10.5px] font-medium text-[#a6a299] hover:border-[#c6a87c]/50 hover:text-[#efece6] sm:inline-flex"
        >
          <Home className="h-2.5 w-2.5" />
          <span>Inicio</span>
        </Link>

        <div className="hidden h-4 w-[1px] bg-[#efece6]/[0.12] sm:block" />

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
              className="h-6 w-44 rounded-[2px] border border-[#c6a87c]/80 bg-[#0a0a0b] px-1.5 text-[13px] font-semibold tracking-[-0.01em] text-[#efece6] outline-none"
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
              className="group flex min-w-0 items-center gap-1.5 rounded-[2px] px-1.5 py-0.5 text-left transition-colors hover:bg-[#1b1b1f]"
            >
              <h1 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[#efece6]">
                {projectName}
                <span className="text-[#c6a87c]">.</span>
              </h1>
              <Pencil className="h-2.5 w-2.5 shrink-0 text-[#8e8b84] opacity-0 transition-opacity group-hover:opacity-100" />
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
                ? "bg-[#c6a87c]"
                : saveStatus === "warning"
                  ? "bg-[#e06363]"
                  : "bg-[#3fa174]"
            }`}
          />
          <span className="hidden font-mono text-[10px] tracking-[0.04em] text-[#8e8b84] uppercase lg:inline">
            {saveStatus === "saving"
              ? "Guardando"
              : saveStatus === "warning"
                ? "Cuota"
                : "Sidecar"}
          </span>
        </div>

        <div className="mx-1 hidden h-4 w-[1px] bg-[#efece6]/[0.14] md:block" />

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
          className="studio-press flex h-7 items-center gap-1.5 rounded-[2px] border border-[#efece6]/[0.14] bg-[#1b1b1f] px-2.5 text-[11px] font-medium text-[#efece6] hover:border-[#c6a87c]/55 hover:bg-[#222228]"
        >
          <ImagePlus className="h-3.5 w-3.5 text-[#c6a87c]" />
          <span className="hidden sm:inline">Importar</span>
        </button>
      </div>

      {/* Center: View mode segmented control */}
      <div
        role="group"
        aria-label="Modo de visualización"
        className="flex items-center rounded border border-[#272521] bg-[#0a0a0b] p-0.5"
      >
        {(
          [
            {
              id: "split",
              label: "Dividido",
              icon: SplitSquareHorizontal,
            },
            {
              id: "side-by-side",
              label: "Lado a lado",
              icon: Columns2,
            },
            {
              id: "result",
              label: "Resultado",
              icon: Square,
            },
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
              className={`flex h-6 items-center gap-1.5 rounded-[3px] px-2 text-[11px] font-medium transition-colors ${
                active
                  ? "bg-[#1b1b1f] text-[#efece6] shadow-sm ring-1 ring-[#3c3934]"
                  : "text-[#8e8b84] hover:text-[#efece6]"
              }`}
            >
              <Icon className="h-3 w-3" />
              <span className="hidden md:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Right: Sync batch, JSON sidecar menu, Export */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          id="btn-sync-session"
          disabled={photoCount < 2 || !hasActivePhoto}
          onClick={onOpenSync}
          title="Copiar ajustes de la foto activa al resto de la sesión"
          className="flex h-7 items-center gap-1.5 rounded border border-[#272521] bg-[#1b1b1f] px-2.5 text-[11px] font-medium text-[#d4d4dc] transition-colors hover:border-[#3c3934] hover:bg-[#222228] hover:text-[#efece6] disabled:opacity-40"
        >
          <RefreshCw className="h-3 w-3 text-[#c6a87c]" />
          <span className="hidden lg:inline">Sincronizar sesión</span>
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
            className="flex h-7 items-center gap-1 rounded border border-[#272521] bg-[#1b1b1f] px-2 text-[11px] font-medium text-[#b4b4be] transition-colors hover:border-[#3c3934] hover:bg-[#222228] hover:text-[#efece6]"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">JSON</span>
          </button>

          {jsonMenuOpen && (
            <div className="absolute right-0 top-8 z-40 w-52 rounded border border-[#272521] bg-[#141416] p-1 shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  setJsonMenuOpen(false);
                  onExportJson();
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[11px] text-[#d4d4dc] hover:bg-[#1b1b1f] hover:text-[#efece6]"
              >
                <Download className="h-3.5 w-3.5 text-[#8e8b84]" />
                Exportar proyecto (.json)
              </button>
              <button
                type="button"
                onClick={() => {
                  setJsonMenuOpen(false);
                  jsonInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[11px] text-[#d4d4dc] hover:bg-[#1b1b1f] hover:text-[#efece6]"
              >
                <Upload className="h-3.5 w-3.5 text-[#8e8b84]" />
                Importar proyecto (.json)
              </button>
              <div className="my-1 h-[1px] bg-[#272521]" />
              <button
                type="button"
                onClick={() => {
                  setJsonMenuOpen(false);
                  onResetSamples();
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[11px] text-[#b4b4be] hover:bg-[#1b1b1f] hover:text-[#c6a87c]"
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
          className="flex h-7 items-center gap-1.5 rounded bg-[#c6a87c] px-3 text-[11px] font-semibold text-[#0a0a0b] transition-colors hover:bg-[#d6be99] disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Exportar</span>
        </button>
      </div>
    </header>
  );
}
