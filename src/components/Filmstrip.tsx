"use client";

import React from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { PhotoAsset } from "@/types/editor";
import { isLayerEdited } from "@/engine/defaults";

interface FilmstripProps {
  photos: PhotoAsset[];
  activePhotoId: string | null;
  onSelectPhoto: (photoId: string) => void;
  onRemovePhoto: (photoId: string) => void;
  onImportClick: () => void;
  variant?: "strip" | "grid";
}

export function Filmstrip({
  photos,
  activePhotoId,
  onSelectPhoto,
  onRemovePhoto,
  onImportClick,
  variant = "strip",
}: FilmstripProps) {
  if (variant === "grid") {
    return (
      <div className="w-full overflow-x-hidden bg-[#111113] p-3 select-none">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11.5px] font-medium tracking-[0.01em] text-[#f4f4f5]">
            Sesiones
          </span>
          <span className="font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums text-[#71717a]">
            {photos.length}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {photos.map((photo, idx) => {
            const isActive = photo.id === activePhotoId;
            const editedCount = photo.layers.filter(isLayerEdited).length;

            return (
              <div
                key={photo.id}
                onClick={() => onSelectPhoto(photo.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectPhoto(photo.id);
                  }
                }}
                className={`group relative flex aspect-[4/3] w-full cursor-pointer flex-col overflow-hidden rounded-[7.5px] border transition-colors ${
                  isActive
                    ? "border-[#fc5f2b] bg-[#18181b]"
                    : "border-white/[0.08] bg-[#18181b] hover:border-white/[0.2]"
                }`}
              >
                <div className="relative flex-1 overflow-hidden bg-[#0b0b0d]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.src}
                    alt={photo.name}
                    draggable={false}
                    className="h-full w-full object-cover object-top"
                  />

                  <span className="absolute left-2 top-1 font-mono text-[10.5px] font-normal tracking-[-0.006em] tabular-nums text-[#f4f4f5]/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>

                  {editedCount > 0 && (
                    <span
                      title={`${editedCount} ${editedCount === 1 ? "capa activa" : "capas activas"}${
                        photo.syncedFrom ? ` · Sincronizada desde ${photo.syncedFrom}` : ""
                      }`}
                      className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#fc5f2b]"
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
                    className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-[5px] bg-[#18181b]/90 text-[#a1a1aa] transition-colors hover:text-[#fc5f2b]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-center justify-between border-t border-white/[0.06] bg-[#18181b] px-2 py-1">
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
            className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 rounded-[7.5px] border border-dashed border-white/[0.14] bg-transparent text-[12px] font-normal tracking-[-0.005em] text-[#a1a1aa] transition-colors hover:border-[#fc5f2b]/70 hover:bg-[#18181b] hover:text-[#f4f4f5]"
          >
            <ImagePlus className="h-4 w-4" />
            <span>Añadir foto</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[90px] shrink-0 items-center border-t border-white/[0.08] bg-[#111113] px-3 select-none">
      <div className="c1-scroll flex h-full flex-1 items-center gap-2 overflow-x-auto py-2">
        {photos.map((photo, idx) => {
          const isActive = photo.id === activePhotoId;
          const editedCount = photo.layers.filter(isLayerEdited).length;

          return (
            <div
              key={photo.id}
              onClick={() => onSelectPhoto(photo.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectPhoto(photo.id);
                }
              }}
              className={`group relative flex h-[72px] w-[116px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-[5px] border transition-colors ${
                isActive
                  ? "border-[#fc5f2b] bg-[#18181b]"
                  : "border-white/[0.08] bg-[#18181b] hover:border-white/[0.2]"
              }`}
            >
              <div className="relative flex-1 overflow-hidden bg-[#0b0b0d]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.src}
                  alt={photo.name}
                  draggable={false}
                  className="h-full w-full object-cover object-top"
                />

                <span className="absolute left-1.5 top-0.5 font-mono text-[10px] font-normal tracking-[-0.006em] tabular-nums text-[#f4f4f5]/85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  {String(idx + 1).padStart(2, "0")}
                </span>

                {editedCount > 0 && (
                  <span
                    title={`${editedCount} ${editedCount === 1 ? "capa activa" : "capas activas"}${
                      photo.syncedFrom ? ` · Sincronizada desde ${photo.syncedFrom}` : ""
                    }`}
                    className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#fc5f2b]"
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
                  className="absolute bottom-1 right-1 flex h-4 w-4 items-center justify-center rounded-[5px] bg-[#18181b]/90 text-[#a1a1aa] opacity-0 transition-opacity hover:text-[#fc5f2b] group-hover:opacity-100"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-white/[0.06] bg-[#18181b] px-1.5 py-[2px]">
                <span className="truncate font-mono text-[10px] font-normal tracking-[-0.006em] text-[#a1a1aa]">
                  {photo.name}
                </span>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={onImportClick}
          className="flex h-[72px] w-[66px] shrink-0 flex-col items-center justify-center gap-1 rounded-[5px] border border-dashed border-white/[0.12] bg-transparent text-[11px] font-normal tracking-[-0.005em] text-[#71717a] transition-colors hover:border-[#fc5f2b]/70 hover:bg-[#18181b] hover:text-[#f4f4f5]"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          <span>Añadir</span>
        </button>
      </div>
    </div>
  );
}
