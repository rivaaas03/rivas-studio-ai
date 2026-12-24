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
    <div className="flex h-[88px] shrink-0 items-center border-t border-[#1f1f23] bg-[#101012] px-2.5 select-none">
      <div className="c1-scroll flex h-full flex-1 items-center gap-1.5 overflow-x-auto py-1.5">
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
              className={`group relative flex h-[70px] w-[112px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-[2px] border transition-colors ${
                isActive
                  ? "border-[#c6a87c] bg-[#17171a]"
                  : "border-[#232327] bg-[#151518] hover:border-[#38383f]"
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

                {/* Minimal index marker */}
                <span className="absolute left-1 top-0.5 font-mono text-[8.5px] tabular-nums text-[#efece6]/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  {String(idx + 1).padStart(2, "0")}
                </span>

                {/* Discreet edited dot indicator */}
                {editedCount > 0 && (
                  <span
                    title={`${editedCount} ${editedCount === 1 ? "capa activa" : "capas activas"}${
                      photo.syncedFrom ? ` · Sincronizada desde ${photo.syncedFrom}` : ""
                    }`}
                    className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#c6a87c] shadow-[0_0_0_1px_rgba(0,0,0,0.65)]"
                  />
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
                  className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-[2px] bg-black/80 text-[#b4b4be] opacity-0 transition-opacity hover:text-[#e57373] group-hover:opacity-100"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-[#1f1f23] bg-[#131316] px-1.5 py-[2px]">
                <span className="truncate font-mono text-[8.5px] text-[#8e8e96]">
                  {photo.name}
                </span>
              </div>
            </div>
          );
        })}

        {/* Add more slot */}
        <button
          type="button"
          onClick={onImportClick}
          className="flex h-[70px] w-[64px] shrink-0 flex-col items-center justify-center gap-1 rounded-[2px] border border-dashed border-[#26262a] bg-transparent text-[9.5px] text-[#787882] transition-colors hover:border-[#c6a87c]/60 hover:bg-[#17171a] hover:text-[#efece6]"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          <span>Añadir</span>
        </button>
      </div>
    </div>
  );
}
