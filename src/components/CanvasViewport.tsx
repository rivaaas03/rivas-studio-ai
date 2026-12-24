"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Brush,
  Eye,
  Hand,
  ImagePlus,
  Loader2,
  Maximize2,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  BrushToolState,
  HistogramData,
  PhotoAsset,
  ViewMode,
} from "@/types/editor";
import { computeHistogram, renderPhotoToCanvas } from "@/engine/renderEngine";
import { clamp } from "@/lib/utils";

interface CanvasViewportProps {
  photo: PhotoAsset | null;
  viewMode: ViewMode;
  brush: BrushToolState;
  splitPosition: number;
  hasMaskOverlay: boolean;
  onSplitChange: (pos: number) => void;
  onToggleActiveMaskOverlay: () => void;
  onHistogramUpdate: (data: HistogramData) => void;
  onBrushStroke: (normX: number, normY: number) => void;
  onDropFiles: (files: FileList) => void;
  onLoadSamples: () => void;
  onImportClick: () => void;
  providerLabel: string;
}

export function CanvasViewport({
  photo,
  viewMode,
  brush,
  splitPosition,
  hasMaskOverlay,
  onSplitChange,
  onToggleActiveMaskOverlay,
  onHistogramUpdate,
  onBrushStroke,
  onDropFiles,
  onLoadSamples,
  onImportClick,
  providerLabel,
}: CanvasViewportProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sideBeforeRef = useRef<HTMLCanvasElement | null>(null);
  const sideAfterRef = useRef<HTMLCanvasElement | null>(null);
  const renderTokenRef = useRef(0);

  const [holdOriginal, setHoldOriginal] = useState(false);

  const [rendering, setRendering] = useState(false);
  const [renderedSize, setRenderedSize] = useState<{ w: number; h: number }>({
    w: 896,
    h: 1152,
  });
  const [layersApplied, setLayersApplied] = useState(0);

  // Zoom & Pan state scoped to active photo so switching resets cleanly without an effect
  const activePhotoId = photo?.id ?? null;
  const [viewTransform, setViewTransform] = useState<{
    photoId: string | null;
    zoom: number;
    pan: { x: number; y: number };
  }>({ photoId: activePhotoId, zoom: 1, pan: { x: 0, y: 0 } });

  const zoom = viewTransform.photoId === activePhotoId ? viewTransform.zoom : 1;
  const pan =
    viewTransform.photoId === activePhotoId ? viewTransform.pan : { x: 0, y: 0 };

  const setZoom = useCallback(
    (next: number | ((z: number) => number)) => {
      setViewTransform((prev) => {
        const curZoom = prev.photoId === activePhotoId ? prev.zoom : 1;
        const curPan = prev.photoId === activePhotoId ? prev.pan : { x: 0, y: 0 };
        const value = typeof next === "function" ? next(curZoom) : next;
        return { photoId: activePhotoId, zoom: value, pan: curPan };
      });
    },
    [activePhotoId]
  );

  const setPan = useCallback(
    (next: { x: number; y: number }) => {
      setViewTransform((prev) => {
        const curZoom = prev.photoId === activePhotoId ? prev.zoom : 1;
        return { photoId: activePhotoId, zoom: curZoom, pan: next };
      });
    },
    [activePhotoId]
  );

  const [isPanning, setIsPanning] = useState(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isPainting, setIsPainting] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isDragOverFile, setIsDragOverFile] = useState(false);
  const [brushCursor, setBrushCursor] = useState<{
    x: number;
    y: number;
    minDim: number;
    visible: boolean;
  }>({ x: 0, y: 0, minDim: 400, visible: false });

  const panStartRef = useRef({ mx: 0, my: 0, px: 0, py: 0 });
  const lastBrushRef = useRef<{ x: number; y: number; ts: number }>({
    x: -1,
    y: -1,
    ts: 0,
  });
  const imageFrameRef = useRef<HTMLDivElement | null>(null);

  // Track Spacebar for temporary hand pan tool
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        setSpaceHeld(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setSpaceHeld(false);
        setIsPanning(false);
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Render pipeline whenever photo or its layers change
  useEffect(() => {
    if (!photo) return;
    const token = ++renderTokenRef.current;
    const timer = window.setTimeout(async () => {
      setRendering(true);
      try {
        const afterTarget =
          viewMode === "side-by-side" ? sideAfterRef.current : afterCanvasRef.current;
        const beforeTarget =
          viewMode === "side-by-side" ? sideBeforeRef.current : beforeCanvasRef.current;

        if (beforeTarget) {
          await renderPhotoToCanvas(photo, beforeTarget, {
            maxEdge: 960,
            bypassAllLayers: true,
            showMaskOverlays: false,
          });
        }

        if (token !== renderTokenRef.current) return;

        if (afterTarget) {
          const result = await renderPhotoToCanvas(photo, afterTarget, {
            maxEdge: 960,
            showMaskOverlays: true,
            bypassAllLayers: false,
          });
          if (token !== renderTokenRef.current) return;
          setRenderedSize({ w: result.width, h: result.height });
          setLayersApplied(result.layersApplied);
          onHistogramUpdate(computeHistogram(afterTarget, 96));
        }
      } catch (err) {
        console.error("Error en renderizado:", err);
      } finally {
        if (token === renderTokenRef.current) {
          setRendering(false);
        }
      }
    }, 18);

    return () => {
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo, viewMode]);

  const computeNormalizedPointer = useCallback((clientX: number, clientY: number) => {
    const el = imageFrameRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const normX = clamp((clientX - rect.left) / rect.width, 0, 1);
    const normY = clamp((clientY - rect.top) / rect.height, 0, 1);
    return {
      normX,
      normY,
      inside:
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom,
      localX: clientX - rect.left,
      localY: clientY - rect.top,
      rectW: rect.width,
      rectH: rect.height,
    };
  }, []);

  const maybeEmitBrushStroke = useCallback(
    (clientX: number, clientY: number, force = false) => {
      const p = computeNormalizedPointer(clientX, clientY);
      if (!p || !p.inside) return;
      const now = performance.now();
      const dist = Math.hypot(p.normX - lastBrushRef.current.x, p.normY - lastBrushRef.current.y);
      if (!force && (dist < 0.008 || now - lastBrushRef.current.ts < 35)) return;
      lastBrushRef.current = { x: p.normX, y: p.normY, ts: now };
      onBrushStroke(p.normX, p.normY);
    },
    [computeNormalizedPointer, onBrushStroke]
  );

  // Global mouse move/up handlers for split drag & pan & paint
  useEffect(() => {
    if (!isDraggingSplit && !isPanning && !isPainting) return;

    const handleMove = (e: MouseEvent) => {
      if (isDraggingSplit && imageFrameRef.current) {
        const rect = imageFrameRef.current.getBoundingClientRect();
        const next = clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);
        onSplitChange(next);
      } else if (isPanning) {
        setPan({
          x: panStartRef.current.px + (e.clientX - panStartRef.current.mx),
          y: panStartRef.current.py + (e.clientY - panStartRef.current.my),
        });
      } else if (isPainting) {
        maybeEmitBrushStroke(e.clientX, e.clientY);
      }
    };

    const handleUp = () => {
      setIsDraggingSplit(false);
      setIsPanning(false);
      setIsPainting(false);
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [isDraggingSplit, isPanning, isPainting, maybeEmitBrushStroke, onSplitChange, setPan]);

  const handleWheel = (e: React.WheelEvent) => {
    if (!photo) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => clamp(Number((z * factor).toFixed(2)), 0.5, 4));
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const activeBrushPx = Math.max(8, brush.size * brushCursor.minDim);

  const canBrushNow = brush.active && !spaceHeld && viewMode !== "side-by-side" && Boolean(photo);

  // Empty guided state
  if (!photo) {
    return (
      <div
        className={`c1-backdrop-grid relative flex flex-1 flex-col items-center justify-center p-8 transition-colors ${
          isDragOverFile ? "bg-[#1a1815]" : ""
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOverFile(true);
        }}
        onDragLeave={() => setIsDragOverFile(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOverFile(false);
          if (e.dataTransfer.files?.length) onDropFiles(e.dataTransfer.files);
        }}
      >
        <div
          className={`flex max-w-md flex-col items-center rounded-[2px] border border-dashed px-8 py-9 text-center transition-colors ${
            isDragOverFile
              ? "border-[#c6a87c] bg-[#161513]"
              : "border-[#26262a] bg-[#121214]"
          }`}
        >
          <div className="mb-3.5 flex h-10 w-10 items-center justify-center rounded-[2px] border border-[#26262a] bg-[#18181b] text-[#c6a87c]">
            <ImagePlus className="h-4 w-4" />
          </div>
          <h2 className="text-[13px] font-medium tracking-[0.01em] text-[#efece6]">
            Arrastra tus fotografías para empezar
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-[#7c7c85]">
            JPG, PNG y WEBP. Flujo no destructivo guardado localmente.
          </p>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={onImportClick}
              className="flex items-center gap-1.5 rounded-[2px] bg-[#c6a87c] px-3.5 py-1.5 text-[11px] font-semibold text-[#0b0b0d] transition-colors hover:bg-[#d6be99]"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Importar fotos
            </button>
            <button
              type="button"
              onClick={onLoadSamples}
              className="flex items-center gap-1.5 rounded-[2px] border border-[#26262a] bg-[#18181b] px-3 py-1.5 text-[11px] font-medium text-[#c8c8d0] transition-colors hover:border-[#3c3c44] hover:text-[#efece6]"
            >
              <Sparkles className="h-3 w-3 text-[#c6a87c]" />
              Cargar muestra
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#0b0b0d] select-none">
      {/* Main Interactive Stage */}
      <div
        ref={stageRef}
        onWheel={handleWheel}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOverFile(true);
        }}
        onDragLeave={() => setIsDragOverFile(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOverFile(false);
          if (e.dataTransfer.files?.length) onDropFiles(e.dataTransfer.files);
        }}
        onMouseDown={(e) => {
          if (e.button === 1 || spaceHeld || (!canBrushNow && zoom > 1)) {
            e.preventDefault();
            setIsPanning(true);
            panStartRef.current = {
              mx: e.clientX,
              my: e.clientY,
              px: pan.x,
              py: pan.y,
            };
          }
        }}
        className={`c1-backdrop-grid relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-5 ${
          spaceHeld || isPanning
            ? isPanning
              ? "cursor-grabbing"
              : "cursor-grab"
            : canBrushNow
              ? "cursor-none"
              : zoom > 1
                ? "cursor-grab"
                : "cursor-default"
        }`}
      >
        {/* Drag-file overlay */}
        {isDragOverFile && (
          <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded border-2 border-dashed border-[#c6a87c] bg-[#0a0a0b]/70 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded bg-[#141416] px-4 py-2 text-[12px] font-medium text-[#d6be99] shadow-lg">
              <ImagePlus className="h-4 w-4 text-[#c6a87c]" />
              Suelta para añadir a la sesión
            </div>
          </div>
        )}

        {/* Transformed Canvas Stage */}
        <div
          className="relative flex h-full w-full items-center justify-center transition-transform duration-75"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
          }}
        >
          {viewMode === "side-by-side" ? (
            <div className="grid h-full w-full max-w-[1200px] grid-cols-2 items-center gap-2.5">
              <div className="relative flex h-full items-center justify-center overflow-hidden rounded-[2px] border border-[#1f1f23] bg-[#0b0b0d]">
                <canvas
                  ref={sideBeforeRef}
                  className="max-h-full max-w-full object-contain"
                />
                <span className="pointer-events-none absolute left-2 top-2 text-[9px] font-medium tracking-[0.12em] text-[#d4d4da]/75 uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  Antes
                </span>
              </div>
              <div className="relative flex h-full items-center justify-center overflow-hidden rounded-[2px] border border-[#1f1f23] bg-[#0b0b0d]">
                <canvas
                  ref={sideAfterRef}
                  className="max-h-full max-w-full object-contain"
                />
                <span className="pointer-events-none absolute left-2 top-2 text-[9px] font-medium tracking-[0.12em] text-[#c6a87c]/85 uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  Después
                </span>
              </div>
            </div>
          ) : (
            <div
              ref={imageFrameRef}
              onMouseDown={(e) => {
                if (e.button !== 0 || spaceHeld) return;
                if (canBrushNow) {
                  e.stopPropagation();
                  setIsPainting(true);
                  maybeEmitBrushStroke(e.clientX, e.clientY, true);
                }
              }}
              onMouseMove={(e) => {
                if (canBrushNow) {
                  const p = computeNormalizedPointer(e.clientX, e.clientY);
                  if (p) {
                    setBrushCursor({
                      x: p.localX,
                      y: p.localY,
                      minDim: Math.min(p.rectW, p.rectH),
                      visible: true,
                    });
                  }
                } else if (brushCursor.visible) {
                  setBrushCursor((c) => ({ ...c, visible: false }));
                }
              }}
              onMouseLeave={() => setBrushCursor((c) => ({ ...c, visible: false }))}
              className="relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-[1px] border border-[#232327] bg-[#0b0b0d] shadow-[0_20px_50px_rgba(0,0,0,0.65)]"
              style={{
                aspectRatio: `${photo.width || renderedSize.w} / ${photo.height || renderedSize.h}`,
                height: "100%",
                maxHeight: "100%",
                maxWidth: "100%",
              }}
            >
              {/* After (full composited stack) */}
              <canvas
                ref={afterCanvasRef}
                className="block h-full w-full object-contain"
              />

              {/* Before (untouched RAW clipped to left side in split mode or full when holding Antes) */}
              <canvas
                ref={beforeCanvasRef}
                className={`pointer-events-none absolute inset-0 block h-full w-full object-contain ${
                  holdOriginal || viewMode === "split" ? "opacity-100" : "opacity-0"
                }`}
                style={{
                  clipPath: holdOriginal
                    ? undefined
                    : viewMode === "split"
                      ? `inset(0 ${100 - splitPosition}% 0 0)`
                      : undefined,
                }}
              />

              {/* Split comparator handle */}
              {viewMode === "split" && !holdOriginal && (
                <>
                  <div
                    className="pointer-events-none absolute inset-y-0 z-10 w-[1px] bg-[#efece6]/70"
                    style={{ left: `${splitPosition}%` }}
                  />
                  <button
                    type="button"
                    aria-label="Deslizador de comparación Antes y Después"
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setIsDraggingSplit(true);
                    }}
                    className="absolute top-1/2 z-20 flex h-7 w-4 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-[2px] border border-[#efece6]/55 bg-[#0e0e10]/85 text-[#efece6] backdrop-blur-sm transition-colors hover:border-[#c6a87c] hover:text-[#c6a87c]"
                    style={{ left: `${splitPosition}%` }}
                  >
                    <span className="flex items-center gap-[2px]">
                      <span className="h-2.5 w-[1px] bg-current" />
                      <span className="h-2.5 w-[1px] bg-current" />
                    </span>
                  </button>

                  <span className="pointer-events-none absolute left-2 top-2 z-10 text-[9px] font-medium tracking-[0.12em] text-[#efece6]/65 uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                    Antes
                  </span>
                  <span className="pointer-events-none absolute right-2 top-2 z-10 text-[9px] font-medium tracking-[0.12em] text-[#c6a87c]/80 uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                    Después
                  </span>
                </>
              )}

              {holdOriginal && (
                <span className="pointer-events-none absolute left-2 top-2 z-20 text-[9px] font-medium tracking-[0.12em] text-[#efece6]/90 uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  Original
                </span>
              )}

              {/* Live Brush Cursor Ring */}
              {canBrushNow && brushCursor.visible && (
                <div
                  className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border"
                  style={{
                    left: `${brushCursor.x}px`,
                    top: `${brushCursor.y}px`,
                    width: `${activeBrushPx / zoom}px`,
                    height: `${activeBrushPx / zoom}px`,
                    borderColor: brush.mode === "paint" ? "#efece6" : "#e03e3e",
                    boxShadow: "0 0 0 1px rgba(0,0,0,0.65)",
                  }}
                />
              )}
            </div>
          )}
        </div>

        {/* Discreet corner render spinner */}
        {rendering && (
          <div
            aria-label="Procesando imagen"
            className="pointer-events-none absolute right-3 top-3 z-20 flex h-5 w-5 items-center justify-center"
          >
            <Loader2 className="h-3 w-3 animate-spin text-[#c6a87c]/80" />
          </div>
        )}
      </div>

      {/* Slim Desktop Pro Canvas Status & Zoom Bar */}
      <div className="flex h-7 shrink-0 items-center justify-between border-t border-[#1f1f23] bg-[#101012] px-2.5 text-[10px] text-[#7c7c85]">
        <div className="flex items-center gap-2">
          <span className="max-w-[140px] truncate font-medium text-[#c4c4cc]">
            {photo.name}
          </span>
          <span className="hidden font-mono tabular-nums text-[#5c5c64] sm:inline">
            {photo.width}×{photo.height}
          </span>
          <span className="hidden font-mono tabular-nums text-[#5c5c64] md:inline">
            {layersApplied}L
          </span>

          <div className="h-3 w-[1px] bg-[#232327]" />

          {/* Quick studio comparison buttons */}
          {viewMode !== "side-by-side" && (
            <button
              type="button"
              id="btn-hold-before"
              onMouseDown={() => setHoldOriginal(true)}
              onMouseUp={() => setHoldOriginal(false)}
              onMouseLeave={() => setHoldOriginal(false)}
              onTouchStart={() => setHoldOriginal(true)}
              onTouchEnd={() => setHoldOriginal(false)}
              title="Mantén pulsado para ver el original sin editar"
              className={`rounded-[2px] px-1.5 py-[1px] text-[9.5px] font-medium tracking-[0.04em] uppercase transition-colors ${
                holdOriginal
                  ? "bg-[#c6a87c]/20 text-[#efece6]"
                  : "text-[#8e8e96] hover:bg-[#1c1c20] hover:text-[#efece6]"
              }`}
            >
              Antes
            </button>
          )}

          <button
            type="button"
            id="btn-canvas-mask-toggle"
            onClick={onToggleActiveMaskOverlay}
            title="Mostrar/ocultar máscara de la capa activa (tecla M)"
            className={`inline-flex items-center gap-1 rounded-[2px] px-1.5 py-[1px] text-[9.5px] font-medium tracking-[0.04em] uppercase transition-colors ${
              hasMaskOverlay
                ? "bg-[#e03e3e]/20 text-[#f3b6b6]"
                : "text-[#8e8e96] hover:bg-[#1c1c20] hover:text-[#efece6]"
            }`}
          >
            <Eye className="h-2.5 w-2.5" />
            <span>Máscara</span>
          </button>

          {brush.active && (
            <span className="inline-flex items-center gap-1 text-[9.5px] text-[#c6a87c]">
              <Brush className="h-2.5 w-2.5" />
              {brush.mode === "paint" ? "Pincel +" : "Borrador −"}
            </span>
          )}
          {spaceHeld && (
            <span className="inline-flex items-center gap-1 text-[#c6a87c]">
              <Hand className="h-2.5 w-2.5" /> Mover
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          <span className="sr-only">{providerLabel}</span>

          <button
            type="button"
            onClick={() => setZoom((z) => clamp(Number((z - 0.25).toFixed(2)), 0.5, 4))}
            aria-label="Alejar"
            title="Alejar"
            className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#8e8e96] hover:bg-[#1c1c20] hover:text-[#efece6]"
          >
            <ZoomOut className="h-2.5 w-2.5" />
          </button>
          <span className="w-10 text-center font-mono text-[10px] tabular-nums text-[#d4d4da]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => clamp(Number((z + 0.25).toFixed(2)), 0.5, 4))}
            aria-label="Acercar"
            title="Acercar"
            className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#8e8e96] hover:bg-[#1c1c20] hover:text-[#efece6]"
          >
            <ZoomIn className="h-2.5 w-2.5" />
          </button>

          <div className="mx-1 h-3 w-[1px] bg-[#232327]" />

          <button
            type="button"
            onClick={resetView}
            title="Ajustar al lienzo"
            className={`flex h-5 items-center gap-1 rounded-[2px] px-1.5 text-[9.5px] font-medium transition-colors ${
              zoom === 1 && pan.x === 0 && pan.y === 0
                ? "text-[#c6a87c]"
                : "text-[#8e8e96] hover:bg-[#1c1c20] hover:text-[#efece6]"
            }`}
          >
            <Maximize2 className="h-2.5 w-2.5" />
            Fit
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(2);
              setPan({ x: 0, y: 0 });
            }}
            className="rounded-[2px] px-1.5 py-0.5 font-mono text-[9.5px] text-[#8e8e96] hover:bg-[#1c1c20] hover:text-[#efece6]"
          >
            200%
          </button>
          {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
            <button
              type="button"
              onClick={resetView}
              aria-label="Restablecer vista"
              title="Restablecer vista"
              className="flex h-5 w-5 items-center justify-center rounded-[2px] text-[#8e8e96] hover:bg-[#1c1c20] hover:text-[#efece6]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
