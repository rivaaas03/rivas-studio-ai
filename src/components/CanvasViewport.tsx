"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Brush,
  Eye,
  Hand,
  ImagePlus,
  Loader2,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  BrushToolState,
  HistogramData,
  LayerMask,
  PhotoAsset,
  ScopeMode,
  ViewMode,
} from "@/types/editor";
import {
  computeHistogramAsync,
  computePhotoRenderKey,
  computeVectorscopeFromCanvas,
  renderPhotoToCanvas,
} from "@/engine/renderEngine";
import { subscribeLivePhoto } from "@/engine/livePreviewChannel";
import {
  countPaintedMaskPixels,
  drawBrushSegmentOnCanvas,
  MASK_MIN_PAINTED_PIXELS,
} from "@/engine/maskUtils";
import { clamp, loadImageElement } from "@/lib/utils";
import { GenerativeFillBar } from "./GenerativeFillBar";

interface CanvasViewportProps {
  photo: PhotoAsset | null;
  viewMode: ViewMode;
  brush: BrushToolState;
  splitPosition: number;
  hasMaskOverlay: boolean;
  activeLayerId?: string | null;
  activeMask?: LayerMask | null;
  hasPaintedMask?: boolean;
  isInteracting?: boolean;
  isPresetPreview?: boolean;
  showShadowClipping?: boolean;
  showHighlightClipping?: boolean;
  scopeMode?: ScopeMode;
  onVectorscopeUpdate?: (grid: Uint8Array | null) => void;
  huePickerActive?: boolean;
  onPickHueColor?: (rgb: [number, number, number]) => void;
  generativeFillVisible?: boolean;
  generativeFillLoading?: boolean;
  generativeFillError?: string | null;
  onGenerativeFillSubmit?: (prompt: string) => void;
  onGenerativeFillDismissError?: () => void;
  onGenerativeFillClose?: () => void;
  onOpenGenerativeFill?: () => void;
  onSplitChange: (pos: number) => void;
  onToggleActiveMaskOverlay: () => void;
  onHistogramUpdate: (data: HistogramData) => void;
  onMaskCommit?: (mask: LayerMask, hasPaintedPixels: boolean) => void;
  onMaskPixelStateChange?: (hasPaintedPixels: boolean) => void;
  onBrushModeChange?: (mode: "paint" | "erase") => void;
  onBrushSizeChange?: (size: number) => void;
  onClearMask?: () => void;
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
  activeLayerId = null,
  activeMask = null,
  hasPaintedMask = false,
  isInteracting = false,
  isPresetPreview = false,
  showShadowClipping = false,
  showHighlightClipping = false,
  scopeMode = "histogram",
  onVectorscopeUpdate,
  huePickerActive = false,
  onPickHueColor,
  generativeFillVisible = false,
  generativeFillLoading = false,
  generativeFillError = null,
  onGenerativeFillSubmit,
  onGenerativeFillDismissError,
  onGenerativeFillClose,
  onOpenGenerativeFill,
  onSplitChange,
  onToggleActiveMaskOverlay,
  onHistogramUpdate,
  onMaskCommit,
  onMaskPixelStateChange,
  onBrushModeChange,
  onBrushSizeChange,
  onClearMask,
  onDropFiles,
  onLoadSamples,
  onImportClick,
  providerLabel,
}: CanvasViewportProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const clippingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const clippingRafRef = useRef<number | null>(null);
  const sideBeforeRef = useRef<HTMLCanvasElement | null>(null);
  const sideAfterRef = useRef<HTMLCanvasElement | null>(null);
  const renderTokenRef = useRef(0);
  const renderRafRef = useRef<number | null>(null);
  const histogramTimerRef = useRef<number | null>(null);
  const histogramRafRef = useRef<number | null>(null);
  const histogramTokenRef = useRef(0);
  const onHistogramRef = useRef(onHistogramUpdate);
  const onVectorscopeRef = useRef(onVectorscopeUpdate);
  const scopeModeRef = useRef<ScopeMode>(scopeMode);

  useEffect(() => {
    onHistogramRef.current = onHistogramUpdate;
  }, [onHistogramUpdate]);
  useEffect(() => {
    onVectorscopeRef.current = onVectorscopeUpdate;
  }, [onVectorscopeUpdate]);
  useEffect(() => {
    scopeModeRef.current = scopeMode;
  }, [scopeMode]);

  const [holdOriginal, setHoldOriginal] = useState(false);
  const [toggleOriginal, setToggleOriginal] = useState(false);
  const showOriginal = holdOriginal || toggleOriginal;

  const [rendering, setRendering] = useState(false);
  const [isProxyActive, setIsProxyActive] = useState(false);
  const [renderedSize, setRenderedSize] = useState<{
    photoId: string | null;
    w: number;
    h: number;
  }>({
    photoId: null,
    w: 896,
    h: 1152,
  });
  const [displayMetrics, setDisplayMetrics] = useState<{
    w: number;
    h: number;
    dpr: number;
  }>({ w: 0, h: 0, dpr: 1 });
  const [layersApplied, setLayersApplied] = useState(0);
  const [renderDebug, setRenderDebug] = useState<{
    version: number;
    modified: boolean;
    meanDelta: number;
  }>({ version: 0, modified: false, meanDelta: 0 });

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
  const [altHeld, setAltHeld] = useState(false);
  const [isDragOverFile, setIsDragOverFile] = useState(false);
  const [hasLiveMaskPixels, setHasLiveMaskPixels] = useState(false);
  const [brushCursor, setBrushCursor] = useState<{
    x: number;
    y: number;
    minDim: number;
    visible: boolean;
  }>({ x: 0, y: 0, minDim: 400, visible: false });

  const panStartRef = useRef({ mx: 0, my: 0, px: 0, py: 0 });
  const isPaintingRef = useRef(false);
  const strokeModifiedRef = useRef(false);
  const lastStrokeNormRef = useRef<{ x: number; y: number } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const brushOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workingMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workingMaskTintRef = useRef<HTMLCanvasElement | null>(null);
  const lastSyncedMaskKeyRef = useRef<string>("");
  const lastReportedPixelsRef = useRef<boolean | null>(null);
  const activeMaskRef = useRef<LayerMask | null>(activeMask);
  const activeLayerIdRef = useRef<string | null>(activeLayerId);
  const brushRef = useRef<BrushToolState>(brush);
  const altHeldRef = useRef(false);
  const imageFrameRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeMaskRef.current = activeMask;
  }, [activeMask]);
  useEffect(() => {
    activeLayerIdRef.current = activeLayerId;
  }, [activeLayerId]);
  useEffect(() => {
    brushRef.current = brush;
  }, [brush]);
  useEffect(() => {
    altHeldRef.current = altHeld;
  }, [altHeld]);

  const effectiveBrushMode: "paint" | "erase" = altHeld
    ? brush.mode === "paint"
      ? "erase"
      : "paint"
    : brush.mode;

  const ensureWorkingMaskCanvas = useCallback((): HTMLCanvasElement => {
    const mask = activeMaskRef.current;
    const targetW =
      mask?.width && mask.width >= 64
        ? mask.width
        : Math.max(256, Math.min(512, photo?.width || 384));
    const aspect = (photo?.width || 3) / Math.max(1, photo?.height || 4);
    const targetH =
      mask?.height && mask.height >= 64
        ? mask.height
        : Math.max(64, Math.round(targetW / Math.max(0.25, aspect)));

    if (!workingMaskCanvasRef.current) {
      workingMaskCanvasRef.current = document.createElement("canvas");
    }
    const c = workingMaskCanvasRef.current;
    if (c.width !== targetW || c.height !== targetH) {
      c.width = targetW;
      c.height = targetH;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, targetW, targetH);
      }
    }
    return c;
  }, [photo?.width, photo?.height]);

  const renderLiveBrushOverlay = useCallback(
    (featherOverride?: number) => {
      const overlay = brushOverlayCanvasRef.current;
      const working = workingMaskCanvasRef.current;
      if (!overlay || !working) return;
      const w = working.width;
      const h = working.height;
      if (w <= 0 || h <= 0) return;
      if (overlay.width !== w || overlay.height !== h) {
        overlay.width = w;
        overlay.height = h;
      }
      const octx = overlay.getContext("2d");
      if (!octx) return;

      if (!workingMaskTintRef.current) {
        workingMaskTintRef.current = document.createElement("canvas");
      }
      const tint = workingMaskTintRef.current;
      if (tint.width !== w || tint.height !== h) {
        tint.width = w;
        tint.height = h;
      }
      const tctx = tint.getContext("2d");
      if (!tctx) return;

      // Convert grayscale mask luminance into alpha channel inside tint canvas
      const feather = featherOverride ?? activeMaskRef.current?.feather ?? 0;
      const blurPx =
        feather > 0.5 ? Math.max(0.8, (feather / 100) * (Math.min(w, h) * 0.028)) : 0;

      tctx.save();
      tctx.clearRect(0, 0, w, h);
      tctx.filter = blurPx > 0.1 ? `blur(${blurPx.toFixed(2)}px)` : "none";
      tctx.drawImage(working, 0, 0, w, h);
      tctx.filter = "none";
      tctx.restore();

      const imgData = tctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      // Translucent coral (#fc5f2b) tint matching Rivas Studio AI active mask language
      for (let i = 0; i < d.length; i += 4) {
        const lum = d[i];
        d[i] = 252;
        d[i + 1] = 95;
        d[i + 2] = 43;
        d[i + 3] = lum > 6 ? Math.round(lum * 0.52) : 0;
      }
      tctx.putImageData(imgData, 0, 0);

      octx.clearRect(0, 0, w, h);
      octx.drawImage(tint, 0, 0, w, h);
    },
    []
  );

  // Sync working mask canvas whenever active layer or external mask revision changes
  useEffect(() => {
    const syncKey = `${activeLayerId ?? "none"}:${activeMask?.revision ?? 0}:${activeMask?.dataUrl?.length ?? 0}`;
    if (syncKey === lastSyncedMaskKeyRef.current) {
      // Only re-tint overlay if feather changed on the same mask
      if (workingMaskCanvasRef.current) {
        renderLiveBrushOverlay(activeMask?.feather ?? 0);
      }
      return;
    }
    lastSyncedMaskKeyRef.current = syncKey;

    let cancelled = false;
    const syncMask = async () => {
      const working = ensureWorkingMaskCanvas();
      const ctx = working.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      if (activeMask?.dataUrl) {
        try {
          const img = await loadImageElement(activeMask.dataUrl);
          if (cancelled) return;
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, working.width, working.height);
          ctx.drawImage(img, 0, 0, working.width, working.height);
        } catch {
          if (cancelled) return;
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, working.width, working.height);
        }
      } else {
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, working.width, working.height);
      }

      if (cancelled) return;
      const painted = countPaintedMaskPixels(working) >= MASK_MIN_PAINTED_PIXELS;
      setHasLiveMaskPixels(painted);
      lastReportedPixelsRef.current = painted;
      onMaskPixelStateChange?.(painted);
      renderLiveBrushOverlay(activeMask?.feather ?? 0);
    };

    void syncMask();
    return () => {
      cancelled = true;
    };
  }, [
    activeLayerId,
    activeMask?.dataUrl,
    activeMask?.revision,
    activeMask?.feather,
    ensureWorkingMaskCanvas,
    onMaskPixelStateChange,
    renderLiveBrushOverlay,
  ]);

  // Also refresh overlay whenever user changes feather slider on the active mask
  useEffect(() => {
    if (workingMaskCanvasRef.current) {
      renderLiveBrushOverlay(activeMask?.feather ?? 0);
    }
  }, [activeMask?.feather, renderLiveBrushOverlay]);

  // Track Spacebar (pan), Alt (temp brush mode invert), and Q / \ (compare Original)
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) =>
      (target instanceof HTMLInputElement && target.type !== "range") ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement;

    const down = (e: KeyboardEvent) => {
      if (e.key === "Alt") {
        setAltHeld(true);
      }
      if (isTypingTarget(e.target)) return;
      if (e.code === "Space") {
        e.preventDefault();
        setSpaceHeld(true);
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === "\\") {
        if (e.repeat) return;
        e.preventDefault();
        setToggleOriginal((prev) => !prev);
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "q") {
        e.preventDefault();
        setHoldOriginal(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "Alt") {
        setAltHeld(false);
      }
      if (e.code === "Space") {
        setSpaceHeld(false);
        setIsPanning(false);
      } else if (e.key.toLowerCase() === "q") {
        setHoldOriginal(false);
      }
    };
    const onBlur = () => {
      setSpaceHeld(false);
      setAltHeld(false);
      setIsPanning(false);
      setHoldOriginal(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // Track stage CSS dimensions and devicePixelRatio (clamped to [1, 2]) for crisp HiDPI rendering
  useEffect(() => {
    const el = stageRef.current;
    const measure = () => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cs = window.getComputedStyle(el);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      // Subtract 2px for the 1px border on imageFrameRef so inner canvas box matches exact aspect ratio
      const w = Math.max(0, Math.floor(rect.width - padX - 2));
      const h = Math.max(0, Math.floor(rect.height - padY - 2));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      setDisplayMetrics((prev) =>
        prev.w === w && prev.h === h && prev.dpr === dpr ? prev : { w, h, dpr }
      );
    };
    measure();

    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Render untouched Before canvas at full HiDPI resolution (matching After canvas pixel-for-pixel)
  const photoSrc = photo?.src ?? null;
  useEffect(() => {
    if (!photo || !photoSrc) return;
    let cancelled = false;
    const beforeTarget =
      viewMode === "side-by-side" ? sideBeforeRef.current : beforeCanvasRef.current;
    if (!beforeTarget) return;

    renderPhotoToCanvas(photo, beforeTarget, {
      maxEdge: 0,
      displayWidth: displayMetrics.w || undefined,
      displayHeight: displayMetrics.h || undefined,
      devicePixelRatio: displayMetrics.dpr,
      bypassAllLayers: true,
      showMaskOverlays: false,
      skipMetrics: true,
    })
      .then((res) => {
        if (!cancelled && res.width > 0 && res.height > 0) {
          setRenderedSize((prev) =>
            prev.photoId === photo.id && prev.w === res.width && prev.h === res.height
              ? prev
              : { photoId: photo.id, w: res.width, h: res.height }
          );
        }
      })
      .catch((err) => {
        if (!cancelled) console.error("Error en renderizado base:", err);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePhotoId, photoSrc, viewMode, displayMetrics.w, displayMetrics.h, displayMetrics.dpr]);

  const renderKey = useMemo(
    () => (photo ? computePhotoRenderKey(photo, viewMode) : ""),
    [photo, viewMode]
  );

  const latestRenderRef = useRef<{
    photo: PhotoAsset;
    viewMode: ViewMode;
    isInteracting: boolean;
    renderKey: string;
  } | null>(null);
  const wasInteractingRef = useRef(false);

  const scheduleHistogramUpdate = useCallback(
    (sourceCanvas: HTMLCanvasElement | null, immediate = false) => {
      if (histogramTimerRef.current !== null) {
        window.clearTimeout(histogramTimerRef.current);
        histogramTimerRef.current = null;
      }
      if (histogramRafRef.current !== null) {
        window.cancelAnimationFrame(histogramRafRef.current);
        histogramRafRef.current = null;
      }
      if (!sourceCanvas || sourceCanvas.width === 0) return;

      const run = () => {
        const token = ++histogramTokenRef.current;
        histogramRafRef.current = window.requestAnimationFrame(() => {
          histogramRafRef.current = null;
          void computeHistogramAsync(sourceCanvas, 96).then((data) => {
            if (token === histogramTokenRef.current) {
              onHistogramRef.current(data);
            }
          });
          if (scopeModeRef.current === "vectorscope" && onVectorscopeRef.current) {
            const vec = computeVectorscopeFromCanvas(sourceCanvas, 128);
            if (token === histogramTokenRef.current) {
              onVectorscopeRef.current(vec);
            }
          }
        });
      };

      if (immediate) {
        run();
      } else {
        histogramTimerRef.current = window.setTimeout(() => {
          histogramTimerRef.current = null;
          run();
        }, 140);
      }
    },
    []
  );

  // Immediately sample vectorscope when user switches scope mode to "vectorscope"
  useEffect(() => {
    if (scopeMode !== "vectorscope" || !onVectorscopeRef.current) return;
    const src = viewMode === "side-by-side" ? sideAfterRef.current : afterCanvasRef.current;
    if (!src || src.width === 0) return;
    const raf = window.requestAnimationFrame(() => {
      const vec = computeVectorscopeFromCanvas(src, 128);
      onVectorscopeRef.current?.(vec);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [scopeMode, viewMode, renderDebug.version]);

  const scheduleClippingOverlay = useCallback(
    (sourceCanvas: HTMLCanvasElement | null, shadowsOn: boolean, highlightsOn: boolean) => {
      if (clippingRafRef.current !== null) {
        window.cancelAnimationFrame(clippingRafRef.current);
        clippingRafRef.current = null;
      }
      const overlay = clippingCanvasRef.current;
      if (!overlay) return;
      if (!sourceCanvas || (!shadowsOn && !highlightsOn) || sourceCanvas.width === 0) {
        const octx = overlay.getContext("2d");
        octx?.clearRect(0, 0, overlay.width, overlay.height);
        return;
      }

      clippingRafRef.current = window.requestAnimationFrame(() => {
        clippingRafRef.current = null;
        const maxSide = 420;
        const scale =
          Math.max(sourceCanvas.width, sourceCanvas.height) > maxSide
            ? maxSide / Math.max(sourceCanvas.width, sourceCanvas.height)
            : 1;
        const cw = Math.max(1, Math.round(sourceCanvas.width * scale));
        const ch = Math.max(1, Math.round(sourceCanvas.height * scale));
        if (overlay.width !== cw || overlay.height !== ch) {
          overlay.width = cw;
          overlay.height = ch;
        }
        const octx = overlay.getContext("2d", { willReadFrequently: true });
        if (!octx) return;
        octx.clearRect(0, 0, cw, ch);
        octx.drawImage(sourceCanvas, 0, 0, cw, ch);
        const img = octx.getImageData(0, 0, cw, ch);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
          const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
          if (highlightsOn && maxC >= 253) {
            d[i] = 239;
            d[i + 1] = 68;
            d[i + 2] = 68;
            d[i + 3] = 205;
          } else if (shadowsOn && minC <= 2 && maxC <= 6) {
            d[i] = 59;
            d[i + 1] = 130;
            d[i + 2] = 246;
            d[i + 3] = 205;
          } else {
            d[i + 3] = 0;
          }
        }
        octx.putImageData(img, 0, 0);
      });
    },
    []
  );

  // Clean up any pending rAF/timers on unmount
  useEffect(() => {
    return () => {
      if (renderRafRef.current !== null) {
        window.cancelAnimationFrame(renderRafRef.current);
        renderRafRef.current = null;
      }
      if (clippingRafRef.current !== null) {
        window.cancelAnimationFrame(clippingRafRef.current);
        clippingRafRef.current = null;
      }
      if (histogramTimerRef.current !== null) {
        window.clearTimeout(histogramTimerRef.current);
        histogramTimerRef.current = null;
      }
      if (histogramRafRef.current !== null) {
        window.cancelAnimationFrame(histogramRafRef.current);
        histogramRafRef.current = null;
      }
      histogramTokenRef.current += 1;
    };
  }, []);

  // Recompute clipping overlay immediately when toggles change (deferred during active drags)
  useEffect(() => {
    if (isInteracting) return;
    const src = viewMode === "side-by-side" ? sideAfterRef.current : afterCanvasRef.current;
    scheduleClippingOverlay(src, showShadowClipping, showHighlightClipping);
  }, [
    showShadowClipping,
    showHighlightClipping,
    viewMode,
    renderDebug.version,
    isInteracting,
    scheduleClippingOverlay,
  ]);

  // 60 fps rAF render pipeline:
  // - While dragging (`isInteracting`), renders a cached <=1600px proxy with zero metric/histogram readbacks
  // - On `pointerup` (`!isInteracting`), cancels any pending frame and dispatches a full HiDPI pass + histogram
  const viewModeRef = useRef(viewMode);
  const displayMetricsRef = useRef(displayMetrics);
  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);
  useEffect(() => {
    displayMetricsRef.current = displayMetrics;
  }, [displayMetrics]);

  // Zero-re-render live drag channel: draws directly onto GPU WebGL2 proxy in rAF
  useEffect(() => {
    return subscribeLivePhoto((livePhoto) => {
      if (!livePhoto) return;
      if (renderRafRef.current !== null) {
        window.cancelAnimationFrame(renderRafRef.current);
        renderRafRef.current = null;
      }
      const token = ++renderTokenRef.current;
      renderRafRef.current = window.requestAnimationFrame(() => {
        renderRafRef.current = null;
        if (token !== renderTokenRef.current) return;
        const target =
          viewModeRef.current === "side-by-side"
            ? sideAfterRef.current
            : afterCanvasRef.current;
        if (!target) return;
        const dm = displayMetricsRef.current;
        void renderPhotoToCanvas(livePhoto, target, {
          maxEdge: 1600,
          displayWidth: dm.w || undefined,
          displayHeight: dm.h || undefined,
          devicePixelRatio: dm.dpr,
          showMaskOverlays: true,
          bypassAllLayers: false,
          skipMetrics: true,
          isStale: () => token !== renderTokenRef.current,
        }).catch(() => {
          // Next frame or pointerup commit will repaint
        });
      });
    });
  }, []);

  useEffect(() => {
    if (!photo) return;
    const justReleased = wasInteractingRef.current && !isInteracting;
    wasInteractingRef.current = isInteracting;
    latestRenderRef.current = { photo, viewMode, isInteracting, renderKey };

    if (renderRafRef.current !== null) {
      window.cancelAnimationFrame(renderRafRef.current);
      renderRafRef.current = null;
    }

    const scheduledToken = ++renderTokenRef.current;

    const executeRender = async () => {
      renderRafRef.current = null;
      if (scheduledToken !== renderTokenRef.current) return;
      const job = latestRenderRef.current;
      if (!job) return;

      const token = scheduledToken;
      const afterTarget =
        job.viewMode === "side-by-side" ? sideAfterRef.current : afterCanvasRef.current;
      if (!afterTarget) return;

      if (!job.isInteracting) {
        setRendering(true);
      }

      try {
        const result = await renderPhotoToCanvas(job.photo, afterTarget, {
          maxEdge: job.isInteracting ? 1600 : 0,
          displayWidth: displayMetrics.w || undefined,
          displayHeight: displayMetrics.h || undefined,
          devicePixelRatio: displayMetrics.dpr,
          showMaskOverlays: !(
            isPaintingRef.current ||
            (brushRef.current.active &&
              (hasMaskOverlay || generativeFillVisible || hasLiveMaskPixels))
          ),
          bypassAllLayers: false,
          skipMetrics: job.isInteracting,
          renderKey: job.renderKey,
          isStale: () => token !== renderTokenRef.current,
        });
        if (result.stale || token !== renderTokenRef.current) return;

        setIsProxyActive(job.isInteracting);
        if (!job.isInteracting) {
          setRenderedSize((prev) =>
            prev.photoId === job.photo.id &&
            prev.w === result.width &&
            prev.h === result.height
              ? prev
              : { photoId: job.photo.id, w: result.width, h: result.height }
          );
          setLayersApplied(result.layersApplied);
          setRenderDebug({
            version: result.renderVersion,
            modified: result.pixelsModified,
            meanDelta: result.meanDelta,
          });
          // Immediate histogram on pointerup release; debounced (~140ms) for discrete edits
          scheduleHistogramUpdate(afterTarget, justReleased);
        }
      } catch (err) {
        console.error("Error en renderizado:", err);
      } finally {
        if (token === renderTokenRef.current && !job.isInteracting) {
          setRendering(false);
        }
      }
    };

    renderRafRef.current = window.requestAnimationFrame(() => {
      void executeRender();
    });
  }, [
    photo,
    renderKey,
    viewMode,
    isInteracting,
    displayMetrics.w,
    displayMetrics.h,
    displayMetrics.dpr,
    scheduleHistogramUpdate,
    brush.active,
    hasMaskOverlay,
    generativeFillVisible,
    hasLiveMaskPixels,
  ]);

  const computeNormalizedPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = imageFrameRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const safeZoom = Math.max(0.1, zoom);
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
        // Divide by zoom because the ring lives inside the transform: scale(zoom) frame
        localX: (clientX - rect.left) / safeZoom,
        localY: (clientY - rect.top) / safeZoom,
        rectW: rect.width / safeZoom,
        rectH: rect.height / safeZoom,
      };
    },
    [zoom]
  );

  const reportMaskPixels = useCallback(
    (working: HTMLCanvasElement) => {
      const painted = countPaintedMaskPixels(working) >= MASK_MIN_PAINTED_PIXELS;
      if (lastReportedPixelsRef.current !== painted) {
        lastReportedPixelsRef.current = painted;
        setHasLiveMaskPixels(painted);
        onMaskPixelStateChange?.(painted);
      }
      return painted;
    },
    [onMaskPixelStateChange]
  );

  const paintStrokePoint = useCallback(
    (clientX: number, clientY: number, isStart: boolean, altKey?: boolean) => {
      const p = computeNormalizedPointer(clientX, clientY);
      if (!p) return;
      if (isStart && !p.inside) return;

      const working = ensureWorkingMaskCanvas();
      const ctx = working.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      const prev = isStart ? { x: p.normX, y: p.normY } : lastStrokeNormRef.current ?? { x: p.normX, y: p.normY };
      const useAlt = altKey ?? altHeldRef.current;
      const mode: "paint" | "erase" = useAlt
        ? brushRef.current.mode === "paint"
          ? "erase"
          : "paint"
        : brushRef.current.mode;

      drawBrushSegmentOnCanvas(
        ctx,
        working.width,
        working.height,
        prev.x,
        prev.y,
        p.normX,
        p.normY,
        brushRef.current,
        mode
      );

      lastStrokeNormRef.current = { x: p.normX, y: p.normY };
      strokeModifiedRef.current = true;
      renderLiveBrushOverlay(activeMaskRef.current?.feather ?? 0);
      reportMaskPixels(working);

      setBrushCursor({
        x: p.localX,
        y: p.localY,
        minDim: Math.min(p.rectW, p.rectH),
        visible: true,
      });
    },
    [computeNormalizedPointer, ensureWorkingMaskCanvas, renderLiveBrushOverlay, reportMaskPixels]
  );

  const commitActiveStroke = useCallback(() => {
    if (!isPaintingRef.current) return;
    isPaintingRef.current = false;
    activePointerIdRef.current = null;
    lastStrokeNormRef.current = null;
    setIsPainting(false);

    if (!strokeModifiedRef.current) return;
    strokeModifiedRef.current = false;

    const working = workingMaskCanvasRef.current;
    const baseMask = activeMaskRef.current;
    if (!working || !baseMask || !onMaskCommit) return;

    const dataUrl = working.toDataURL("image/png");
    const painted = countPaintedMaskPixels(working) >= MASK_MIN_PAINTED_PIXELS;
    const nextRevision = baseMask.revision + 1;
    const nextKey = `${activeLayerIdRef.current ?? "none"}:${nextRevision}:${dataUrl.length}`;
    // Prevent re-loading our own serialized mask right after committing
    lastSyncedMaskKeyRef.current = nextKey;
    lastReportedPixelsRef.current = painted;
    setHasLiveMaskPixels(painted);
    onMaskPixelStateChange?.(painted);

    onMaskCommit(
      {
        ...baseMask,
        width: working.width,
        height: working.height,
        enabled: true,
        source: "brush",
        dataUrl,
        overlayVisible: true,
        revision: nextRevision,
      },
      painted
    );
  }, [onMaskCommit, onMaskPixelStateChange]);

  // Global mouse/touch handlers for split drag & pan
  useEffect(() => {
    if (!isDraggingSplit && !isPanning) return;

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
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      if (isDraggingSplit && imageFrameRef.current) {
        if (e.cancelable) e.preventDefault();
        const rect = imageFrameRef.current.getBoundingClientRect();
        const next = clamp(((touch.clientX - rect.left) / rect.width) * 100, 0, 100);
        onSplitChange(next);
      }
    };

    const handleUp = () => {
      setIsDraggingSplit(false);
      setIsPanning(false);
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("touchend", handleUp);
    window.addEventListener("touchcancel", handleUp);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleUp);
      window.removeEventListener("touchcancel", handleUp);
    };
  }, [isDraggingSplit, isPanning, onSplitChange, setPan]);

  // Native non-passive wheel listener so zoom never triggers passive preventDefault errors
  const hasPhoto = Boolean(photo);
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || !hasPhoto) return;

    const onWheel = (e: WheelEvent) => {
      if (e.cancelable) e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setZoom((z) => clamp(Number((z * factor).toFixed(2)), 0.5, 4));
    };

    stageEl.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      stageEl.removeEventListener("wheel", onWheel);
    };
  }, [hasPhoto, setZoom]);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Smart 100% toggle: zooms to 2x anchored on cursor (or face region 0.5, 0.34), toggles back to Fit
  const toggleSmartZoomAtPoint = (clientX?: number, clientY?: number) => {
    if (zoom > 1.05) {
      resetView();
      return;
    }
    const targetZoom = 2;
    const frame = imageFrameRef.current;
    if (!frame) {
      setZoom(targetZoom);
      setPan({ x: 0, y: 0 });
      return;
    }
    const rect = frame.getBoundingClientRect();
    const clickX = clientX !== undefined ? clientX : rect.left + rect.width * 0.5;
    const clickY = clientY !== undefined ? clientY : rect.top + rect.height * 0.34;
    const offsetX = rect.left + rect.width * 0.5 - clickX;
    const offsetY = rect.top + rect.height * 0.5 - clickY;
    const maxPanX = rect.width * 0.65;
    const maxPanY = rect.height * 0.65;
    setZoom(targetZoom);
    setPan({
      x: clamp(Math.round(offsetX * (targetZoom - 1)), -maxPanX, maxPanX),
      y: clamp(Math.round(offsetY * (targetZoom - 1)), -maxPanY, maxPanY),
    });
  };

  const activeBrushPx = Math.max(8, brush.size * brushCursor.minDim);

  const canBrushNow = brush.active && !spaceHeld && viewMode !== "side-by-side" && Boolean(photo);

  const handleFramePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (huePickerActive && onPickHueColor && !spaceHeld) {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        const p = computeNormalizedPointer(e.clientX, e.clientY);
        const canvas = afterCanvasRef.current;
        if (p && p.inside && canvas && canvas.width > 0 && canvas.height > 0) {
          e.preventDefault();
          e.stopPropagation();
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            const cx = Math.min(canvas.width - 1, Math.max(0, Math.round(p.normX * (canvas.width - 1))));
            const cy = Math.min(canvas.height - 1, Math.max(0, Math.round(p.normY * (canvas.height - 1))));
            const x0 = Math.max(0, cx - 1);
            const y0 = Math.max(0, cy - 1);
            const sw = Math.min(canvas.width - x0, cx + 1 - x0 + 1);
            const sh = Math.min(canvas.height - y0, cy + 1 - y0 + 1);
            try {
              const d = ctx.getImageData(x0, y0, sw, sh).data;
              let sr = 0;
              let sg = 0;
              let sb = 0;
              const n = Math.max(1, sw * sh);
              for (let i = 0; i < d.length; i += 4) {
                sr += d[i];
                sg += d[i + 1];
                sb += d[i + 2];
              }
              onPickHueColor([
                Math.round(sr / n),
                Math.round(sg / n),
                Math.round(sb / n),
              ]);
            } catch {
              // ignore readback errors
            }
          }
          return;
        }
      }
      if (spaceHeld || !canBrushNow) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic events may lack an active pointer ID
      }
      activePointerIdRef.current = e.pointerId;
      isPaintingRef.current = true;
      strokeModifiedRef.current = false;
      setIsPainting(true);
      paintStrokePoint(e.clientX, e.clientY, true, e.altKey);
    },
    [canBrushNow, computeNormalizedPointer, huePickerActive, onPickHueColor, paintStrokePoint, spaceHeld]
  );

  const handleFramePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!canBrushNow) {
        setBrushCursor((c) => (c.visible ? { ...c, visible: false } : c));
        return;
      }
      if (
        isPaintingRef.current &&
        (activePointerIdRef.current === null ||
          activePointerIdRef.current === e.pointerId)
      ) {
        e.preventDefault();
        paintStrokePoint(e.clientX, e.clientY, false, e.altKey);
      } else {
        const p = computeNormalizedPointer(e.clientX, e.clientY);
        if (p) {
          setBrushCursor({
            x: p.localX,
            y: p.localY,
            minDim: Math.min(p.rectW, p.rectH),
            visible: true,
          });
        }
      }
    },
    [canBrushNow, computeNormalizedPointer, paintStrokePoint]
  );

  const handleFramePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (
        isPaintingRef.current &&
        (activePointerIdRef.current === null ||
          activePointerIdRef.current === e.pointerId)
      ) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore if not captured
        }
        commitActiveStroke();
      }
    },
    [commitActiveStroke]
  );

  const handleFramePointerCancel = useCallback(() => {
    if (isPaintingRef.current) {
      commitActiveStroke();
    }
  }, [commitActiveStroke]);

  const handleFramePointerLeave = useCallback(() => {
    if (!isPaintingRef.current) {
      setBrushCursor((c) => ({ ...c, visible: false }));
    }
  }, []);

  // Empty guided state
  if (!photo) {
    return (
      <div
        className={`c1-backdrop-grid relative flex min-h-0 flex-1 flex-col items-center justify-center p-8 transition-colors ${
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
          className={`flex max-w-md flex-col items-center rounded-[15px] border border-dashed px-8 py-9 text-center transition-colors ${
            isDragOverFile
              ? "border-[#fc5f2b] bg-[#1a1a1a]"
              : "border-white/[0.12] bg-[#1a1a1a]"
          }`}
        >
          <div className="mb-3.5 flex h-10 w-10 items-center justify-center rounded-[7.5px] border border-white/[0.06] bg-[#121212] text-[#fc5f2b]">
            <ImagePlus className="h-4 w-4" />
          </div>
          <h2 className="text-[15px] font-normal tracking-[-0.02em] text-[#f4f4f5]">
            Arrastra tus fotografías para empezar
          </h2>
          <p className="mt-1 text-[12.5px] tracking-[-0.005em] text-[#71717a]">
            JPG, PNG y WEBP. Flujo no destructivo guardado localmente.
          </p>
          <div className="mt-5 flex items-center gap-2">
            <button
              type="button"
              onClick={onImportClick}
              className="flex items-center gap-1.5 rounded-full bg-[#fc5f2b] px-4 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#ff7142]"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Importar fotos
            </button>
            <button
              type="button"
              onClick={onLoadSamples}
              className="flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#121212] px-3.5 py-1.5 text-[12px] font-normal text-[#e4e4e7] transition-colors hover:border-white/[0.24]"
            >
              <Sparkles className="h-3 w-3 text-[#fc5f2b]" />
              Cargar muestra
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#121212] select-none">
      {/* Main Interactive Stage */}
      <div
        ref={stageRef}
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
        className={`c1-backdrop-grid relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2 pb-12 pt-2 lg:px-5 lg:pb-14 lg:pt-4 ${
          canBrushNow || zoom > 1 || isPanning ? "touch-none" : "touch-manipulation"
        } ${
          spaceHeld || isPanning
            ? isPanning
              ? "cursor-grabbing"
              : "cursor-grab"
            : huePickerActive
              ? "cursor-crosshair"
              : canBrushNow
                ? "cursor-none"
                : zoom > 1
                  ? "cursor-grab"
                  : "cursor-default"
        }`}
      >
        {/* Discreet Preset Hover Preview indicator */}
        {isPresetPreview && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full border border-[#fc5f2b]/50 bg-[#1a1a1a]/92 px-3 py-1 font-mono text-[10.5px] tracking-[-0.006em] text-[#fc5f2b] backdrop-blur-md">
            Vista previa preset
          </div>
        )}

        {/* Discreet Hue Eyedropper indicator */}
        {huePickerActive && !isPresetPreview && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full border border-[#fc5f2b]/55 bg-[#1a1a1a]/92 px-3 py-1 font-mono text-[10.5px] tracking-[-0.006em] text-[#fc5f2b] backdrop-blur-md">
            Cuentagotas · Haz clic en un color de la foto
          </div>
        )}

        {/* Drag-file overlay */}
        {isDragOverFile && (
          <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-[15px] border border-dashed border-[#fc5f2b] bg-[#121212]/75 backdrop-blur-[2px]">
            <div className="flex items-center gap-2 rounded-[15px] border border-white/[0.06] bg-[#1a1a1a] px-4 py-2 text-[12.5px] font-medium text-[#f4f4f5] shadow-[0_2px_2px_rgba(0,0,0,0.05)]">
              <ImagePlus className="h-4 w-4 text-[#fc5f2b]" />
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
              <div className="relative flex h-full items-center justify-center overflow-hidden rounded-[4px] border border-white/[0.06] bg-[#0d0d0d]">
                <canvas
                  ref={sideBeforeRef}
                  className="max-h-full max-w-full object-contain"
                />
                <span className="pointer-events-none absolute left-2.5 top-2 font-mono text-[10.5px] font-normal tracking-[-0.006em] text-[#f5f5f5]/70 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  Antes
                </span>
              </div>
              <div className="relative flex h-full items-center justify-center overflow-hidden rounded-[4px] border border-white/[0.06] bg-[#0d0d0d]">
                <canvas
                  ref={sideAfterRef}
                  data-render-version={renderDebug.version}
                  data-layers-applied={layersApplied}
                  data-pixels-modified={String(renderDebug.modified)}
                  data-mean-delta={renderDebug.meanDelta.toFixed(2)}
                  data-proxy-active={String(isProxyActive)}
                  data-dpr={String(displayMetrics.dpr)}
                  data-buffer-size={`${renderedSize.w}x${renderedSize.h}`}
                  className="max-h-full max-w-full object-contain"
                />
                <span className="pointer-events-none absolute left-2.5 top-2 font-mono text-[10.5px] font-normal tracking-[-0.006em] text-[#f5f5f5]/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  Después
                </span>
              </div>
            </div>
          ) : (() => {
            const frameW =
              renderedSize.photoId === photo.id && renderedSize.w > 0
                ? renderedSize.w
                : photo.width || renderedSize.w || 1;
            const frameH =
              renderedSize.photoId === photo.id && renderedSize.h > 0
                ? renderedSize.h
                : photo.height || renderedSize.h || 1;
            const frameAspect = frameW / Math.max(1, frameH);
            const hasStage = displayMetrics.w > 0 && displayMetrics.h > 0;
            const stageAspect = hasStage ? displayMetrics.w / Math.max(1, displayMetrics.h) : frameAspect;
            const fitStyle: React.CSSProperties = hasStage
              ? frameAspect > stageAspect
                ? {
                    width: `${Math.max(1, Math.round(displayMetrics.w))}px`,
                    height: `${Math.max(1, Math.round(displayMetrics.w / frameAspect))}px`,
                  }
                : {
                    width: `${Math.max(1, Math.round(displayMetrics.h * frameAspect))}px`,
                    height: `${Math.max(1, Math.round(displayMetrics.h))}px`,
                  }
              : {
                  aspectRatio: `${frameW} / ${frameH}`,
                  maxHeight: "100%",
                  maxWidth: "100%",
                };

            const showLiveOverlay =
              !showOriginal &&
              (isPainting ||
                (brush.active &&
                  (hasMaskOverlay || generativeFillVisible || hasLiveMaskPixels)));

            return (
            <div
              ref={imageFrameRef}
              onPointerDown={handleFramePointerDown}
              onPointerMove={handleFramePointerMove}
              onPointerUp={handleFramePointerUp}
              onPointerCancel={handleFramePointerCancel}
              onPointerLeave={handleFramePointerLeave}
              onDoubleClick={(e) => {
                if (canBrushNow || spaceHeld) return;
                toggleSmartZoomAtPoint(e.clientX, e.clientY);
              }}
              className={`relative box-content flex items-center justify-center overflow-hidden rounded-[4px] border border-white/[0.06] bg-[#0d0d0d] ${
                canBrushNow ? "touch-none" : ""
              }`}
              style={fitStyle}
            >
              {/* After (full composited stack) */}
              <canvas
                ref={afterCanvasRef}
                data-render-version={renderDebug.version}
                data-layers-applied={layersApplied}
                data-pixels-modified={String(renderDebug.modified)}
                data-mean-delta={renderDebug.meanDelta.toFixed(2)}
                data-proxy-active={String(isProxyActive)}
                data-dpr={String(displayMetrics.dpr)}
                data-buffer-size={`${renderedSize.w}x${renderedSize.h}`}
                className="block h-full w-full object-contain"
              />

              {/* Live synchronous coral mask overlay while painting or in Relleno IA / brush mode */}
              <canvas
                ref={brushOverlayCanvasRef}
                id="brush-mask-overlay-canvas"
                aria-hidden="true"
                data-has-pixels={String(hasLiveMaskPixels)}
                className={`pointer-events-none absolute inset-0 z-10 block h-full w-full object-contain transition-opacity duration-75 ${
                  showLiveOverlay ? "opacity-100" : "opacity-0"
                }`}
              />

              {/* Non-destructive Clipping Overlay (Shadows blue / Highlights red) */}
              <canvas
                ref={clippingCanvasRef}
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 block h-full w-full object-contain ${
                  (showShadowClipping || showHighlightClipping) && !showOriginal
                    ? "opacity-100"
                    : "opacity-0"
                }`}
                style={{
                  clipPath:
                    viewMode === "split" ? `inset(0 0 0 ${splitPosition}%)` : undefined,
                }}
              />

              {/* Before (untouched RAW clipped to left side in split mode or full when comparing Antes) */}
              <canvas
                ref={beforeCanvasRef}
                className={`pointer-events-none absolute inset-0 block h-full w-full object-contain ${
                  showOriginal || viewMode === "split" ? "opacity-100" : "opacity-0"
                }`}
                style={{
                  clipPath: showOriginal
                    ? undefined
                    : viewMode === "split"
                      ? `inset(0 ${100 - splitPosition}% 0 0)`
                      : undefined,
                }}
              />

              {/* Split comparator handle */}
              {viewMode === "split" && !showOriginal && (
                <>
                  <div
                    className="pointer-events-none absolute inset-y-0 z-10 w-[1px] bg-white/75"
                    style={{ left: `${splitPosition}%` }}
                  />
                  <button
                    type="button"
                    aria-label="Deslizador de comparación Antes y Después"
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setIsDraggingSplit(true);
                    }}
                    onTouchStart={(e) => {
                      e.stopPropagation();
                      setIsDraggingSplit(true);
                    }}
                    className="absolute top-1/2 z-20 flex h-8 w-5 -translate-x-1/2 -translate-y-1/2 touch-none cursor-ew-resize items-center justify-center rounded-[5px] border border-white/40 bg-[#1a1a1a]/90 text-[#f4f4f5] backdrop-blur-sm transition-colors hover:border-[#fc5f2b] hover:text-[#fc5f2b] lg:h-7 lg:w-4"
                    style={{ left: `${splitPosition}%` }}
                  >
                    <span className="flex items-center gap-[2px]">
                      <span className="h-2.5 w-[1px] bg-current" />
                      <span className="h-2.5 w-[1px] bg-current" />
                    </span>
                  </button>

                  <span className="pointer-events-none absolute left-2.5 top-2 z-10 font-mono text-[11px] font-normal tracking-[-0.006em] text-[#f4f4f5]/65 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                    Antes
                  </span>
                  <span className="pointer-events-none absolute right-2.5 top-2 z-10 font-mono text-[11px] font-normal tracking-[-0.006em] text-[#fc5f2b]/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                    Después
                  </span>
                </>
              )}

              {showOriginal && (
                <span className="pointer-events-none absolute left-2.5 top-2 z-20 font-mono text-[11px] font-normal tracking-[-0.006em] text-[#f4f4f5] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  Original{toggleOriginal ? " (\\)" : ""}
                </span>
              )}

              {/* Live Brush Cursor Ring */}
              {canBrushNow && brushCursor.visible && (
                <div
                  className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border"
                  style={{
                    left: `${brushCursor.x}px`,
                    top: `${brushCursor.y}px`,
                    width: `${activeBrushPx}px`,
                    height: `${activeBrushPx}px`,
                    borderColor: effectiveBrushMode === "paint" ? "#f4f4f5" : "#fc5f2b",
                    boxShadow: "0 0 0 1px rgba(0,0,0,0.65)",
                  }}
                />
              )}
            </div>
            );
          })()}
        </div>

        {/* Discreet corner render spinner */}
        {rendering && (
          <div
            aria-label="Procesando imagen"
            className="pointer-events-none absolute right-3 top-3 z-20 flex h-5 w-5 items-center justify-center"
          >
            <Loader2 className="h-3 w-3 animate-spin text-[#fc5f2b]" />
          </div>
        )}

        {/* Photoshop-style Generative Fill Floating Prompt Bar */}
        {onGenerativeFillSubmit && onGenerativeFillDismissError && (
          <GenerativeFillBar
            visible={generativeFillVisible}
            generating={generativeFillLoading}
            error={generativeFillError}
            hasMask={hasLiveMaskPixels || hasPaintedMask}
            brushMode={effectiveBrushMode}
            brushSize={brush.size}
            onBrushModeChange={onBrushModeChange}
            onBrushSizeChange={onBrushSizeChange}
            onClearMask={onClearMask}
            onGenerate={onGenerativeFillSubmit}
            onDismissError={onGenerativeFillDismissError}
            onClose={onGenerativeFillClose}
          />
        )}

        {/* Contained Floating Pill Toolbar (#1a1a1a, rounded-[15px]) */}
        <div className="absolute bottom-2 left-1/2 z-20 flex max-w-[calc(100%-16px)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-[15px] border border-white/[0.06] bg-[#1a1a1a]/95 px-2 py-1 shadow-[0_2px_2px_rgba(0,0,0,0.05)] backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:bottom-3 lg:gap-1 lg:px-2.5 lg:py-1.5">
          <span className="hidden max-w-[110px] truncate pr-1 font-mono text-[11px] font-normal tracking-[-0.006em] text-[#71717a] lg:inline">
            {photo.width}×{photo.height}
          </span>
          <span className="hidden font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums text-[#71717a] md:inline">
            {layersApplied}L
          </span>
          {process.env.NODE_ENV !== "production" && (
            <span
              title={`ImageData Δ=${renderDebug.meanDelta.toFixed(2)} (${renderDebug.modified ? "modificado" : "sin cambios"})`}
              className="hidden font-mono text-[10px] font-normal tracking-[-0.006em] tabular-nums text-[#fc5f2b]/80 md:inline"
            >
              v{renderDebug.version}
            </span>
          )}

          <div className="mx-1 hidden h-3.5 w-[1px] bg-white/[0.08] md:block" />

          {viewMode !== "side-by-side" && (
            <button
              type="button"
              id="btn-hold-before"
              onClick={() => setToggleOriginal((prev) => !prev)}
              title="Alternar Antes / Después (tecla \ o mantener Q)"
              className={`touch-none rounded-[7.5px] px-2 py-1 text-[11.5px] font-normal tracking-[-0.005em] transition-colors ${
                showOriginal
                  ? "bg-[#fc5f2b]/18 text-[#fc5f2b]"
                  : "text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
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
            className={`inline-flex items-center gap-1 rounded-[7.5px] px-2 py-1 text-[11.5px] font-normal tracking-[-0.005em] transition-colors ${
              hasMaskOverlay
                ? "bg-[#fc5f2b]/18 text-[#fc5f2b]"
                : "text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
            }`}
          >
            <Eye className="h-3 w-3" strokeWidth={1.5} />
            <span>Máscara</span>
          </button>

          {onOpenGenerativeFill && (
            <button
              type="button"
              id="btn-canvas-generative-fill"
              onClick={onOpenGenerativeFill}
              title="Activar Pincel de máscara y abrir Relleno IA (Gemini)"
              className={`studio-press inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[7.5px] border px-2 py-1 text-[11.5px] font-medium tracking-[-0.005em] transition-colors ${
                generativeFillVisible
                  ? "border-[#fc5f2b]/70 bg-[#fc5f2b]/22 text-[#fc5f2b]"
                  : "border-[#fc5f2b]/45 bg-[#fc5f2b]/12 text-[#fc5f2b] hover:bg-[#fc5f2b]/20"
              }`}
            >
              <Sparkles className="h-3 w-3 shrink-0" strokeWidth={1.5} />
              <span>Relleno IA</span>
            </button>
          )}

          {brush.active && (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[7.5px] bg-[#fc5f2b]/14 px-2 py-0.5 text-[11px] text-[#fc5f2b]">
              <Brush className="h-2.5 w-2.5 shrink-0" strokeWidth={1.5} />
              {effectiveBrushMode === "paint" ? "Pincel +" : "Borrador −"}
            </span>
          )}
          {spaceHeld && (
            <span className="inline-flex items-center gap-1 px-1.5 text-[11px] text-[#fc5f2b]">
              <Hand className="h-3 w-3" strokeWidth={1.5} /> Mover
            </span>
          )}

          <div className="mx-1 h-3.5 w-[1px] bg-white/[0.08]" />

          <span className="sr-only">{providerLabel}</span>

          <button
            type="button"
            onClick={() => setZoom((z) => clamp(Number((z - 0.25).toFixed(2)), 0.5, 4))}
            aria-label="Alejar"
            title="Alejar"
            className="flex h-6 w-6 items-center justify-center rounded-[7.5px] text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
          >
            <ZoomOut className="h-3 w-3" strokeWidth={1.5} />
          </button>
          <span className="w-11 text-center font-mono text-[11px] font-normal tracking-[-0.006em] tabular-nums text-[#f4f4f5]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => clamp(Number((z + 0.25).toFixed(2)), 0.5, 4))}
            aria-label="Acercar"
            title="Acercar"
            className="flex h-6 w-6 items-center justify-center rounded-[7.5px] text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
          >
            <ZoomIn className="h-3 w-3" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            id="btn-smart-zoom"
            onClick={() => toggleSmartZoomAtPoint()}
            title="Alternar entre 200% (2×) y Ajustar al lienzo (Fit) · doble clic en la foto"
            className={`shrink-0 rounded-[7.5px] px-2 py-0.5 font-mono text-[11px] font-normal tracking-[-0.006em] transition-colors ${
              zoom > 1.05
                ? "text-[#fc5f2b]"
                : "text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
            }`}
          >
            {zoom > 1.05 ? "Fit" : "2×"}
          </button>
          {(pan.x !== 0 || pan.y !== 0 || (zoom !== 1 && zoom <= 1.05)) && (
            <button
              type="button"
              onClick={resetView}
              aria-label="Restablecer vista"
              title="Restablecer vista"
              className="flex h-6 w-6 items-center justify-center rounded-[7.5px] text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f4f4f5]"
            >
              <RotateCcw className="h-2.5 w-2.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
