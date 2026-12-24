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
}

export function Filmstrip({
  photos,
  activePhotoId,
  onSelectPhoto,
  onRemovePhoto,
  onImportClick,
}: FilmstripProps) {
  return (
    <div className="flex h-[98px] shrink-0 items-center gap-2 border-t border-[#272521] bg-[#141416] px-3 select-none">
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
              className={`group relative flex h-[78px] w-[124px] shrink-0 cursor-pointer flex-col overflow-hidden rounded border transition-colors ${
                isActive
                  ? "border-[#c6a87c] bg-[#1b1b1f] ring-1 ring-[#c6a87c]/40"
                  : "border-[#272521] bg-[#1b1b1f] hover:border-[#3c3934]"
              }`}
            >
              <div className="relative flex-1 overflow-hidden bg-[#0a0a0b]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.src}
                  alt={photo.name}
                  draggable={false}
                  className="h-full w-full object-cover object-top"
                />

                {/* Top-left index pill */}
                <span className="absolute left-1 top-1 rounded bg-black/70 px-1 py-[1px] font-mono text-[9px] tabular-nums text-[#d4d4dc]">
                  {String(idx + 1).padStart(2, "0")}
                </span>

                {/* Edited / synced badge */}
                {editedCount > 0 && (
                  <span
                    title={`${editedCount} ${editedCount === 1 ? "capa activa" : "capas activas"}${
                      photo.syncedFrom ? ` · Sincronizada desde ${photo.syncedFrom}` : ""
                    }`}
                    className="absolute right-1 top-1 flex items-center gap-1 rounded bg-black/75 px-1 py-[1px] font-mono text-[8.5px] tabular-nums text-[#c6a87c]"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#c6a87c]" />
                    {editedCount}
                  </span>
                )}

                {/* Delete button on hover */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemovePhoto(photo.id);
                  }}
                  aria-label={`Quitar ${photo.name}`}
                  title="Quitar foto de la sesión"
                  className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded bg-black/75 text-[#b4b4be] opacity-0 transition-opacity hover:bg-[#3a2020] hover:text-[#e57373] group-hover:opacity-100"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-1 bg-[#141416] px-1.5 py-0.5">
                <span className="truncate text-[9.5px] text-[#b4b4be]">{photo.name}</span>
              </div>
            </div>
          );
        })}

        {/* Add more card */}
        <button
          type="button"
          onClick={onImportClick}
          className="flex h-[78px] w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded border border-dashed border-[#272521] bg-[#0a0a0b]/60 text-[10px] text-[#8e8b84] transition-colors hover:border-[#c6a87c]/60 hover:bg-[#1b1b1f] hover:text-[#efece6]"
        >
          <ImagePlus className="h-4 w-4" />
          <span>Añadir</span>
        </button>
      </div>
    </div>
  );
}
