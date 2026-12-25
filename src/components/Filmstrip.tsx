"use client";

import React from "react";
import { Check, ImagePlus, RefreshCw, Trash2, X } from "lucide-react";
import { PhotoAsset } from "@/types/editor";
import { isLayerEdited } from "@/engine/defaults";

interface FilmstripProps {
  photos: PhotoAsset[];
  activePhotoId: string | null;
  selectedPhotoIds?: string[];
  onSelectPhoto: (photoId: string, multiToggle?: boolean) => void;
  onToggleBatchPhoto?: (photoId: string) => void;
  onClearBatchSelection?: () => void;
  onSyncSelected?: () => void;
  onRemovePhoto: (photoId: string) => void;
  onImportClick: () => void;
  variant?: "strip" | "grid";
}

function FilmstripInner({
  photos,
  activePhotoId,
  selectedPhotoIds = [],
  onSelectPhoto,
  onToggleBatchPhoto,
  onClearBatchSelection,
  onSyncSelected,
  onRemovePhoto,
  onImportClick,
  variant = "strip",
}: FilmstripProps) {
  const batchCount = selectedPhotoIds.length;

  if (variant === "grid") {
    return (
      <div className="w-full overflow-x-hidden bg-[#121212] p-3 select-none">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11.5px] font-medium tracking-[0.01em] text-[#f4f4f5]">
              Sesiones
            </span>
            <span className="font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums text-[#71717a]">
              {photos.length}
            </span>
          </div>
          {batchCount > 0 && onSyncSelected && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onSyncSelected}
                className="flex h-6 items-center gap-1 rounded-full bg-[#fc5f2b] px-2.5 text-[10.5px] font-medium text-white hover:bg-[#ff7142]"
              >
                <RefreshCw className="h-2.5 w-2.5" />
                <span>Sync ({batchCount})</span>
              </button>
              {onClearBatchSelection && (
                <button
                  type="button"
                  onClick={onClearBatchSelection}
                  aria-label="Limpiar selección"
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-white/[0.06] text-[#a1a1aa]"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {photos.map((photo, idx) => {
            const isActive = photo.id === activePhotoId;
            const isBatchSelected = selectedPhotoIds.includes(photo.id);
            const editedCount = photo.layers.filter(isLayerEdited).length;

            return (
              <div
                key={photo.id}
                onClick={(e) => onSelectPhoto(photo.id, e.metaKey || e.ctrlKey)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectPhoto(photo.id, e.metaKey || e.ctrlKey);
                  }
                }}
                className={`group relative flex aspect-square w-full cursor-pointer flex-col overflow-hidden rounded-[7.5px] border transition-colors ${
                  isActive
                    ? "border-[#fc5f2b] bg-[#1a1a1a]"
                    : isBatchSelected
                      ? "border-[#fc5f2b]/65 bg-[#1a1a1a]"
                      : "border-white/[0.06] bg-[#1a1a1a] hover:border-white/[0.2]"
                }`}
              >
                <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0d0d0d] p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.src}
                    alt={photo.name}
                    draggable={false}
                    className="h-full w-full object-contain"
                  />

                  <span className="absolute left-2 top-1 font-mono text-[10.5px] font-normal tracking-[-0.006em] tabular-nums text-[#f4f4f5]/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>

                  {onToggleBatchPhoto && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleBatchPhoto(photo.id);
                      }}
                      aria-label={isBatchSelected ? "Quitar de selección por lote" : "Seleccionar para lote"}
                      className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-[5px] border transition-colors ${
                        isBatchSelected
                          ? "border-[#fc5f2b] bg-[#fc5f2b] text-white"
                          : "border-white/[0.25] bg-black/50 text-transparent"
                      }`}
                    >
                      <Check className="h-3 w-3" />
                    </button>
                  )}

                  {editedCount > 0 && !isBatchSelected && (
                    <span
                      title={`${editedCount} ${editedCount === 1 ? "capa activa" : "capas activas"}${
                        photo.syncedFrom ? ` · Sincronizada desde ${photo.syncedFrom}` : ""
                      }`}
                      className="absolute bottom-1.5 left-2 h-1.5 w-1.5 rounded-full bg-[#fc5f2b]"
                    />
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemovePhoto(photo.id);
                    }}
                    aria-label={`Quitar ${photo.name}`}
                    title="Quitar foto de la sesión"
                    className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-[5px] bg-[#1a1a1a]/90 text-[#a1a1aa] transition-colors hover:text-[#fc5f2b]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex h-[24px] shrink-0 items-center justify-between border-t border-white/[0.06] bg-[#1a1a1a] px-2">
                  <span className="truncate font-mono text-[10.5px] font-normal tracking-[-0.006em] text-[#a1a1aa]">
                    {photo.name}
                  </span>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={onImportClick}
            className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 rounded-[7.5px] border border-dashed border-white/[0.14] bg-transparent text-[12px] font-normal tracking-[-0.005em] text-[#a1a1aa] transition-colors hover:border-[#fc5f2b]/70 hover:bg-[#1a1a1a] hover:text-[#f4f4f5]"
          >
            <ImagePlus className="h-4 w-4" />
            <span>Añadir foto</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-[124px] min-h-0 shrink-0 items-center border-t border-white/[0.06] bg-[#121212] px-3 select-none">
      {/* Compact batch sync action chip when multiple thumbnails are selected */}
      {batchCount > 0 && onSyncSelected && (
        <div className="absolute -top-8 left-3 z-20 flex items-center gap-1.5 rounded-full border border-white/[0.06] bg-[#1a1a1a]/95 px-2.5 py-1 backdrop-blur-md">
          <span className="font-mono text-[10.5px] tabular-nums text-[#f5f5f5]">
            {batchCount} {batchCount === 1 ? "seleccionada" : "seleccionadas"}
          </span>
          <button
            type="button"
            id="btn-filmstrip-sync-selected"
            onClick={onSyncSelected}
            className="flex items-center gap-1 rounded-full bg-[#f5f5f5] px-2.5 py-0.5 text-[10.5px] font-medium text-[#121212] hover:bg-white"
          >
            <RefreshCw className="h-2.5 w-2.5" strokeWidth={1.5} />
            <span>Sincronizar</span>
          </button>
          {onClearBatchSelection && (
            <button
              type="button"
              onClick={onClearBatchSelection}
              aria-label="Limpiar selección de lote"
              className="flex h-4 w-4 items-center justify-center rounded-full text-[#737373] hover:bg-white/[0.08] hover:text-[#f5f5f5]"
            >
              <X className="h-2.5 w-2.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      )}

      <div className="c1-scroll flex h-full min-h-0 flex-1 items-center gap-2 overflow-x-auto py-2">
        {photos.map((photo, idx) => {
          const isActive = photo.id === activePhotoId;
          const isBatchSelected = selectedPhotoIds.includes(photo.id);
          const editedCount = photo.layers.filter(isLayerEdited).length;

          return (
            <div
              key={photo.id}
              onClick={(e) => onSelectPhoto(photo.id, e.metaKey || e.ctrlKey)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectPhoto(photo.id, e.metaKey || e.ctrlKey);
                }
              }}
              title="Clic para abrir · Ctrl/Cmd+clic o casilla para selección múltiple"
              className={`group relative flex h-[104px] w-[90px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-[5px] border transition-colors ${
                isActive
                  ? "border-[#fc5f2b]/85 bg-[#1a1a1a]"
                  : isBatchSelected
                    ? "border-white/50 bg-[#1a1a1a]"
                    : "border-white/[0.06] bg-[#1a1a1a] hover:border-white/[0.18]"
              }`}
            >
              <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0d0d0d] p-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.src}
                  alt={photo.name}
                  draggable={false}
                  className="h-full w-full object-contain"
                />

                {onToggleBatchPhoto && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleBatchPhoto(photo.id);
                    }}
                    aria-label={isBatchSelected ? "Quitar de selección" : "Añadir a selección"}
                    title="Seleccionar para sincronizar por lote"
                    className={`absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-[3px] border transition-opacity ${
                      isBatchSelected
                        ? "border-[#fc5f2b] bg-[#fc5f2b] text-white opacity-100"
                        : "border-white/[0.3] bg-black/50 text-transparent opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    <Check className="h-2.5 w-2.5" strokeWidth={1.75} />
                  </button>
                )}

                {editedCount > 0 && !isBatchSelected && (
                  <span
                    title={`${editedCount} ${editedCount === 1 ? "capa activa" : "capas activas"}${
                      photo.syncedFrom ? ` · Sincronizada desde ${photo.syncedFrom}` : ""
                    }`}
                    className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#fc5f2b] group-hover:opacity-0"
                  />
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemovePhoto(photo.id);
                  }}
                  aria-label={`Quitar ${photo.name}`}
                  title="Quitar foto de la sesión"
                  className="absolute bottom-1 right-1 flex h-4 w-4 items-center justify-center rounded-[3px] bg-[#141414]/90 text-[#a3a3a3] opacity-0 transition-opacity hover:text-[#fc5f2b] group-hover:opacity-100"
                >
                  <Trash2 className="h-2.5 w-2.5" strokeWidth={1.5} />
                </button>
              </div>

              <div className="flex h-[20px] shrink-0 items-center gap-1 border-t border-white/[0.06] bg-[#161616] px-1.5">
                <span className="shrink-0 font-mono text-[9.5px] font-normal tabular-nums text-[#737373]">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <span className="truncate font-mono text-[9.5px] font-normal tracking-[-0.006em] text-[#a3a3a3]">
                  {photo.name}
                </span>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={onImportClick}
          className="flex h-[104px] w-[72px] shrink-0 flex-col items-center justify-center gap-1 rounded-[5px] border border-dashed border-white/[0.12] bg-transparent text-[11px] font-normal tracking-[-0.005em] text-[#71717a] transition-colors hover:border-[#fc5f2b]/70 hover:bg-[#1a1a1a] hover:text-[#f4f4f5]"
        >
          <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Añadir</span>
        </button>
      </div>
    </div>
  );
}

