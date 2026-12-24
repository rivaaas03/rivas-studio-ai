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
    <header className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[#1f1f23] bg-[#121214] px-2.5 select-none">
      {/* Left: Brand mark + discreet Inicio link + editable project title */}
      <div className="flex min-w-0 items-center gap-2">
        <Link
          href="/"
          id="btn-go-home"
          title="Volver a la pantalla de inicio"
          aria-label="Volver a la pantalla de inicio"
          className="studio-press flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-[#c6a87c]/30 bg-[#0b0b0d] text-[#c6a87c] hover:border-[#c6a87c] hover:bg-[#c6a87c]/10"
        >
          <Aperture className="h-3.5 w-3.5" />
        </Link>

        <Link
          href="/"
          id="link-top-inicio"
          title="Ir al Inicio"
          className="studio-press hidden h-6 items-center gap-1 rounded-[2px] px-1.5 text-[10px] font-medium tracking-[0.04em] text-[#8e8e96] uppercase hover:bg-[#1c1c20] hover:text-[#efece6] sm:inline-flex"
        >
          <Home className="h-2.5 w-2.5" />
          <span>Inicio</span>
        </Link>

        <div className="hidden h-3.5 w-[1px] bg-[#26262a] sm:block" />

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
              className="h-6 w-44 rounded-[2px] border border-[#c6a87c]/80 bg-[#0b0b0d] px-1.5 text-[12px] font-medium tracking-[-0.01em] text-[#efece6] outline-none"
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
              className="group flex min-w-0 items-center gap-1.5 rounded-[2px] px-1.5 py-0.5 text-left transition-colors hover:bg-[#1a1a1d]"
            >
              <h1 className="truncate text-[12px] font-medium tracking-[0.01em] text-[#efece6]">
                {projectName}
              </h1>
              <Pencil className="h-2.5 w-2.5 shrink-0 text-[#6c6c75] opacity-0 transition-opacity group-hover:opacity-100" />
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
                  : "bg-[#3fa174]/80"
            }`}
          />
        </div>

        <div className="mx-0.5 hidden h-3.5 w-[1px] bg-[#26262a] md:block" />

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
          className="studio-press flex h-6 items-center gap-1.5 rounded-[2px] border border-[#26262a] bg-[#18181b] px-2 text-[10.5px] font-medium text-[#d4d4da] hover:border-[#3c3c44] hover:text-[#efece6]"
        >
          <ImagePlus className="h-3 w-3 text-[#c6a87c]" />
          <span className="hidden sm:inline">Importar</span>
        </button>
      </div>

      {/* Center: View mode segmented control */}
      <div
        role="group"
        aria-label="Modo de visualización"
        className="flex items-center rounded-[2px] border border-[#232327] bg-[#0b0b0d] p-[2px]"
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
              className={`flex h-5 items-center gap-1 rounded-[1px] px-2 text-[10px] font-medium transition-colors ${
                active
                  ? "bg-[#1f1f24] text-[#efece6]"
                  : "text-[#787882] hover:text-[#d4d4da]"
              }`}
            >
              <Icon className="h-2.5 w-2.5" />
              <span className="hidden md:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Right: Sync batch, JSON sidecar menu, Export */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          id="btn-sync-session"
          disabled={photoCount < 2 || !hasActivePhoto}
          onClick={onOpenSync}
          title="Copiar ajustes de la foto activa al resto de la sesión"
          className="flex h-6 items-center gap-1.5 rounded-[2px] border border-[#26262a] bg-[#18181b] px-2 text-[10.5px] font-medium text-[#c4c4cc] transition-colors hover:border-[#3c3c44] hover:text-[#efece6] disabled:opacity-35"
        >
          <RefreshCw className="h-2.5 w-2.5 text-[#c6a87c]" />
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
            className="flex h-6 items-center gap-1 rounded-[2px] border border-[#26262a] bg-[#18181b] px-2 text-[10.5px] font-medium text-[#a8a8b0] transition-colors hover:border-[#3c3c44] hover:text-[#efece6]"
          >
            <FileJson className="h-3 w-3" />
            <span className="hidden xl:inline">JSON</span>
          </button>

          {jsonMenuOpen && (
            <div className="absolute right-0 top-7 z-40 w-52 rounded-[2px] border border-[#26262a] bg-[#141417] py-1 shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  setJsonMenuOpen(false);
                  onExportJson();
                }}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[10.5px] text-[#c8c8d0] hover:bg-[#1e1e23] hover:text-[#efece6]"
              >
                <Download className="h-3 w-3 text-[#7c7c85]" />
                Exportar proyecto (.json)
              </button>
              <button
                type="button"
                onClick={() => {
                  setJsonMenuOpen(false);
                  jsonInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[10.5px] text-[#c8c8d0] hover:bg-[#1e1e23] hover:text-[#efece6]"
              >
                <Upload className="h-3 w-3 text-[#7c7c85]" />
                Importar proyecto (.json)
              </button>
              <div className="my-1 h-[1px] bg-[#222227]" />
              <button
                type="button"
                onClick={() => {
                  setJsonMenuOpen(false);
                  onResetSamples();
                }}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[10.5px] text-[#a0a0a8] hover:bg-[#1e1e23] hover:text-[#c6a87c]"
              >
                <RotateCcw className="h-3 w-3" />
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
          className="flex h-6 items-center gap-1.5 rounded-[2px] bg-[#c6a87c] px-2.5 text-[10.5px] font-semibold text-[#0b0b0d] transition-colors hover:bg-[#d6be99] disabled:opacity-35"
        >
          <Download className="h-3 w-3" />
          <span>Exportar</span>
        </button>
      </div>
    </header>
  );
}