function areFilmstripPropsEqual(prev: FilmstripProps, next: FilmstripProps): boolean {
  if (
    prev.activePhotoId !== next.activePhotoId ||
    prev.variant !== next.variant ||
    prev.onSelectPhoto !== next.onSelectPhoto ||
    prev.onToggleBatchPhoto !== next.onToggleBatchPhoto ||
    prev.onClearBatchSelection !== next.onClearBatchSelection ||
    prev.onSyncSelected !== next.onSyncSelected ||
    prev.onRemovePhoto !== next.onRemovePhoto ||
    prev.onImportClick !== next.onImportClick
  ) {
    return false;
  }

  const prevSel = prev.selectedPhotoIds ?? [];
  const nextSel = next.selectedPhotoIds ?? [];
  if (prevSel.length !== nextSel.length) return false;
  for (let i = 0; i < prevSel.length; i++) {
    if (prevSel[i] !== nextSel[i]) return false;
  }

  if (prev.photos.length !== next.photos.length) return false;
  for (let i = 0; i < prev.photos.length; i++) {
    const a = prev.photos[i];
    const b = next.photos[i];
    if (
      a.id !== b.id ||
      a.name !== b.name ||
      a.src !== b.src ||
      a.syncedFrom !== b.syncedFrom
    ) {
      return false;
    }
    const aEdited = a.layers.some(isLayerEdited);
    const bEdited = b.layers.some(isLayerEdited);
    if (aEdited !== bEdited) return false;
  }
  return true;
}

export const Filmstrip = React.memo(FilmstripInner, areFilmstripPropsEqual);
