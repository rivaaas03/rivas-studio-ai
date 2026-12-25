"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Images, Layers, Loader2, SlidersHorizontal } from "lucide-react";
import {
  AdjustmentBlockSelection,
  BrushToolState,
  ClipboardAdjustments,
  ColorEditorParams,
  ColorWheelId,
  ColorWheelValue,
  CurveChannel,
  CurvePoint,
  DetailParams,
  DevelopParams,
  EditorLayer,
  EffectsParams,
  ExportFormat,
  HistogramData,
  HueCurveChannel,
  HueCurvePoint,
  InspectorMode,
  LayerMask,
  LayerType,
  PhotoAsset,
  ScopeMode,
  SkinRetouchStage,
  StudioPreset,
  StudioProject,
  SyncOptions,
  ToastItem,
  ViewMode,
  ZoneId,
  ZoneParamsMap,
} from "@/types/editor";
import {
  DEFAULT_BRUSH,
  DEFAULT_DETAIL,
  DEFAULT_DEVELOP,
  DEFAULT_EFFECTS,
  DEFAULT_ZONE_PARAMS,
  LAYER_TYPE_META,
  cloneColorEditor,
  cloneColorWheels,
  cloneCurves,
  cloneLayerForSync,
  createDefaultColorEditor,
  createDefaultColorWheels,
  createDefaultLayer,
} from "@/engine/defaults";
import { createDefaultCurves } from "@/engine/curveUtils";
import {
  addHueCurvePoint,
  cloneHueCurves,
  createDefaultHueCurves,
  rgbToHslNorm,
} from "@/engine/hueCurveUtils";
import { fillMask, hasPaintedMaskPixels, invertMask } from "@/engine/maskUtils";
import {
  clearSurgicalSkinMaskCache,
  generateSurgicalSkinMasks,
  pruneSurgicalSkinMaskCache,
  segmentImageZone,
  setSegmentationProviderMode,
} from "@/engine/segmentationEngine";
import {
  BUILTIN_PRESETS,
  createPresetFromLayer,
  loadCustomPresets,
  saveCustomPresets,
} from "@/engine/presets";
import {
  clearRenderCaches,
  exportRenderedPhoto,
  prefetchPhotoWithProxy,
  pruneRenderCaches,
} from "@/engine/renderEngine";
import { clearLivePhoto, publishLivePhoto } from "@/engine/livePreviewChannel";
import { buildSampleProject } from "@/engine/sampleSession";
import {
  clearStoredProject,
  loadProjectFromLocalStorage,
  parseProjectJson,
  saveProjectToLocalStorage,
  serializeProject,
} from "@/engine/storage";
import {
  clamp,
  compressImportedImage,
  downloadDataUrl,
  downloadTextFile,
  readFileAsDataUrl,
  slugifyFilename,
  uid,
} from "@/lib/utils";
import { TopBar } from "./TopBar";
import { useAuth } from "./AuthProvider";
import { AI_ACTION_COSTS } from "@/lib/supabaseClient";
import { LayerStackPanel } from "./LayerStackPanel";
import { CanvasViewport } from "./CanvasViewport";
import { Filmstrip } from "./Filmstrip";
import { InspectorPanel } from "./InspectorPanel";
import { ExportModal } from "./ExportModal";
import { SyncModal } from "./SyncModal";
import { PasteAdjustmentsModal } from "./PasteAdjustmentsModal";
import { ToastStack } from "./Toast";
import { StudioInteractionContext } from "./PrecisionSlider";

/**
 * Resolves the active layer targeted by the Inspector and adjustment handlers.
 * Prefers the explicitly selected layer, otherwise falls back to the bottom-most
 * unmasked global color layer (e.g. "Revelado Base") so adjustments never land
 * accidentally on a tiny masked AI zone like "Ojos — Mirada".
 */
function resolveTargetLayer(photo: PhotoAsset): EditorLayer | null {
  if (photo.layers.length === 0) return null;
  if (photo.selectedLayerId) {
    const match = photo.layers.find((l) => l.id === photo.selectedLayerId);
    if (match) return match;
  }
  const globalColor = photo.layers.find(
    (l) => l.type === "color" && !(l.mask.enabled && l.mask.dataUrl)
  );
  return globalColor ?? photo.layers[photo.layers.length - 1] ?? null;
}

export function StudioEditor() {
  const {
    user,
    accessToken,
    credits,
    openAuthModal,
    refreshCredits,
    setCredits,
    signOut,
  } = useAuth();
  const [project, setProject] = useState<StudioProject | null>(null);
  const [booting, setBooting] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("result");
  const [splitPosition, setSplitPosition] = useState(50);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [inspectorMode, setInspectorMode] = useState<InspectorMode>("develop");
  const [modeHistoryMeta, setModeHistoryMeta] = useState<Record<string, boolean>>({});
  const [mobileTab, setMobileTab] = useState<"adjust" | "layers" | "sessions">("adjust");
  const [histogram, setHistogram] = useState<HistogramData | null>(null);
  const [scopeMode, setScopeMode] = useState<ScopeMode>("histogram");
  const [vectorscope, setVectorscope] = useState<Uint8Array | null>(null);
  const [hueCurveChannel, setHueCurveChannel] = useState<HueCurveChannel>("hueVsHue");
  const [huePickerActive, setHuePickerActive] = useState(false);
  const [brush, setBrush] = useState<BrushToolState>(DEFAULT_BRUSH);
  const [segmentingZone, setSegmentingZone] = useState<ZoneId | null>(null);
  const [isInteracting, setIsInteracting] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [clipboardAdj, setClipboardAdj] = useState<ClipboardAdjustments | null>(null);
  const [pasteModal, setPasteModal] = useState<{
    open: boolean;
    mode: "copy" | "paste";
  }>({ open: false, mode: "copy" });
  const [showShadowClipping, setShowShadowClipping] = useState(false);
  const [showHighlightClipping, setShowHighlightClipping] = useState(false);
  const [previewPreset, setPreviewPreset] = useState<StudioPreset | null>(null);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "warning" | "idle">("idle");
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [aiMode, setAiMode] = useState<"mediapipe" | "simulated">("mediapipe");
  const [customPresets, setCustomPresets] = useState<StudioPreset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [maskHistoryMeta, setMaskHistoryMeta] = useState<
    Record<string, { canUndo: boolean; canRedo: boolean }>
  >({});
  const [genFillLoading, setGenFillLoading] = useState(false);
  const [genFillError, setGenFillError] = useState<string | null>(null);
  const [genFillDismissed, setGenFillDismissed] = useState(false);
  const [genFillForceOpen, setGenFillForceOpen] = useState(false);
  const [hasPaintedMask, setHasPaintedMask] = useState(false);
  const [genFillMask, setGenFillMask] = useState<LayerMask | null>(null);
  const segmentingZoneRef = useRef<ZoneId | null>(null);
  const [skinRetouchStage, setSkinRetouchStage] = useState<SkinRetouchStage>("idle");
  const skinRetouchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (skinRetouchTimerRef.current !== null) {
        window.clearTimeout(skinRetouchTimerRef.current);
      }
    };
  }, []);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const activeProviderId =
    aiMode === "mediapipe" ? "mediapipe-tasks-vision" : "rivas-simulated-v1";
  const pendingZoneCreateRef = useRef<Set<ZoneId>>(new Set());
  // Per-layer mask undo/redo snapshot stacks kept in memory (up to 24 snapshots each)
  const maskHistoryRef = useRef<
    Map<string, { undo: string[]; redo: string[] }>
  >(new Map());
  // Per-photo lightweight JSON adjustment & layer stack undo/redo snapshots (max 50 steps)
  const MAX_HISTORY_STEPS = 50;
  const layerHistoryRef = useRef<
    Map<
      string,
      {
        undo: Array<{ layers: EditorLayer[]; selectedLayerId: string | null }>;
        redo: Array<{ layers: EditorLayer[]; selectedLayerId: string | null }>;
      }
    >
  >(new Map());
  const lastGlobalHistoryRef = useRef<{ photoId: string; ts: number } | null>(null);
  // Tracks any blob: object URLs created inside /studio so they are strictly revoked
  const blobUrlsRef = useRef<Set<string>>(new Set());
  // Per-(layerId:inspectorMode) pure-JSON previous-state stacks (max 50 steps)
  const modeHistoryRef = useRef<Map<string, EditorLayer[]>>(new Map());
  const lastModePushRef = useRef<{ key: string; ts: number } | null>(null);

  // Release all GPU/RAM caches, histories, and blob URLs on leaving /studio
  useEffect(() => {
    const maskHist = maskHistoryRef.current;
    const layerHist = layerHistoryRef.current;
    const modeHist = modeHistoryRef.current;
    const blobs = blobUrlsRef.current;
    const pendingZones = pendingZoneCreateRef.current;
    return () => {
      clearLivePhoto();
      clearRenderCaches();
      clearSurgicalSkinMaskCache();
      maskHist.clear();
      layerHist.clear();
      modeHist.clear();
      pendingZones.clear();
      for (const url of blobs) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore invalid blob URLs
        }
      }
      blobs.clear();
    };
  }, []);

  const allPresets = useMemo(
    () => [...customPresets, ...BUILTIN_PRESETS],
    [customPresets]
  );

  const pushToast = useCallback(
    (message: string, tone: ToastItem["tone"] = "info") => {
      const id = uid("toast");
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  // Initial load: localStorage sidecar + custom presets -> fallback to bundled sample session
  useEffect(() => {
    let active = true;
    (async () => {
      const savedPresets = loadCustomPresets();
      const saved = loadProjectFromLocalStorage();
      if (saved && saved.photos.length > 0) {
        if (active) {
          setCustomPresets(savedPresets);
          setProject(saved);
          setSaveStatus("saved");
          setBooting(false);
        }
        return;
      }
      const sample = await buildSampleProject();
      if (active) {
        setCustomPresets(savedPresets);
        setProject(sample);
        setSaveStatus("saved");
        setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Global safety net so proxy drag mode can never stay stuck if a pointerup fires off-element
  const handleInteractionChangeRef = useRef<((dragging: boolean) => void) | null>(null);
  useEffect(() => {
    if (!isInteracting) return;
    const endInteraction = () => {
      if (handleInteractionChangeRef.current) {
        handleInteractionChangeRef.current(false);
      } else {
        clearLivePhoto();
        setIsInteracting(false);
      }
    };
    window.addEventListener("pointerup", endInteraction, true);
    window.addEventListener("pointercancel", endInteraction, true);
    window.addEventListener("blur", endInteraction);
    return () => {
      window.removeEventListener("pointerup", endInteraction, true);
      window.removeEventListener("pointercancel", endInteraction, true);
      window.removeEventListener("blur", endInteraction);
    };
  }, [isInteracting]);

  // Debounced autosave to localStorage (paused during active drags to prevent stutter)
  const hasHydratedRef = useRef(false);
  useEffect(() => {
    if (!project || booting || isInteracting) return;
    const savingTimer = hasHydratedRef.current
      ? window.setTimeout(() => setSaveStatus("saving"), 0)
      : null;
    hasHydratedRef.current = true;
    const timer = window.setTimeout(() => {
      const res = saveProjectToLocalStorage(project);
      if (res.ok) {
        setSaveStatus("saved");
      } else if (res.reason === "quota") {
        setSaveStatus("warning");
      } else {
        setSaveStatus("idle");
      }
    }, 500);
    return () => {
      if (savingTimer !== null) window.clearTimeout(savingTimer);
      window.clearTimeout(timer);
    };
  }, [project, booting, isInteracting]);

  const activePhoto = useMemo(
    () =>
      project?.photos.find((p) => p.id === project.activePhotoId) ??
      project?.photos[0] ??
      null,
    [project]
  );

  // Strict 5-photo neighbor window cache (active + 2 prev + 2 next) for 0ms navigation without RAM bloat
  useEffect(() => {
    if (!project || project.photos.length === 0) return;
    const idx = project.photos.findIndex((p) => p.id === activePhoto?.id);
    if (idx < 0) return;

    const neighbors = [
      project.photos[idx - 2],
      project.photos[idx - 1],
      project.photos[idx],
      project.photos[idx + 1],
      project.photos[idx + 2],
    ].filter((p): p is PhotoAsset => Boolean(p));

    const keepSrcs = new Set<string>();
    const keepLayerIds = new Set<string>();
    const keepMaskDataUrls = new Set<string>();

    for (const p of neighbors) {
      keepSrcs.add(p.src);
      for (const l of p.layers) {
        keepLayerIds.add(l.id);
        if (l.aiFill?.imageDataUrl) keepSrcs.add(l.aiFill.imageDataUrl);
        if (l.mask.dataUrl) keepMaskDataUrls.add(l.mask.dataUrl);
      }
    }

    pruneRenderCaches(keepSrcs, keepLayerIds, keepMaskDataUrls);
    pruneSurgicalSkinMaskCache(keepSrcs);

    // Warm decoded ImageBitmap + 1600px proxy during idle time so arrow navigation & first drag are instant
    const adjacent = [
      project.photos[idx - 1],
      project.photos[idx + 1],
      project.photos[idx - 2],
      project.photos[idx + 2],
    ].filter((p): p is PhotoAsset => Boolean(p));
    if (adjacent.length === 0) return;

    const runPrefetch = () => {
      for (const adj of adjacent) {
        prefetchPhotoWithProxy(adj.src, 1600);
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(runPrefetch, { timeout: 600 });
      return () => {
        win.cancelIdleCallback?.(idleId);
      };
    }
    const t = window.setTimeout(runPrefetch, 120);
    return () => window.clearTimeout(t);
  }, [activePhoto?.id, project]);

  const selectedLayer = useMemo(() => {
    if (!activePhoto) return null;
    return resolveTargetLayer(activePhoto);
  }, [activePhoto]);

  // Non-destructive Canvas photo clone applying hovered preset without mutating project or localStorage
  const displayPhoto = useMemo(() => {
    if (!activePhoto || !previewPreset) return activePhoto;
    const developPatch = { ...DEFAULT_DEVELOP, ...previewPreset.develop };
    const curvesPatch = previewPreset.curves
      ? cloneCurves({ ...createDefaultCurves(), ...previewPreset.curves })
      : createDefaultCurves();
    const colorWheelsPatch = previewPreset.colorWheels
      ? cloneColorWheels(previewPreset.colorWheels)
      : createDefaultColorWheels();
    const colorEditorPatch = previewPreset.colorEditor
      ? cloneColorEditor(previewPreset.colorEditor)
      : createDefaultColorEditor();
    const detailPatch = { ...DEFAULT_DETAIL, ...(previewPreset.detail ?? {}) };
    const effectsPatch = { ...DEFAULT_EFFECTS, ...(previewPreset.effects ?? {}) };

    if (activePhoto.layers.length === 0) {
      const virtual = createDefaultLayer("color", {
        name: previewPreset.name,
        develop: developPatch,
        curves: curvesPatch,
        colorWheels: colorWheelsPatch,
        colorEditor: colorEditorPatch,
        detail: detailPatch,
        effects: effectsPatch,
      });
      return { ...activePhoto, layers: [virtual], selectedLayerId: virtual.id };
    }
    const targetId = resolveTargetLayer(activePhoto)?.id ?? activePhoto.layers[0].id;
    return {
      ...activePhoto,
      layers: activePhoto.layers.map((l) =>
        l.id === targetId
          ? {
              ...l,
              develop: developPatch,
              curves: curvesPatch,
              colorWheels: colorWheelsPatch,
              colorEditor: colorEditorPatch,
              detail: detailPatch,
              effects: effectsPatch,
            }
          : l
      ),
    };
  }, [activePhoto, previewPreset]);

  // Zero-re-render live drag refs (avoid reconciling full StudioEditor tree on every slider pixel)
  const isInteractingRef = useRef(false);
  const liveDraftPhotoRef = useRef<PhotoAsset | null>(null);
  const activePhotoRef = useRef<PhotoAsset | null>(activePhoto);
  useEffect(() => {
    activePhotoRef.current = activePhoto;
  }, [activePhoto]);

  // Update helper scoped to active photo:
  // - While dragging (`isInteractingRef.current`), updates liveDraftPhotoRef & pushes straight to GPU WebGL2 via livePreviewChannel (0 React re-renders)
  // - Otherwise commits directly into React state with throttled 50-step lightweight JSON undo history
  const updateActivePhoto = useCallback(
    (updater: (photo: PhotoAsset) => PhotoAsset, recordHistory = true) => {
      if (isInteractingRef.current && recordHistory) {
        const base = liveDraftPhotoRef.current ?? activePhotoRef.current;
        if (base) {
          const next = updater(base);
          liveDraftPhotoRef.current = next;
          publishLivePhoto(next);
          return;
        }
      }
      setProject((prev) => {
        if (!prev) return prev;
        const targetId = prev.activePhotoId ?? prev.photos[0]?.id;
        if (!targetId) return prev;
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          photos: prev.photos.map((p) => {
            if (p.id !== targetId) return p;
            const nextPhoto = updater(p);
            if (recordHistory && nextPhoto.layers !== p.layers) {
              const now = performance.now();
              const last = lastGlobalHistoryRef.current;
              if (!last || last.photoId !== p.id || now - last.ts > 650) {
                const entry = layerHistoryRef.current.get(p.id) ?? {
                  undo: [],
                  redo: [],
                };
                const snapLayers = p.layers.map((l) => ({
                  ...l,
                  develop: { ...l.develop },
                  curves: cloneCurves(l.curves),
                  colorWheels: cloneColorWheels(l.colorWheels),
                  colorEditor: cloneColorEditor(l.colorEditor),
                  detail: { ...DEFAULT_DETAIL, ...(l.detail ?? {}) },
                  effects: { ...DEFAULT_EFFECTS, ...(l.effects ?? {}) },
                  zoneParams: {
                    skin: { ...l.zoneParams.skin },
                    eyes: { ...l.zoneParams.eyes },
                    clothing: { ...l.zoneParams.clothing },
                    background: { ...l.zoneParams.background },
                  },
                  // Keep mask.dataUrl and aiFill.imageDataUrl strictly as immutable string refs
                  mask: { ...l.mask },
                  aiFill: l.aiFill ? l.aiFill : undefined,
                }));
                entry.undo = [
                  ...entry.undo.slice(-(MAX_HISTORY_STEPS - 1)),
                  { layers: snapLayers, selectedLayerId: p.selectedLayerId },
                ];
                entry.redo = [];
                layerHistoryRef.current.set(p.id, entry);
              }
              lastGlobalHistoryRef.current = { photoId: p.id, ts: now };
            }
            return { ...nextPhoto, updatedAt: new Date().toISOString() };
          }),
        };
      });
    },
    []
  );

  const handleInteractionChange = useCallback(
    (dragging: boolean) => {
      if (dragging) {
        if (!isInteractingRef.current) {
          isInteractingRef.current = true;
          liveDraftPhotoRef.current = activePhotoRef.current;
          setIsInteracting(true);
        }
        return;
      }
      if (!isInteractingRef.current) {
        clearLivePhoto();
        setIsInteracting(false);
        return;
      }
      isInteractingRef.current = false;
      const draft = liveDraftPhotoRef.current;
      liveDraftPhotoRef.current = null;
      clearLivePhoto();
      if (draft && draft !== activePhotoRef.current) {
        updateActivePhoto(() => draft, true);
      }
      setIsInteracting(false);
    },
    [updateActivePhoto]
  );

  useEffect(() => {
    handleInteractionChangeRef.current = handleInteractionChange;
  }, [handleInteractionChange]);

  const handleRenameProject = useCallback((name: string) => {
    setProject((prev) => (prev ? { ...prev, name, updatedAt: new Date().toISOString() } : prev));
  }, []);

  const handleToggleBatchPhoto = useCallback((photoId: string) => {
    setSelectedPhotoIds((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
    );
  }, []);

  const handleSelectPhoto = useCallback((photoId: string, multiToggle = false) => {
    if (multiToggle) {
      setSelectedPhotoIds((prev) =>
        prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
      );
      return;
    }
    clearLivePhoto();
    isInteractingRef.current = false;
    liveDraftPhotoRef.current = null;
    setPreviewPreset(null);
    setGenFillMask(null);
    setGenFillForceOpen(false);
    setGenFillError(null);
    setHasPaintedMask(false);
    setProject((prev) => (prev ? { ...prev, activePhotoId: photoId } : prev));
  }, []);

  const handleRemovePhoto = useCallback(
    (photoId: string) => {
      setProject((prev) => {
        if (!prev) return prev;
        const removed = prev.photos.find((p) => p.id === photoId);
        if (removed) {
          if (removed.src.startsWith("blob:")) {
            try {
              URL.revokeObjectURL(removed.src);
            } catch {
              // Ignore
            }
            blobUrlsRef.current.delete(removed.src);
          }
          layerHistoryRef.current.delete(photoId);
          for (const l of removed.layers) {
            maskHistoryRef.current.delete(l.id);
            for (const key of modeHistoryRef.current.keys()) {
              if (key.startsWith(`${l.id}:`)) {
                modeHistoryRef.current.delete(key);
              }
            }
          }
        }
        const nextPhotos = prev.photos.filter((p) => p.id !== photoId);
        const nextActive =
          prev.activePhotoId === photoId ? nextPhotos[0]?.id ?? null : prev.activePhotoId;
        return {
          ...prev,
          photos: nextPhotos,
          activePhotoId: nextActive,
          updatedAt: new Date().toISOString(),
        };
      });
      pushToast("Fotografía eliminada de la sesión.", "info");
    },
    [pushToast]
  );

  const handleImportPhotos = useCallback(
    async (files: FileList) => {
      const validFiles = Array.from(files).filter((f) =>
        /^image\/(jpeg|jpg|png|webp)$/i.test(f.type)
      );
      if (validFiles.length === 0) {
        pushToast("Selecciona archivos JPG, PNG o WEBP válidos.", "warning");
        return;
      }

      const added: PhotoAsset[] = [];
      for (const file of validFiles) {
        try {
          const rawUrl = await readFileAsDataUrl(file);
          const compressed = await compressImportedImage(rawUrl, 1600, 0.88);
          const baseLayer = createDefaultLayer("color", { name: "Revelado Base" });
          added.push({
            id: uid("photo"),
            name: file.name,
            src: compressed.dataUrl,
            width: compressed.width,
            height: compressed.height,
            layers: [baseLayer],
            selectedLayerId: baseLayer.id,
            updatedAt: new Date().toISOString(),
          });
        } catch (err) {
          console.error(err);
          pushToast(`No se pudo importar ${file.name}.`, "error");
        }
      }

      if (added.length > 0) {
        setProject((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            photos: [...prev.photos, ...added],
            activePhotoId: added[added.length - 1].id,
            updatedAt: new Date().toISOString(),
          };
        });
        pushToast(
          `${added.length} ${added.length === 1 ? "foto importada" : "fotos importadas"}.`,
          "success"
        );
      }
    },
    [pushToast]
  );

  // Layer Stack operations
  const handleSelectLayer = useCallback(
    (layerId: string) => {
      setGenFillMask(null);
      updateActivePhoto((p) => ({ ...p, selectedLayerId: layerId }));
    },
    [updateActivePhoto]
  );

  const handleAddLayer = useCallback(
    async (type: LayerType) => {
      if (!activePhoto) return;
      const meta = LAYER_TYPE_META[type];
      let mask = undefined;
      if (type !== "color" && type !== "ai-fill") {
        setSegmentingZone(type);
        try {
          const seg = await segmentImageZone(activePhoto.src, type, {
            sampleKey: activePhoto.sampleKey,
            resolution: 256,
          });
          mask = seg.mask;
        } catch (err) {
          console.error(err);
        } finally {
          setSegmentingZone(null);
        }
      }

      const newLayer = createDefaultLayer(type, {
        name: `${meta.label} ${activePhoto.layers.filter((l) => l.type === type).length + 1}`,
        mask,
      });

      updateActivePhoto((p) => ({
        ...p,
        layers: [...p.layers, newLayer],
        selectedLayerId: newLayer.id,
      }));
      pushToast(`Capa "${newLayer.name}" añadida al stack.`, "success");
    },
    [activePhoto, pushToast, updateActivePhoto]
  );

  const handleUpdateLayer = useCallback(
    (layerId: string, updater: (layer: EditorLayer) => EditorLayer) => {
      updateActivePhoto((p) => ({
        ...p,
        layers: p.layers.map((l) => (l.id === layerId ? updater(l) : l)),
      }));
    },
    [updateActivePhoto]
  );

  const handleMoveLayer = useCallback(
    (layerId: string, direction: "up" | "down") => {
      updateActivePhoto((p) => {
        const idx = p.layers.findIndex((l) => l.id === layerId);
        if (idx === -1) return p;
        // Internal array is bottom-to-top: moving "up" (forward) means index + 1
        const nextIdx = direction === "up" ? idx + 1 : idx - 1;
        if (nextIdx < 0 || nextIdx >= p.layers.length) return p;
        const copy = [...p.layers];
        const [moved] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, moved);
        return { ...p, layers: copy };
      });
    },
    [updateActivePhoto]
  );

  const handleReorderLayers = useCallback(
    (draggedId: string, targetId: string) => {
      updateActivePhoto((p) => {
        const fromIdx = p.layers.findIndex((l) => l.id === draggedId);
        const toIdx = p.layers.findIndex((l) => l.id === targetId);
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return p;
        const copy = [...p.layers];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        return { ...p, layers: copy };
      });
    },
    [updateActivePhoto]
  );

  const handleDuplicateLayer = useCallback(
    (layerId: string) => {
      updateActivePhoto((p) => {
        const idx = p.layers.findIndex((l) => l.id === layerId);
        if (idx === -1) return p;
        const orig = p.layers[idx];
        const dup = cloneLayerForSync(orig);
        dup.name = `${orig.name} copia`;
        const copy = [...p.layers];
        copy.splice(idx + 1, 0, dup);
        return { ...p, layers: copy, selectedLayerId: dup.id };
      });
      pushToast("Capa duplicada.", "info");
    },
    [pushToast, updateActivePhoto]
  );

  const handleDeleteLayer = useCallback(
    (layerId: string) => {
      updateActivePhoto((p) => {
        const nextLayers = p.layers.filter((l) => l.id !== layerId);
        const nextSelected =
          p.selectedLayerId === layerId
            ? nextLayers[nextLayers.length - 1]?.id ?? null
            : p.selectedLayerId;
        return { ...p, layers: nextLayers, selectedLayerId: nextSelected };
      });
    },
    [updateActivePhoto]
  );

  const handleToggleMaskOverlay = useCallback(
    (layerId: string) => {
      updateActivePhoto((p) => ({
        ...p,
        layers: p.layers.map((l) =>
          l.id === layerId
            ? {
                ...l,
                mask: { ...l.mask, overlayVisible: !l.mask.overlayVisible },
              }
            : l
        ),
      }));
    },
    [updateActivePhoto]
  );

  const pushMaskUndoSnapshot = useCallback((layerId: string, dataUrl: string) => {
    const map = maskHistoryRef.current;
    const entry = map.get(layerId) ?? { undo: [], redo: [] };
    if (entry.undo[entry.undo.length - 1] !== dataUrl) {
      entry.undo = [...entry.undo.slice(-23), dataUrl];
      entry.redo = [];
      map.set(layerId, entry);
      setMaskHistoryMeta((prev) => ({
        ...prev,
        [layerId]: { canUndo: entry.undo.length > 0, canRedo: false },
      }));
    }
  }, []);

  const handleToggleActiveMaskOverlay = useCallback(() => {
    if (!selectedLayer) return;
    handleToggleMaskOverlay(selectedLayer.id);
  }, [handleToggleMaskOverlay, selectedLayer]);

  const usingDedicatedGenFillMask = Boolean(genFillForceOpen && genFillMask);

  const handleMaskCommit = useCallback(
    (updatedMask: LayerMask, painted: boolean) => {
      if (!activePhoto) return;
      setHasPaintedMask(painted);
      if (painted) {
        setGenFillDismissed(false);
        setGenFillError(null);
      }
      if (usingDedicatedGenFillMask) {
        setGenFillMask({
          ...updatedMask,
          enabled: true,
          overlayVisible: true,
        });
        return;
      }
      if (!selectedLayer) return;
      pushMaskUndoSnapshot(selectedLayer.id, selectedLayer.mask.dataUrl);
      handleUpdateLayer(selectedLayer.id, (l) => ({
        ...l,
        mask: {
          ...updatedMask,
          enabled: true,
          overlayVisible: true,
        },
      }));
    },
    [
      activePhoto,
      handleUpdateLayer,
      pushMaskUndoSnapshot,
      selectedLayer,
      usingDedicatedGenFillMask,
    ]
  );

  const handleBrushModeChange = useCallback((mode: "paint" | "erase") => {
    setBrush((b) => ({ ...b, mode }));
  }, []);

  const handleBrushSizeChange = useCallback((size: number) => {
    setBrush((b) => ({ ...b, size: Math.min(0.24, Math.max(0.02, size)) }));
  }, []);

  const handleMaskAction = useCallback(
    async (layerId: string, action: "invert" | "fill-white" | "fill-black") => {
      const layer = activePhoto?.layers.find((l) => l.id === layerId);
      if (!layer) return;
      pushMaskUndoSnapshot(layerId, layer.mask.dataUrl);
      let nextMask = layer.mask;
      if (action === "invert") {
        nextMask = await invertMask(layer.mask);
        if (layerId === selectedLayer?.id) {
          setHasPaintedMask(await hasPaintedMaskPixels(nextMask.dataUrl));
        }
      } else if (action === "fill-white") {
        nextMask = fillMask(layer.mask, "white");
        if (layerId === selectedLayer?.id) {
          setHasPaintedMask(true);
        }
      } else {
        nextMask = fillMask(layer.mask, "black");
        if (layerId === selectedLayer?.id) {
          setHasPaintedMask(false);
        }
      }
      handleUpdateLayer(layerId, (l) => ({
        ...l,
        mask: {
          ...nextMask,
          overlayVisible: action === "fill-black" ? l.mask.overlayVisible : true,
        },
      }));
    },
    [activePhoto, handleUpdateLayer, pushMaskUndoSnapshot, selectedLayer?.id]
  );

  const handleClearActiveMask = useCallback(() => {
    if (usingDedicatedGenFillMask) {
      setGenFillMask((prev) =>
        prev
          ? {
              ...prev,
              dataUrl: "",
              revision: prev.revision + 1,
            }
          : prev
      );
      setHasPaintedMask(false);
      return;
    }
    if (!selectedLayer) return;
    void handleMaskAction(selectedLayer.id, "fill-black");
  }, [handleMaskAction, selectedLayer, usingDedicatedGenFillMask]);

  const handleUndoMask = useCallback(() => {
    if (!selectedLayer) return;
    const entry = maskHistoryRef.current.get(selectedLayer.id);
    if (!entry || entry.undo.length === 0) return;
    const previous = entry.undo[entry.undo.length - 1];
    entry.undo = entry.undo.slice(0, -1);
    entry.redo = [...entry.redo.slice(-23), selectedLayer.mask.dataUrl];
    maskHistoryRef.current.set(selectedLayer.id, entry);
    setMaskHistoryMeta((prev) => ({
      ...prev,
      [selectedLayer.id]: {
        canUndo: entry.undo.length > 0,
        canRedo: entry.redo.length > 0,
      },
    }));
    handleUpdateLayer(selectedLayer.id, (l) => ({
      ...l,
      mask: {
        ...l.mask,
        dataUrl: previous,
        revision: l.mask.revision + 1,
      },
    }));
  }, [handleUpdateLayer, selectedLayer]);

  const handleRedoMask = useCallback(() => {
    if (!selectedLayer) return;
    const entry = maskHistoryRef.current.get(selectedLayer.id);
    if (!entry || entry.redo.length === 0) return;
    const next = entry.redo[entry.redo.length - 1];
    entry.redo = entry.redo.slice(0, -1);
    entry.undo = [...entry.undo.slice(-23), selectedLayer.mask.dataUrl];
    maskHistoryRef.current.set(selectedLayer.id, entry);
    setMaskHistoryMeta((prev) => ({
      ...prev,
      [selectedLayer.id]: {
        canUndo: entry.undo.length > 0,
        canRedo: entry.redo.length > 0,
      },
    }));
    handleUpdateLayer(selectedLayer.id, (l) => ({
      ...l,
      mask: {
        ...l.mask,
        dataUrl: next,
        revision: l.mask.revision + 1,
      },
    }));
  }, [handleUpdateLayer, selectedLayer]);

  const cloneLayerSnapshot = useCallback((l: EditorLayer): EditorLayer => {
    return {
      ...l,
      develop: { ...l.develop },
      curves: cloneCurves(l.curves),
      colorWheels: cloneColorWheels(l.colorWheels),
      hueCurves: cloneHueCurves(l.hueCurves),
      colorEditor: cloneColorEditor(l.colorEditor),
      detail: { ...DEFAULT_DETAIL, ...(l.detail ?? {}) },
      effects: { ...DEFAULT_EFFECTS, ...(l.effects ?? {}) },
      zoneParams: {
        skin: { ...l.zoneParams.skin },
        eyes: { ...l.zoneParams.eyes },
        clothing: { ...l.zoneParams.clothing },
        background: { ...l.zoneParams.background },
      },
      // Keep mask.dataUrl and aiFill.imageDataUrl strictly as immutable string references (never copied)
      mask: { ...l.mask },
      aiFill: l.aiFill ? l.aiFill : undefined,
    };
  }, []);

  const pushModeSnapshot = useCallback(
    (layer: EditorLayer | null | undefined, mode: InspectorMode, force = false) => {
      if (!layer) return;
      const key = `${layer.id}:${mode}`;
      const now = performance.now();
      if (
        !force &&
        lastModePushRef.current &&
        lastModePushRef.current.key === key &&
        now - lastModePushRef.current.ts < 450
      ) {
        lastModePushRef.current = { key, ts: now };
        return;
      }
      lastModePushRef.current = { key, ts: now };
      const stack = modeHistoryRef.current.get(key) ?? [];
      // Store pure JSON adjustments only (strip binary aiFill & mask.dataUrl from mode undo history)
      const jsonOnly = cloneLayerSnapshot(layer);
      jsonOnly.aiFill = undefined;
      jsonOnly.mask = { ...jsonOnly.mask, dataUrl: "" };
      const nextStack = [...stack.slice(-(MAX_HISTORY_STEPS - 1)), jsonOnly];
      modeHistoryRef.current.set(key, nextStack);
      setModeHistoryMeta((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    },
    [cloneLayerSnapshot]
  );

  const handleRevertInspectorMode = useCallback(
    (mode: InspectorMode) => {
      if (!selectedLayer) return;
      const key = `${selectedLayer.id}:${mode}`;
      const stack = modeHistoryRef.current.get(key);
      if (!stack || stack.length === 0) return;
      const snap = stack[stack.length - 1];
      const remaining = stack.slice(0, -1);
      modeHistoryRef.current.set(key, remaining);
      lastModePushRef.current = null;
      setModeHistoryMeta((prev) => ({ ...prev, [key]: remaining.length > 0 }));

      handleUpdateLayer(selectedLayer.id, (l) => {
        if (mode === "develop") {
          return { ...l, develop: { ...snap.develop }, detail: { ...snap.detail } };
        }
        if (mode === "color") {
          return {
            ...l,
            colorWheels: cloneColorWheels(snap.colorWheels),
            hueCurves: cloneHueCurves(snap.hueCurves),
            curves: cloneCurves(snap.curves),
            colorEditor: cloneColorEditor(snap.colorEditor),
          };
        }
        if (mode === "detail") {
          return { ...l, detail: { ...snap.detail }, effects: { ...snap.effects } };
        }
        return {
          ...l,
          zoneParams: {
            skin: { ...snap.zoneParams.skin },
            eyes: { ...snap.zoneParams.eyes },
            clothing: { ...snap.zoneParams.clothing },
            background: { ...snap.zoneParams.background },
          },
        };
      });
      pushToast("Estado anterior restaurado.", "info");
    },
    [handleUpdateLayer, pushToast, selectedLayer]
  );

  const handleResetInspectorMode = useCallback(
    (mode: InspectorMode) => {
      if (!selectedLayer) return;
      pushModeSnapshot(selectedLayer, mode, true);
      if (mode === "develop") {
        handleUpdateLayer(selectedLayer.id, (l) => ({
          ...l,
          develop: { ...DEFAULT_DEVELOP },
          detail: { ...DEFAULT_DETAIL },
        }));
        pushToast("Revelado restaurado a neutro.", "info");
      } else if (mode === "color") {
        handleUpdateLayer(selectedLayer.id, (l) => ({
          ...l,
          colorWheels: createDefaultColorWheels(),
          hueCurves: createDefaultHueCurves(),
          curves: createDefaultCurves(),
          colorEditor: createDefaultColorEditor(),
        }));
        pushToast("Color, curvas y ruedas restaurados.", "info");
      } else if (mode === "detail") {
        handleUpdateLayer(selectedLayer.id, (l) => ({
          ...l,
          detail: { ...DEFAULT_DETAIL },
          effects: { ...DEFAULT_EFFECTS },
        }));
        pushToast("Detalle, viñeta y grano restaurados.", "info");
      } else {
        handleUpdateLayer(selectedLayer.id, (l) => ({
          ...l,
          zoneParams: {
            skin: { ...DEFAULT_ZONE_PARAMS.skin },
            eyes: { ...DEFAULT_ZONE_PARAMS.eyes },
            clothing: { ...DEFAULT_ZONE_PARAMS.clothing },
            background: { ...DEFAULT_ZONE_PARAMS.background },
          },
        }));
        pushToast("Ajustes de IA de la capa restaurados.", "info");
      }
    },
    [handleUpdateLayer, pushModeSnapshot, pushToast, selectedLayer]
  );

  // Inspector: Develop & Color
  const handleUpdateDevelop = useCallback(
    (patch: Partial<DevelopParams>) => {
      pushModeSnapshot(selectedLayer, "develop");
      updateActivePhoto((p) => {
        if (p.layers.length === 0) {
          const fresh = createDefaultLayer("color", {
            name: "Revelado Base",
            develop: { ...DEFAULT_DEVELOP, ...patch },
          });
          return { ...p, layers: [fresh], selectedLayerId: fresh.id };
        }
        const targetId = resolveTargetLayer(p)?.id ?? p.layers[0].id;
        return {
          ...p,
          selectedLayerId: targetId,
          layers: p.layers.map((l) =>
            l.id === targetId ? { ...l, develop: { ...l.develop, ...patch } } : l
          ),
        };
      });
    },
    [pushModeSnapshot, selectedLayer, updateActivePhoto]
  );

  // Inspector: Curves (RGB, R, G, B)
  const handleUpdateCurveChannel = useCallback(
    (channel: CurveChannel, points: CurvePoint[]) => {
      updateActivePhoto((p) => {
        if (p.layers.length === 0) {
          const fresh = createDefaultLayer("color", {
            name: "Revelado Base",
            curves: { ...createDefaultCurves(), [channel]: points },
          });
          return { ...p, layers: [fresh], selectedLayerId: fresh.id };
        }
        const targetId = resolveTargetLayer(p)?.id ?? p.layers[0].id;
        return {
          ...p,
          selectedLayerId: targetId,
          layers: p.layers.map((l) =>
            l.id === targetId
              ? {
                  ...l,
                  curves: {
                    ...cloneCurves(l.curves),
                    [channel]: points.map((pt) => ({ ...pt })),
                  },
                }
              : l
          ),
        };
      });
    },
    [updateActivePhoto]
  );

  const handleResetAllCurves = useCallback(() => {
    if (!selectedLayer) return;
    handleUpdateLayer(selectedLayer.id, (l) => ({
      ...l,
      curves: createDefaultCurves(),
    }));
  }, [handleUpdateLayer, selectedLayer]);

  // Inspector: 3-Way Color Wheels (Shadows / Midtones / Highlights)
  const handleUpdateColorWheel = useCallback(
    (id: ColorWheelId, next: ColorWheelValue) => {
      updateActivePhoto((p) => {
        if (p.layers.length === 0) {
          const base = createDefaultColorWheels();
          base[id] = { ...next };
          const fresh = createDefaultLayer("color", {
            name: "Revelado Base",
            colorWheels: base,
          });
          return { ...p, layers: [fresh], selectedLayerId: fresh.id };
        }
        const targetId = resolveTargetLayer(p)?.id ?? p.layers[0].id;
        return {
          ...p,
          selectedLayerId: targetId,
          layers: p.layers.map((l) =>
            l.id === targetId
              ? {
                  ...l,
                  colorWheels: {
                    ...cloneColorWheels(l.colorWheels),
                    [id]: { ...next },
                  },
                }
              : l
          ),
        };
      });
    },
    [updateActivePhoto]
  );

  const handleResetColorWheels = useCallback(() => {
    if (!selectedLayer) return;
    handleUpdateLayer(selectedLayer.id, (l) => ({
      ...l,
      colorWheels: createDefaultColorWheels(),
    }));
  }, [handleUpdateLayer, selectedLayer]);

  // Inspector: DaVinci Vectorial Hue Curves (Hue vs Hue / Sat / Lum)
  const handleUpdateHueCurve = useCallback(
    (channel: HueCurveChannel, nextPoints: HueCurvePoint[]) => {
      updateActivePhoto((p) => {
        if (p.layers.length === 0) {
          const base = createDefaultHueCurves();
          base[channel] = nextPoints.map((pt) => ({ ...pt }));
          const fresh = createDefaultLayer("color", {
            name: "Revelado Base",
            hueCurves: base,
          });
          return { ...p, layers: [fresh], selectedLayerId: fresh.id };
        }
        const targetId = resolveTargetLayer(p)?.id ?? p.layers[0].id;
        return {
          ...p,
          selectedLayerId: targetId,
          layers: p.layers.map((l) =>
            l.id === targetId
              ? {
                  ...l,
                  hueCurves: {
                    ...cloneHueCurves(l.hueCurves),
                    [channel]: nextPoints.map((pt) => ({ ...pt })),
                  },
                }
              : l
          ),
        };
      });
    },
    [updateActivePhoto]
  );

  const handleResetHueCurveChannel = useCallback(
    (channel: HueCurveChannel) => {
      if (!selectedLayer) return;
      handleUpdateLayer(selectedLayer.id, (l) => ({
        ...l,
        hueCurves: {
          ...cloneHueCurves(l.hueCurves),
          [channel]: [],
        },
      }));
    },
    [handleUpdateLayer, selectedLayer]
  );

  const handleResetAllHueCurves = useCallback(() => {
    if (!selectedLayer) return;
    handleUpdateLayer(selectedLayer.id, (l) => ({
      ...l,
      hueCurves: createDefaultHueCurves(),
    }));
  }, [handleUpdateLayer, selectedLayer]);

  const handleToggleHuePicker = useCallback(() => {
    setHuePickerActive((prev) => !prev);
  }, []);

  const handlePickHueColor = useCallback(
    (rgb: [number, number, number]) => {
      const { h, s } = rgbToHslNorm(rgb[0], rgb[1], rgb[2]);
      setHuePickerActive(false);
      if (s < 0.03) {
        pushToast(
          "Ese tono es casi neutro (gris). Selecciona un color con más matiz (piel, ropa o fondo).",
          "warning"
        );
        return;
      }
      const currentPoints =
        selectedLayer?.hueCurves?.[hueCurveChannel] ?? [];
      const { points: nextPoints } = addHueCurvePoint(currentPoints, h);
      pushModeSnapshot(selectedLayer, "color", true);
      handleUpdateHueCurve(hueCurveChannel, nextPoints);
      pushToast(
        `Punto añadido en ${Math.round(h * 360)}° (${
          hueCurveChannel === "hueVsHue"
            ? "Hue vs Hue"
            : hueCurveChannel === "hueVsSat"
              ? "Hue vs Sat"
              : "Hue vs Lum"
        }).`,
        "success"
      );
    },
    [handleUpdateHueCurve, hueCurveChannel, pushModeSnapshot, pushToast, selectedLayer]
  );

  // Inspector: Color Editor / HSL Slices + Skin Tone mode
  const handleUpdateColorEditor = useCallback(
    (updater: (prev: ColorEditorParams) => ColorEditorParams) => {
      updateActivePhoto((p) => {
        if (p.layers.length === 0) {
          const fresh = createDefaultLayer("color", {
            name: "Revelado Base",
            colorEditor: updater(createDefaultColorEditor()),
          });
          return { ...p, layers: [fresh], selectedLayerId: fresh.id };
        }
        const targetId = resolveTargetLayer(p)?.id ?? p.layers[0].id;
        return {
          ...p,
          selectedLayerId: targetId,
          layers: p.layers.map((l) =>
            l.id === targetId
              ? { ...l, colorEditor: updater(cloneColorEditor(l.colorEditor)) }
              : l
          ),
        };
      });
    },
    [updateActivePhoto]
  );

  const handleResetColorEditor = useCallback(() => {
    if (!selectedLayer) return;
    handleUpdateLayer(selectedLayer.id, (l) => ({
      ...l,
      colorEditor: createDefaultColorEditor(),
    }));
  }, [handleUpdateLayer, selectedLayer]);

  // Inspector: Detail (Clarity / Structure)
  const handleUpdateDetail = useCallback(
    (patch: Partial<DetailParams>) => {
      updateActivePhoto((p) => {
        if (p.layers.length === 0) {
          const fresh = createDefaultLayer("color", {
            name: "Revelado Base",
            detail: { ...DEFAULT_DETAIL, ...patch },
          });
          return { ...p, layers: [fresh], selectedLayerId: fresh.id };
        }
        const targetId = resolveTargetLayer(p)?.id ?? p.layers[0].id;
        return {
          ...p,
          selectedLayerId: targetId,
          layers: p.layers.map((l) =>
            l.id === targetId
              ? { ...l, detail: { ...DEFAULT_DETAIL, ...(l.detail ?? {}), ...patch } }
              : l
          ),
        };
      });
    },
    [updateActivePhoto]
  );

  const handleResetDetail = useCallback(() => {
    if (!selectedLayer) return;
    handleUpdateLayer(selectedLayer.id, (l) => ({
      ...l,
      detail: { ...DEFAULT_DETAIL },
    }));
  }, [handleUpdateLayer, selectedLayer]);

  // Inspector: Effects (Vignette & Film Grain)
  const handleUpdateEffects = useCallback(
    (patch: Partial<EffectsParams>) => {
      updateActivePhoto((p) => {
        if (p.layers.length === 0) {
          const fresh = createDefaultLayer("color", {
            name: "Revelado Base",
            effects: { ...DEFAULT_EFFECTS, ...patch },
          });
          return { ...p, layers: [fresh], selectedLayerId: fresh.id };
        }
        const targetId = resolveTargetLayer(p)?.id ?? p.layers[0].id;
        return {
          ...p,
          selectedLayerId: targetId,
          layers: p.layers.map((l) =>
            l.id === targetId
              ? { ...l, effects: { ...DEFAULT_EFFECTS, ...(l.effects ?? {}), ...patch } }
              : l
          ),
        };
      });
    },
    [updateActivePhoto]
  );

  // Inspector: Zone Retouch (Evoto style)
  const findZoneLayerId = useCallback(
    (photo: PhotoAsset, zone: ZoneId): string | null => {
      const matchesZone = (l: EditorLayer): boolean => {
        if (l.type === "ai-fill") return false;
        if (l.type === zone || l.mask.zone === zone) return true;
        if (zone === "background" && l.name.toLowerCase().includes("fondo")) {
          return true;
        }
        return false;
      };
      const sel = photo.layers.find((l) => l.id === photo.selectedLayerId);
      if (sel && matchesZone(sel)) {
        return sel.id;
      }
      const reversed = [...photo.layers].reverse();
      return reversed.find(matchesZone)?.id ?? null;
    },
    []
  );

  const handleUpdateZoneParams = useCallback(
    <Z extends ZoneId>(zone: Z, patch: Partial<ZoneParamsMap[Z]>) => {
      if (!activePhoto) return;
      const existingId = findZoneLayerId(activePhoto, zone);

      if (existingId) {
        updateActivePhoto((p) => ({
          ...p,
          selectedLayerId: existingId,
          layers: p.layers.map((l) =>
            l.id === existingId
              ? {
                  ...l,
                  zoneParams: {
                    ...l.zoneParams,
                    [zone]: {
                      ...l.zoneParams[zone],
                      ...patch,
                    },
                  },
                }
              : l
          ),
        }));
        return;
      }

      // Auto-create layer immediately for responsive feel, then attach AI mask
      if (pendingZoneCreateRef.current.has(zone)) return;
      pendingZoneCreateRef.current.add(zone);
      const newLayer = createDefaultLayer(zone, {
        name: `${LAYER_TYPE_META[zone].label} — IA`,
        zoneParams: {
          [zone]: {
            ...DEFAULT_ZONE_PARAMS[zone],
            ...patch,
          },
        } as Partial<ZoneParamsMap>,
      });

      updateActivePhoto((p) => ({
        ...p,
        layers: [...p.layers, newLayer],
        selectedLayerId: newLayer.id,
      }));

      segmentImageZone(activePhoto.src, zone, {
        sampleKey: activePhoto.sampleKey,
        resolution: 256,
      })
        .then((seg) => {
          updateActivePhoto((p) => ({
            ...p,
            layers: p.layers.map((l) =>
              l.id === newLayer.id ? { ...l, mask: seg.mask } : l
            ),
          }));
        })
        .finally(() => {
          pendingZoneCreateRef.current.delete(zone);
        });
    },
    [activePhoto, findZoneLayerId, updateActivePhoto]
  );

  const handleResetZone = useCallback(
    (zone: ZoneId) => {
      if (!activePhoto) return;
      const id = findZoneLayerId(activePhoto, zone);
      if (!id) return;
      handleUpdateLayer(id, (l) => ({
        ...l,
        zoneParams: {
          ...l.zoneParams,
          [zone]: { ...DEFAULT_ZONE_PARAMS[zone] },
        },
      }));
    },
    [activePhoto, findZoneLayerId, handleUpdateLayer]
  );

  const handleRunAutoSegment = useCallback(
    async (zone: ZoneId) => {
      if (!activePhoto || segmentingZoneRef.current === zone) return;
      segmentingZoneRef.current = zone;
      setSegmentingZone(zone);
      try {
        const result = await segmentImageZone(activePhoto.src, zone, {
          sampleKey: activePhoto.sampleKey,
          resolution: 288,
        });
        let updatedExisting = false;
        updateActivePhoto((p) => {
          const existingId = findZoneLayerId(p, zone);
          if (existingId) {
            updatedExisting = true;
            return {
              ...p,
              selectedLayerId: existingId,
              layers: p.layers.map((l) =>
                l.id === existingId
                  ? {
                      ...l,
                      mask: {
                        ...result.mask,
                        overlayVisible: true,
                        revision: l.mask.revision + 1,
                      },
                    }
                  : l
              ),
            };
          }
          const fresh = createDefaultLayer(zone, {
            name: `${LAYER_TYPE_META[zone].label} — IA`,
            mask: { ...result.mask, overlayVisible: true },
          });
          return {
            ...p,
            layers: [...p.layers, fresh],
            selectedLayerId: fresh.id,
          };
        });
        if (result.fallbackUsed && result.fallbackReason) {
          pushToast(result.fallbackReason, "warning");
        } else {
          pushToast(
            `${updatedExisting ? "Máscara actualizada" : "Máscara creada"} "${
              LAYER_TYPE_META[zone].label
            }" (${result.providerId} · ${result.durationMs} ms · ${Math.round(
              result.confidence * 100
            )}%).`,
            "success"
          );
        }
      } catch (err) {
        console.error(err);
        pushToast("No se pudo ejecutar la segmentación de zona.", "error");
      } finally {
        segmentingZoneRef.current = null;
        setSegmentingZone(null);
      }
    },
    [activePhoto, findZoneLayerId, pushToast, updateActivePhoto]
  );

  // Split skin zone retouch into 3 independent Photoshop-style layers sharing the skin mask
  const handleSplitSkinLayers = useCallback(async () => {
    if (!activePhoto) return;
    let baseMask = [...activePhoto.layers]
      .reverse()
      .find((l) => l.type === "skin" || l.mask.zone === "skin")?.mask;

    if (!baseMask || !baseMask.dataUrl) {
      setSegmentingZone("skin");
      try {
        const seg = await segmentImageZone(activePhoto.src, "skin", {
          sampleKey: activePhoto.sampleKey,
          resolution: 288,
        });
        baseMask = seg.mask;
      } finally {
        setSegmentingZone(null);
      }
    }

    const skinClean = createDefaultLayer("skin", {
      name: "Piel — Limpieza",
      mask: { ...baseMask, overlayVisible: false, revision: baseMask.revision + 1 },
      zoneParams: {
        skin: {
          blemishCleanup: 44,
          shineControl: 32,
          smoothing: 0,
          texturePreserve: 80,
          evenTone: 0,
          localTemp: 0,
          skinToneOpacity: 100,
        },
      },
      opacity: 90,
    });

    const skinSmooth = createDefaultLayer("skin", {
      name: "Piel — Suavidad (HF/LF)",
      mask: { ...baseMask, overlayVisible: false, revision: baseMask.revision + 2 },
      zoneParams: {
        skin: {
          blemishCleanup: 0,
          shineControl: 0,
          smoothing: 42,
          texturePreserve: 76,
          evenTone: 0,
          localTemp: 0,
          skinToneOpacity: 100,
        },
      },
      opacity: 82,
    });

    const skinTone = createDefaultLayer("skin", {
      name: "Piel — Matizador",
      mask: { ...baseMask, overlayVisible: false, revision: baseMask.revision + 3 },
      zoneParams: {
        skin: {
          blemishCleanup: 0,
          shineControl: 0,
          smoothing: 0,
          texturePreserve: 75,
          evenTone: 32,
          localTemp: 4,
          skinToneOpacity: 80,
        },
      },
      opacity: 80,
    });

    updateActivePhoto((p) => ({
      ...p,
      layers: [...p.layers, skinClean, skinSmooth, skinTone],
      selectedLayerId: skinSmooth.id,
    }));
    pushToast("Piel separada en 3 capas independientes.", "success");
  }, [activePhoto, pushToast, updateActivePhoto]);

  const handleToggleAiMode = useCallback(() => {
    setAiMode((prev) => {
      const next = prev === "mediapipe" ? "simulated" : "mediapipe";
      const active = setSegmentationProviderMode(next);
      pushToast(`Motor IA activo: ${active.name}.`, "info");
      return next;
    });
  }, [pushToast]);

  // Reusable Presets CRUD
  const handleApplyPreset = useCallback(
    (preset: StudioPreset) => {
      updateActivePhoto((p) => {
        const developPatch = { ...DEFAULT_DEVELOP, ...preset.develop };
        const curvesPatch = cloneCurves(preset.curves);
        const colorWheelsPatch = cloneColorWheels(preset.colorWheels);
        const colorEditorPatch = preset.colorEditor
          ? cloneColorEditor(preset.colorEditor)
          : createDefaultColorEditor();
        const detailPatch = { ...DEFAULT_DETAIL, ...(preset.detail ?? {}) };
        const effectsPatch = { ...DEFAULT_EFFECTS, ...(preset.effects ?? {}) };

        if (p.layers.length === 0) {
          const fresh = createDefaultLayer("color", {
            name: preset.name,
            develop: developPatch,
            curves: curvesPatch,
            colorWheels: colorWheelsPatch,
            colorEditor: colorEditorPatch,
            detail: detailPatch,
            effects: effectsPatch,
          });
          return { ...p, layers: [fresh], selectedLayerId: fresh.id };
        }
        const targetId = resolveTargetLayer(p)?.id ?? p.layers[0].id;
        return {
          ...p,
          selectedLayerId: targetId,
          layers: p.layers.map((l) =>
            l.id === targetId
              ? {
                  ...l,
                  develop: developPatch,
                  curves: curvesPatch,
                  colorWheels: colorWheelsPatch,
                  colorEditor: colorEditorPatch,
                  detail: detailPatch,
                  effects: effectsPatch,
                }
              : l
          ),
        };
      });
      setActivePresetId(preset.id);
      pushToast(`Preset "${preset.name}" aplicado.`, "success");
    },
    [pushToast, updateActivePhoto]
  );

  const handleSavePreset = useCallback(
    (name: string) => {
      if (!selectedLayer) {
        pushToast("Selecciona una capa para guardar un preset.", "warning");
        return;
      }
      const created = createPresetFromLayer(name, selectedLayer);
      setCustomPresets((prev) => {
        const next = [created, ...prev];
        saveCustomPresets(next);
        return next;
      });
      setActivePresetId(created.id);
      pushToast(`Preset "${created.name}" guardado.`, "success");
    },
    [pushToast, selectedLayer]
  );

  const handleDeletePreset = useCallback(
    (presetId: string) => {
      setCustomPresets((prev) => {
        const next = prev.filter((p) => p.id !== presetId);
        saveCustomPresets(next);
        return next;
      });
      setActivePresetId((curr) => (curr === presetId ? null : curr));
      pushToast("Preset eliminado.", "info");
    },
    [pushToast]
  );

  const handleToggleZoneMaskOverlay = useCallback(
    async (zone: ZoneId) => {
      if (!activePhoto) return;
      const existingId = findZoneLayerId(activePhoto, zone);
      if (existingId) {
        handleToggleMaskOverlay(existingId);
        return;
      }
      await handleRunAutoSegment(zone);
    },
    [activePhoto, findZoneLayerId, handleRunAutoSegment, handleToggleMaskOverlay]
  );

  const handleLinkOrCreateZoneLayer = useCallback(
    async (zone: ZoneId) => {
      if (!activePhoto) return;
      const existingId = findZoneLayerId(activePhoto, zone);
      if (existingId) {
        updateActivePhoto((p) => ({ ...p, selectedLayerId: existingId }));
        pushToast(`Capa "${LAYER_TYPE_META[zone].label}" seleccionada.`, "info");
        return;
      }
      await handleAddLayer(zone);
    },
    [activePhoto, findZoneLayerId, handleAddLayer, pushToast, updateActivePhoto]
  );

  // Batch Copy / Paste adjustments (excludes AI skin masks by default unless explicitly checked)
  const applyBlocksToPhoto = useCallback(
    async (
      target: PhotoAsset,
      srcLayer: EditorLayer,
      srcLayers: EditorLayer[],
      srcName: string,
      blocks: AdjustmentBlockSelection,
      replaceStructure = false
    ): Promise<PhotoAsset> => {
      if (replaceStructure) {
        const newLayers: EditorLayer[] = [];
        for (const sl of srcLayers) {
          if (sl.type === "ai-fill") continue;
          let mask = sl.mask;
          if (blocks.zones && sl.type !== "color") {
            const seg = await segmentImageZone(target.src, sl.type, {
              sampleKey: target.sampleKey,
              resolution: 256,
            });
            mask = seg.mask;
          }
          const cloned = cloneLayerForSync(sl, mask);
          if (!blocks.develop) cloned.develop = { ...DEFAULT_DEVELOP };
          if (!blocks.curves) cloned.curves = createDefaultCurves();
          if (!blocks.colorWheels) cloned.colorWheels = createDefaultColorWheels();
          if (blocks.hueCurves === false) cloned.hueCurves = createDefaultHueCurves();
          if (!blocks.colorEditor) cloned.colorEditor = createDefaultColorEditor();
          if (!blocks.detailEffects) {
            cloned.detail = { ...DEFAULT_DETAIL };
            cloned.effects = { ...DEFAULT_EFFECTS };
          }
          if (!blocks.zones) {
            cloned.zoneParams = {
              skin: { ...DEFAULT_ZONE_PARAMS.skin },
              eyes: { ...DEFAULT_ZONE_PARAMS.eyes },
              clothing: { ...DEFAULT_ZONE_PARAMS.clothing },
              background: { ...DEFAULT_ZONE_PARAMS.background },
            };
          }
          newLayers.push(cloned);
        }
        return {
          ...target,
          layers: newLayers,
          selectedLayerId: newLayers[0]?.id ?? null,
          syncedFrom: srcName,
          updatedAt: new Date().toISOString(),
        };
      }

      const updatedLayers = [...target.layers];
      const wantsHueCurves = blocks.hueCurves ?? true;
      const wantsColorBlock =
        blocks.develop ||
        blocks.curves ||
        blocks.colorWheels ||
        wantsHueCurves ||
        blocks.colorEditor ||
        blocks.detailEffects;

      if (wantsColorBlock) {
        const idx = updatedLayers.findIndex(
          (l) => l.type === "color" && !(l.mask.enabled && l.mask.dataUrl)
        );
        if (idx >= 0) {
          const cur = updatedLayers[idx];
          updatedLayers[idx] = {
            ...cur,
            develop: blocks.develop ? { ...srcLayer.develop } : cur.develop,
            curves: blocks.curves ? cloneCurves(srcLayer.curves) : cur.curves,
            colorWheels: blocks.colorWheels
              ? cloneColorWheels(srcLayer.colorWheels)
              : cur.colorWheels,
            hueCurves: wantsHueCurves
              ? cloneHueCurves(srcLayer.hueCurves)
              : cur.hueCurves,
            colorEditor: blocks.colorEditor
              ? cloneColorEditor(srcLayer.colorEditor)
              : cur.colorEditor,
            detail: blocks.detailEffects
              ? { ...DEFAULT_DETAIL, ...(srcLayer.detail ?? {}) }
              : cur.detail,
            effects: blocks.detailEffects
              ? { ...DEFAULT_EFFECTS, ...(srcLayer.effects ?? {}) }
              : cur.effects,
          };
        } else {
          updatedLayers.unshift(
            createDefaultLayer("color", {
              name: srcLayer.name,
              develop: blocks.develop ? { ...srcLayer.develop } : { ...DEFAULT_DEVELOP },
              curves: blocks.curves ? cloneCurves(srcLayer.curves) : createDefaultCurves(),
              colorWheels: blocks.colorWheels
                ? cloneColorWheels(srcLayer.colorWheels)
                : createDefaultColorWheels(),
              hueCurves: wantsHueCurves
                ? cloneHueCurves(srcLayer.hueCurves)
                : createDefaultHueCurves(),
              colorEditor: blocks.colorEditor
                ? cloneColorEditor(srcLayer.colorEditor)
                : createDefaultColorEditor(),
              detail: blocks.detailEffects
                ? { ...DEFAULT_DETAIL, ...(srcLayer.detail ?? {}) }
                : { ...DEFAULT_DETAIL },
              effects: blocks.detailEffects
                ? { ...DEFAULT_EFFECTS, ...(srcLayer.effects ?? {}) }
                : { ...DEFAULT_EFFECTS },
            })
          );
        }
      }

      if (blocks.zones) {
        for (const zone of ["skin", "eyes", "clothing", "background"] as ZoneId[]) {
          const srcZone = [...srcLayers].reverse().find((l) => l.type === zone);
          if (!srcZone) continue;
          const seg = await segmentImageZone(target.src, zone, {
            sampleKey: target.sampleKey,
            resolution: 256,
          });
          const idx = updatedLayers.findIndex((l) => l.type === zone);
          if (idx >= 0) {
            updatedLayers[idx] = {
              ...updatedLayers[idx],
              zoneParams: {
                ...updatedLayers[idx].zoneParams,
                [zone]: { ...srcZone.zoneParams[zone] },
              },
              mask: seg.mask,
            };
          } else {
            updatedLayers.push(
              createDefaultLayer(zone, {
                name: srcZone.name,
                mask: seg.mask,
                zoneParams: { [zone]: { ...srcZone.zoneParams[zone] } },
              })
            );
          }
        }
      }

      return {
        ...target,
        layers: updatedLayers,
        syncedFrom: srcName,
        updatedAt: new Date().toISOString(),
      };
    },
    []
  );

  // Batch Sync Session (Evoto workflow)
  const handleConfirmSync = useCallback(
    async (options: SyncOptions) => {
      if (!project || !activePhoto || !selectedLayer) return;
      const explicitIds =
        selectedPhotoIds.length > 0
          ? selectedPhotoIds.filter((id) => id !== activePhoto.id)
          : null;
      const targets = project.photos.filter((p) =>
        p.id === activePhoto.id ? false : explicitIds ? explicitIds.includes(p.id) : true
      );
      if (targets.length === 0) {
        setSyncOpen(false);
        return;
      }

      const blocks: AdjustmentBlockSelection = options.blocks ?? {
        develop: options.includeColor,
        curves: options.includeColor,
        colorWheels: options.includeColor,
        colorEditor: options.includeColor,
        detailEffects: options.includeColor,
        zones: options.includeZones,
      };

      setSyncing(true);
      try {
        const targetIdSet = new Set(targets.map((t) => t.id));
        const syncedPhotos: PhotoAsset[] = [];

        for (const target of project.photos) {
          if (!targetIdSet.has(target.id)) {
            syncedPhotos.push(target);
            continue;
          }
          const updated = await applyBlocksToPhoto(
            target,
            selectedLayer,
            activePhoto.layers,
            activePhoto.name,
            blocks,
            options.includeLayerStructure
          );
          syncedPhotos.push(updated);
        }

        setProject((prev) =>
          prev
            ? {
                ...prev,
                photos: syncedPhotos,
                updatedAt: new Date().toISOString(),
              }
            : prev
        );
        setSyncOpen(false);
        pushToast(
          `Ajustes sincronizados en ${targets.length} ${
            targets.length === 1 ? "fotografía" : "fotografías"
          }.`,
          "success"
        );
      } catch (err) {
        console.error(err);
        pushToast("Ocurrió un error al sincronizar la sesión.", "error");
      } finally {
        setSyncing(false);
      }
    },
    [activePhoto, applyBlocksToPhoto, project, pushToast, selectedLayer, selectedPhotoIds]
  );

  const handleConfirmCopyPaste = useCallback(
    async (blocks: AdjustmentBlockSelection) => {
      if (!activePhoto || !selectedLayer || !project) return;
      if (pasteModal.mode === "copy") {
        setClipboardAdj({
          sourceName: activePhoto.name,
          sourceLayer: cloneLayerSnapshot(selectedLayer),
          sourceLayers: activePhoto.layers.map(cloneLayerSnapshot),
          copiedAt: new Date().toISOString(),
        });
        setPasteModal((s) => ({ ...s, open: false }));
        pushToast(`Ajustes copiados desde "${activePhoto.name}".`, "success");
        return;
      }

      if (!clipboardAdj) {
        setPasteModal((s) => ({ ...s, open: false }));
        return;
      }

      const targetIds =
        selectedPhotoIds.length > 0 ? selectedPhotoIds : [activePhoto.id];
      const targetSet = new Set(targetIds);

      try {
        const nextPhotos: PhotoAsset[] = [];
        for (const p of project.photos) {
          if (!targetSet.has(p.id)) {
            nextPhotos.push(p);
            continue;
          }
          nextPhotos.push(
            await applyBlocksToPhoto(
              p,
              clipboardAdj.sourceLayer,
              clipboardAdj.sourceLayers,
              clipboardAdj.sourceName,
              blocks,
              false
            )
          );
        }
        setProject((prev) =>
          prev
            ? {
                ...prev,
                photos: nextPhotos,
                updatedAt: new Date().toISOString(),
              }
            : prev
        );
        setPasteModal((s) => ({ ...s, open: false }));
        pushToast(
          `Ajustes pegados en ${targetIds.length} ${
            targetIds.length === 1 ? "fotografía" : "fotografías"
          }.`,
          "success"
        );
      } catch (err) {
        console.error(err);
        pushToast("No se pudieron pegar los ajustes.", "error");
      }
    },
    [
      activePhoto,
      applyBlocksToPhoto,
      clipboardAdj,
      cloneLayerSnapshot,
      pasteModal.mode,
      project,
      pushToast,
      selectedLayer,
      selectedPhotoIds,
    ]
  );

  // Export final rendered image
  const handleConfirmExport = useCallback(
    async (format: ExportFormat, quality: number, maxEdge = 0) => {
      if (!activePhoto) return;
      setExporting(true);
      try {
        const dataUrl = await exportRenderedPhoto(activePhoto, format, quality, maxEdge);
        const ext =
          format === "image/png" ? "png" : format === "image/webp" ? "webp" : "jpg";
        const base = activePhoto.name.replace(/\.[^/.]+$/, "");
        downloadDataUrl(dataUrl, `${slugifyFilename(base)}-rivas.${ext}`);
        setExportOpen(false);
        pushToast(`Exportación completada (.${ext.toUpperCase()}).`, "success");
      } catch (err) {
        console.error(err);
        pushToast("No se pudo exportar la fotografía.", "error");
      } finally {
        setExporting(false);
      }
    },
    [activePhoto, pushToast]
  );

  // Sidecar JSON export/import
  const handleExportJson = useCallback(() => {
    if (!project) return;
    const json = serializeProject(project);
    downloadTextFile(json, `${slugifyFilename(project.name)}.rivas.json`);
    pushToast("Proyecto JSON sidecar exportado.", "success");
  }, [project, pushToast]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = parseProjectJson(text);
        if (!parsed) {
          pushToast("El archivo JSON no tiene un esquema válido.", "error");
          return;
        }
        setProject(parsed);
        pushToast(`Proyecto "${parsed.name}" cargado.`, "success");
      } catch {
        pushToast("Error leyendo el archivo JSON.", "error");
      }
    },
    [pushToast]
  );

  const handleResetSamples = useCallback(async () => {
    setBooting(true);
    clearStoredProject();
    const sample = await buildSampleProject();
    setProject(sample);
    setBooting(false);
    pushToast("Sesión de prueba restaurada.", "info");
  }, [pushToast]);

  const pushLayerStackSnapshot = useCallback((photo: PhotoAsset) => {
    const entry = layerHistoryRef.current.get(photo.id) ?? { undo: [], redo: [] };
    entry.undo = [
      ...entry.undo.slice(-(MAX_HISTORY_STEPS - 1)),
      {
        layers: photo.layers.map(cloneLayerSnapshot),
        selectedLayerId: photo.selectedLayerId,
      },
    ];
    entry.redo = [];
    layerHistoryRef.current.set(photo.id, entry);
  }, [cloneLayerSnapshot]);

  const handleUndoLayerStack = useCallback((): boolean => {
    if (!activePhoto) return false;
    const entry = layerHistoryRef.current.get(activePhoto.id);
    if (!entry || entry.undo.length === 0) return false;
    const prev = entry.undo[entry.undo.length - 1];
    entry.undo = entry.undo.slice(0, -1);
    entry.redo = [
      ...entry.redo.slice(-(MAX_HISTORY_STEPS - 1)),
      {
        layers: activePhoto.layers.map(cloneLayerSnapshot),
        selectedLayerId: activePhoto.selectedLayerId,
      },
    ];
    layerHistoryRef.current.set(activePhoto.id, entry);
    lastGlobalHistoryRef.current = null;
    updateActivePhoto(
      (p) => ({
        ...p,
        layers: prev.layers.map(cloneLayerSnapshot),
        selectedLayerId: prev.selectedLayerId,
      }),
      false
    );
    pushToast("Deshecho.", "info");
    return true;
  }, [activePhoto, cloneLayerSnapshot, pushToast, updateActivePhoto]);

  const handleRedoLayerStack = useCallback((): boolean => {
    if (!activePhoto) return false;
    const entry = layerHistoryRef.current.get(activePhoto.id);
    if (!entry || entry.redo.length === 0) return false;
    const next = entry.redo[entry.redo.length - 1];
    entry.redo = entry.redo.slice(0, -1);
    entry.undo = [
      ...entry.undo.slice(-(MAX_HISTORY_STEPS - 1)),
      {
        layers: activePhoto.layers.map(cloneLayerSnapshot),
        selectedLayerId: activePhoto.selectedLayerId,
      },
    ];
    layerHistoryRef.current.set(activePhoto.id, entry);
    lastGlobalHistoryRef.current = null;
    updateActivePhoto(
      (p) => ({
        ...p,
        layers: next.layers.map(cloneLayerSnapshot),
        selectedLayerId: next.selectedLayerId,
      }),
      false
    );
    pushToast("Rehecho.", "info");
    return true;
  }, [activePhoto, cloneLayerSnapshot, pushToast, updateActivePhoto]);

  const handleDismissGenFillError = useCallback(() => setGenFillError(null), []);
  const handleCloseGenFill = useCallback(() => {
    setGenFillError(null);
    setGenFillForceOpen(false);
    setGenFillMask(null);
    setGenFillDismissed(true);
  }, []);

  const handleOpenGenerativeFill = useCallback(() => {
    if (!activePhoto) return;
    const target = selectedLayer ?? activePhoto.layers[0] ?? null;
    if (target) {
      if (!selectedLayer) {
        updateActivePhoto((p) => ({ ...p, selectedLayerId: target.id }), false);
      }
      // If active layer uses a global full mask (e.g. Revelado Base), paint on a clean
      // dedicated high-res Relleno IA mask so we never turn the whole photo coral or break global edits.
      if (target.mask.source === "full" || target.type === "color") {
        const aspect = (activePhoto.width || 3) / Math.max(1, activePhoto.height || 4);
        const w = aspect >= 1 ? 512 : Math.max(256, Math.round(512 * aspect));
        const h = aspect >= 1 ? Math.max(256, Math.round(512 / aspect)) : 512;
        setGenFillMask({
          enabled: true,
          overlayVisible: true,
          dataUrl: "",
          width: w,
          height: h,
          feather: 12,
          expand: 0,
          source: "brush",
          revision: 1,
        });
        setHasPaintedMask(false);
      } else {
        setGenFillMask(null);
        if (target.mask.dataUrl && !target.mask.overlayVisible) {
          updateActivePhoto(
            (p) => ({
              ...p,
              layers: p.layers.map((l) =>
                l.id === target.id
                  ? { ...l, mask: { ...l.mask, overlayVisible: true } }
                  : l
              ),
            }),
            false
          );
        }
      }
    }
    setGenFillError(null);
    setGenFillDismissed(false);
    setGenFillForceOpen(true);
    setBrush((b) => ({ ...b, active: true, mode: "paint" }));
  }, [activePhoto, selectedLayer, updateActivePhoto]);

  const handleGenerativeFill = useCallback(
    async (prompt: string, maskOverride?: EditorLayer["mask"]) => {
      if (!activePhoto) return;
      if (!user || !accessToken) {
        openAuthModal(
          "Inicia sesión para usar Relleno IA. El editor local sigue disponible sin cuenta."
        );
        return;
      }
      if (credits !== null && credits < AI_ACTION_COSTS.generativeFill) {
        const msg = `No tienes créditos suficientes (${credits} cr.). Recarga créditos para usar Relleno IA.`;
        setGenFillError(msg);
        pushToast(msg, "error");
        return;
      }
      const targetLayer = selectedLayer ?? activePhoto.layers[0] ?? null;
      const effectiveMask =
        maskOverride ??
        (usingDedicatedGenFillMask ? genFillMask : targetLayer?.mask) ??
        undefined;
      const maskDataUrl = effectiveMask?.dataUrl;
      if (!maskDataUrl || !effectiveMask) {
        setGenFillError("Pinta primero una zona con el Pincel.");
        return;
      }
      if (!maskOverride) {
        const hasPixels = await hasPaintedMaskPixels(maskDataUrl);
        if (!hasPixels) {
          setHasPaintedMask(false);
          setGenFillError("Pinta primero una zona con el Pincel.");
          return;
        }
      }

      setGenFillLoading(true);
      setGenFillError(null);
      try {
        // Export current composite (<= 1280px, no red mask overlay) so Gemini matches lighting & color
        const imageDataUrl = await exportRenderedPhoto(
          activePhoto,
          "image/jpeg",
          0.9,
          1280
        );

        const res = await fetch("/api/ai-generative-fill", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            imageDataUrl,
            maskDataUrl,
            prompt,
          }),
        });

        const rawText = await res.text();
        let payload: {
          imageDataUrl?: string;
          model?: string;
          error?: string;
          creditsBalance?: number;
        } = {};
        try {
          payload = JSON.parse(rawText) as typeof payload;
        } catch {
          payload = {};
        }

        if (!res.ok || !payload.imageDataUrl) {
          if (res.status === 401) {
            openAuthModal(
              payload.error || "Tu sesión expiró. Vuelve a iniciar sesión."
            );
          } else if (res.status === 402) {
            void refreshCredits();
          }
          const msg =
            payload.error ||
            `No se pudo generar la edición con IA (HTTP ${res.status}).`;
          setGenFillError(msg);
          pushToast(msg, "error");
          return;
        }

        if (typeof payload.creditsBalance === "number") {
          setCredits(payload.creditsBalance);
        } else {
          void refreshCredits();
        }

        // Snapshot layer stack before inserting so Ctrl/Cmd+Z cleanly removes the AI layer
        pushLayerStackSnapshot(activePhoto);

        const shortPrompt =
          prompt.length > 26 ? `${prompt.slice(0, 26).trim()}…` : prompt;

        const newLayer = createDefaultLayer("ai-fill", {
          name: `IA — ${shortPrompt}`,
          opacity: 100,
          blendMode: "normal",
          aiFill: {
            prompt,
            imageDataUrl: payload.imageDataUrl,
            model: payload.model,
            createdAt: new Date().toISOString(),
          },
          mask: {
            ...effectiveMask,
            enabled: true,
            overlayVisible: false,
            feather: Math.max(12, effectiveMask.feather ?? 0),
            revision: effectiveMask.revision + 1,
          },
        });

        updateActivePhoto(
          (p) => {
            const baseId = targetLayer?.id;
            const nextLayers = p.layers.map((l) =>
              baseId && l.id === baseId
                ? { ...l, mask: { ...l.mask, overlayVisible: false } }
                : l
            );
            const idx = baseId ? nextLayers.findIndex((l) => l.id === baseId) : -1;
            const insertAt = idx >= 0 ? idx + 1 : nextLayers.length;
            nextLayers.splice(insertAt, 0, newLayer);
            return {
              ...p,
              layers: nextLayers,
              selectedLayerId: newLayer.id,
            };
          },
          false
        );

        setBrush((b) => ({ ...b, active: false }));
        setGenFillForceOpen(false);
        setGenFillMask(null);
        setGenFillError(null);
        pushToast(`Capa "${newLayer.name}" añadida. Ctrl+Z para deshacer.`, "success");
      } catch (err) {
        console.error(err);
        const msg = "Error de conexión al llamar a Relleno Generativo IA.";
        setGenFillError(msg);
        pushToast(msg, "error");
      } finally {
        setGenFillLoading(false);
      }
    },
    [
      accessToken,
      activePhoto,
      credits,
      genFillMask,
      openAuthModal,
      pushLayerStackSnapshot,
      pushToast,
      refreshCredits,
      selectedLayer,
      setCredits,
      updateActivePhoto,
      user,
      usingDedicatedGenFillMask,
    ]
  );

  // One-click Gemini background cleanup reusing any existing Fondo layer without duplicating it
  const handleCleanBackgroundWithGemini = useCallback(async () => {
    if (!activePhoto || genFillLoading || segmentingZoneRef.current === "background") {
      return;
    }
    if (!user || !accessToken) {
      openAuthModal(
        "Inicia sesión para usar Limpiar con Gemini. El editor local sigue disponible sin cuenta."
      );
      return;
    }
    if (credits !== null && credits < AI_ACTION_COSTS.generativeFill) {
      pushToast(
        `No tienes créditos suficientes (${credits} cr.). Recarga créditos para limpiar el fondo con IA.`,
        "error"
      );
      return;
    }

    setGenFillError(null);
    setGenFillDismissed(false);
    setGenFillForceOpen(true);

    let bgLayerId = findZoneLayerId(activePhoto, "background");
    let bgMask = bgLayerId
      ? activePhoto.layers.find((l) => l.id === bgLayerId)?.mask
      : undefined;

    if (!bgMask?.dataUrl) {
      segmentingZoneRef.current = "background";
      setSegmentingZone("background");
      try {
        const seg = await segmentImageZone(activePhoto.src, "background", {
          sampleKey: activePhoto.sampleKey,
          resolution: 288,
        });
        bgMask = { ...seg.mask, overlayVisible: false };
        updateActivePhoto((p) => {
          const existingId = findZoneLayerId(p, "background");
          if (existingId) {
            bgLayerId = existingId;
            return {
              ...p,
              selectedLayerId: existingId,
              layers: p.layers.map((l) =>
                l.id === existingId
                  ? {
                      ...l,
                      mask: {
                        ...seg.mask,
                        overlayVisible: false,
                        revision: l.mask.revision + 1,
                      },
                    }
                  : l
              ),
            };
          }
          const fresh = createDefaultLayer("background", {
            name: "Fondo — IA",
            mask: { ...seg.mask, overlayVisible: false },
          });
          bgLayerId = fresh.id;
          return {
            ...p,
            layers: [...p.layers, fresh],
            selectedLayerId: fresh.id,
          };
        });
      } catch (err) {
        console.error(err);
        pushToast("No se pudo segmentar el fondo antes de limpiar.", "error");
        return;
      } finally {
        segmentingZoneRef.current = null;
        setSegmentingZone(null);
      }
    }

    await handleGenerativeFill("Limpiar fondo", bgMask);
  }, [
    accessToken,
    activePhoto,
    credits,
    findZoneLayerId,
    genFillLoading,
    handleGenerativeFill,
    openAuthModal,
    pushToast,
    updateActivePhoto,
    user,
  ]);

  // On-demand Intelligent AI Skin Retouch pipeline:
  // 1) Local MediaPipe surgical masks (skin - eyes/eyebrows/lips/eyelashes, feathered) + optional Gemini Vision intensity diagnosis (0.45..0.75, default 0.60)
  // 2) Controlled fal.ai queue call (strictly on button click)
  // 3) Non-destructive 'Piel — IA' layer mounted directly above 'Revelado Base'
  const handleRunAiSkinRetouch = useCallback(async () => {
    if (
      !activePhoto ||
      skinRetouchStage === "analyzing" ||
      skinRetouchStage === "retouching"
    ) {
      return;
    }

    if (!user || !accessToken) {
      openAuthModal(
        "Inicia sesión para usar Retocar piel (IA). El editor local sigue disponible sin cuenta."
      );
      return;
    }

    if (credits !== null && credits < AI_ACTION_COSTS.skinRetouch) {
      pushToast(
        `No tienes créditos suficientes (${credits} cr.). Recarga créditos para retocar piel con IA.`,
        "error"
      );
      return;
    }

    if (skinRetouchTimerRef.current !== null) {
      window.clearTimeout(skinRetouchTimerRef.current);
      skinRetouchTimerRef.current = null;
    }

    setSkinRetouchStage("analyzing");
    try {
      // Export clean current composite up to 1280px (no ruby-red mask overlays)
      const imageDataUrl = await exportRenderedPhoto(
        activePhoto,
        "image/jpeg",
        0.9,
        1280
      );

      // Run MediaPipe surgical skin/protection mask pair + optional Gemini Vision diagnosis in parallel
      type SkinDiagnosisPayload = {
        configured?: boolean;
        suggestedIntensity?: number;
        nota?: string;
      };
      const diagnosePromise: Promise<SkinDiagnosisPayload> = fetch(
        "/api/ai-skin-diagnose",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageDataUrl }),
        }
      )
        .then(async (diagRes): Promise<SkinDiagnosisPayload> => {
          const text = await diagRes.text();
          try {
            return JSON.parse(text) as SkinDiagnosisPayload;
          } catch {
            return { configured: false, suggestedIntensity: 0.6 };
          }
        })
        .catch((): SkinDiagnosisPayload => ({
          configured: false,
          suggestedIntensity: 0.6,
        }));

      const [surgical, diagnosis] = await Promise.all([
        generateSurgicalSkinMasks(activePhoto.src, {
          sampleKey: activePhoto.sampleKey,
          resolution: 320,
          featherPx: 2.8,
          preferLocal: aiMode === "simulated",
        }),
        diagnosePromise,
      ]);

      const rawIntensity =
        typeof diagnosis.suggestedIntensity === "number" &&
        Number.isFinite(diagnosis.suggestedIntensity)
          ? diagnosis.suggestedIntensity
          : 0.6;
      const suggestedOpacity = Math.round(clamp(rawIntensity, 0.45, 0.75) * 100);

      setSkinRetouchStage("retouching");

      const res = await fetch("/api/ai-skin-retouch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ imageDataUrl, intensity: suggestedOpacity }),
      });

      const rawText = await res.text();
      let payload: {
        imageDataUrl?: string;
        model?: string;
        error?: string;
        creditsBalance?: number;
      } = {};
      try {
        payload = JSON.parse(rawText) as typeof payload;
      } catch {
        payload = {};
      }

      if (!res.ok || !payload.imageDataUrl) {
        setSkinRetouchStage("idle");
        if (res.status === 401) {
          openAuthModal(
            payload.error || "Tu sesión expiró. Vuelve a iniciar sesión."
          );
        } else if (res.status === 402) {
          void refreshCredits();
        }
        pushToast(
          payload.error ||
            `No se pudo retocar la piel con fal.ai (HTTP ${res.status}).`,
          "error"
        );
        return;
      }

      if (typeof payload.creditsBalance === "number") {
        setCredits(payload.creditsBalance);
      } else {
        void refreshCredits();
      }

      // Snapshot layer stack so Ctrl/Cmd+Z cleanly removes/restores 'Piel — IA'
      pushLayerStackSnapshot(activePhoto);

      const newLayer = createDefaultLayer("ai-fill", {
        name: "Piel — IA",
        opacity: suggestedOpacity,
        blendMode: "normal",
        aiFill: {
          prompt: diagnosis.configured
            ? `Retoque editorial fal.ai · opacidad sugerida ${suggestedOpacity}%${diagnosis.nota ? ` (${diagnosis.nota})` : ""}`
            : `Retoque editorial fal.ai · opacidad inicial ${suggestedOpacity}%`,
          imageDataUrl: payload.imageDataUrl,
          model: payload.model,
          createdAt: new Date().toISOString(),
        },
        mask: {
          ...surgical.compositeMask,
          enabled: true,
          overlayVisible: false,
          zone: "skin",
          feather: Math.max(14, surgical.compositeMask.feather ?? 0),
          revision: surgical.compositeMask.revision + 1,
        },
      });

      updateActivePhoto((p) => {
        const nextLayers = [...p.layers];
        // Place directly above 'Revelado Base' (bottom unmasked color layer), never overwriting RAW/base
        const baseIdx = nextLayers.findIndex(
          (l) => l.type === "color" && !(l.mask.enabled && l.mask.dataUrl)
        );
        const insertAt = baseIdx >= 0 ? baseIdx + 1 : Math.min(1, nextLayers.length);
        nextLayers.splice(insertAt, 0, newLayer);
        return {
          ...p,
          layers: nextLayers,
          selectedLayerId: newLayer.id,
        };
      });

      setSkinRetouchStage("done");
      skinRetouchTimerRef.current = window.setTimeout(() => {
        setSkinRetouchStage("idle");
        skinRetouchTimerRef.current = null;
      }, 2200);

      const maskNote = surgical.fallbackUsed ? "máscara local" : "MediaPipe";
      const diagNote = diagnosis.configured ? " · diagnóstico Gemini" : "";
      pushToast(
        `Capa "Piel — IA" (${suggestedOpacity}%, ${maskNote}${diagNote}) añadida. Ctrl+Z para deshacer.`,
        "success"
      );
    } catch (err) {
      console.error(err);
      setSkinRetouchStage("idle");
      pushToast("Error de conexión al retocar piel con fal.ai.", "error");
    }
  }, [
    accessToken,
    activePhoto,
    aiMode,
    credits,
    openAuthModal,
    pushLayerStackSnapshot,
    pushToast,
    refreshCredits,
    setCredits,
    skinRetouchStage,
    updateActivePhoto,
    user,
  ]);

  // Useful studio keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target;
      const isRangeInput =
        target instanceof HTMLInputElement && target.type === "range";
      const isTypingTarget =
        (target instanceof HTMLInputElement && target.type !== "range") ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;
      if (isTypingTarget) {
        return;
      }
      // Keep ArrowLeft/ArrowRight native on focused range sliders for fine value nudging
      if (
        isRangeInput &&
        (e.key === "ArrowLeft" || e.key === "ArrowRight") &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        const maskEntry = selectedLayer
          ? maskHistoryRef.current.get(selectedLayer.id)
          : undefined;
        if (e.shiftKey) {
          if (brush.active && selectedLayer && maskEntry && maskEntry.redo.length > 0) {
            e.preventDefault();
            handleRedoMask();
          } else if (handleRedoLayerStack()) {
            e.preventDefault();
          }
        } else {
          if (brush.active && selectedLayer && maskEntry && maskEntry.undo.length > 0) {
            e.preventDefault();
            handleUndoMask();
          } else if (handleUndoLayerStack()) {
            e.preventDefault();
          }
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "c") {
        if (activePhoto && selectedLayer) {
          e.preventDefault();
          setPasteModal({ open: true, mode: "copy" });
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "v") {
        if (!activePhoto) return;
        e.preventDefault();
        if (!clipboardAdj) {
          pushToast("Primero copia ajustes con Ctrl/Cmd+Shift+C.", "warning");
          return;
        }
        setPasteModal({ open: true, mode: "paste" });
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        const maskEntry = selectedLayer
          ? maskHistoryRef.current.get(selectedLayer.id)
          : undefined;
        if (brush.active && selectedLayer && maskEntry && maskEntry.redo.length > 0) {
          e.preventDefault();
          handleRedoMask();
        } else if (handleRedoLayerStack()) {
          e.preventDefault();
        }
        return;
      }
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === "ArrowLeft" || e.key === "ArrowRight") &&
        project &&
        project.photos.length > 1 &&
        !pasteModal.open &&
        !syncOpen &&
        !exportOpen
      ) {
        const idx = project.photos.findIndex((p) => p.id === activePhoto?.id);
        if (idx >= 0) {
          const nextIdx = e.key === "ArrowRight" ? idx + 1 : idx - 1;
          if (nextIdx >= 0 && nextIdx < project.photos.length) {
            e.preventDefault();
            handleSelectPhoto(project.photos[nextIdx].id, false);
          }
        }
        return;
      }
      if (e.key.toLowerCase() === "b" && selectedLayer) {
        setBrush((b) => ({ ...b, active: !b.active }));
      } else if (e.key.toLowerCase() === "m" && selectedLayer) {
        handleToggleActiveMaskOverlay();
      } else if (e.key === "[" && brush.active) {
        e.preventDefault();
        setBrush((b) => ({
          ...b,
          size: Number(Math.max(0.02, b.size - 0.02).toFixed(2)),
        }));
      } else if (e.key === "]" && brush.active) {
        e.preventDefault();
        setBrush((b) => ({
          ...b,
          size: Number(Math.min(0.24, b.size + 0.02).toFixed(2)),
        }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    activePhoto,
    brush.active,
    clipboardAdj,
    exportOpen,
    handleRedoLayerStack,
    handleRedoMask,
    handleSelectPhoto,
    handleToggleActiveMaskOverlay,
    handleUndoLayerStack,
    handleUndoMask,
    pasteModal.open,
    project,
    pushToast,
    selectedLayer,
    syncOpen,
  ]);

  const EMPTY_LAYERS = useMemo<EditorLayer[]>(() => [], []);
  const handleOpenSync = useCallback(() => setSyncOpen(true), []);
  const handleOpenExport = useCallback(() => setExportOpen(true), []);
  const handleClearBatchSelection = useCallback(() => setSelectedPhotoIds([]), []);
  const handleImportClick = useCallback(() => photoInputRef.current?.click(), []);
  const handleToggleInspectorCollapse = useCallback(
    () => setInspectorCollapsed((c) => !c),
    []
  );
  const handleToggleShadowClipping = useCallback(
    () => setShowShadowClipping((s) => !s),
    []
  );
  const handleToggleHighlightClipping = useCallback(
    () => setShowHighlightClipping((h) => !h),
    []
  );

  const selectedLayerRef = useRef<EditorLayer | null>(selectedLayer);
  const inspectorModeRef = useRef<InspectorMode>(inspectorMode);
  useEffect(() => {
    selectedLayerRef.current = selectedLayer;
  }, [selectedLayer]);
  useEffect(() => {
    inspectorModeRef.current = inspectorMode;
  }, [inspectorMode]);

  const handleApplyPresetStable = useCallback(
    (preset: StudioPreset) => {
      setPreviewPreset(null);
      const layer = selectedLayerRef.current;
      pushModeSnapshot(layer, "develop", true);
      pushModeSnapshot(layer, "color", true);
      pushModeSnapshot(layer, "detail", true);
      handleApplyPreset(preset);
    },
    [handleApplyPreset, pushModeSnapshot]
  );
  const handleUpdateCurveChannelStable = useCallback(
    (ch: CurveChannel, pts: CurvePoint[]) => {
      pushModeSnapshot(selectedLayerRef.current, "color");
      handleUpdateCurveChannel(ch, pts);
    },
    [handleUpdateCurveChannel, pushModeSnapshot]
  );
  const handleResetAllCurvesStable = useCallback(() => {
    pushModeSnapshot(selectedLayerRef.current, "color", true);
    handleResetAllCurves();
  }, [handleResetAllCurves, pushModeSnapshot]);
  const handleUpdateColorWheelStable = useCallback(
    (id: ColorWheelId, next: ColorWheelValue) => {
      pushModeSnapshot(selectedLayerRef.current, "color");
      handleUpdateColorWheel(id, next);
    },
    [handleUpdateColorWheel, pushModeSnapshot]
  );
  const handleResetColorWheelsStable = useCallback(() => {
    pushModeSnapshot(selectedLayerRef.current, "color", true);
    handleResetColorWheels();
  }, [handleResetColorWheels, pushModeSnapshot]);
  const handleUpdateHueCurveStable = useCallback(
    (channel: HueCurveChannel, nextPoints: HueCurvePoint[]) => {
      pushModeSnapshot(selectedLayerRef.current, "color");
      handleUpdateHueCurve(channel, nextPoints);
    },
    [handleUpdateHueCurve, pushModeSnapshot]
  );
  const handleResetHueCurveChannelStable = useCallback(
    (channel: HueCurveChannel) => {
      pushModeSnapshot(selectedLayerRef.current, "color", true);
      handleResetHueCurveChannel(channel);
    },
    [handleResetHueCurveChannel, pushModeSnapshot]
  );
  const handleResetAllHueCurvesStable = useCallback(() => {
    pushModeSnapshot(selectedLayerRef.current, "color", true);
    handleResetAllHueCurves();
  }, [handleResetAllHueCurves, pushModeSnapshot]);
  const handleUpdateColorEditorStable = useCallback(
    (updater: (prev: ColorEditorParams) => ColorEditorParams) => {
      pushModeSnapshot(selectedLayerRef.current, "color");
      handleUpdateColorEditor(updater);
    },
    [handleUpdateColorEditor, pushModeSnapshot]
  );
  const handleResetColorEditorStable = useCallback(() => {
    pushModeSnapshot(selectedLayerRef.current, "color", true);
    handleResetColorEditor();
  }, [handleResetColorEditor, pushModeSnapshot]);
  const handleUpdateDetailStable = useCallback(
    (patch: Partial<DetailParams>) => {
      pushModeSnapshot(
        selectedLayerRef.current,
        inspectorModeRef.current === "detail" ? "detail" : "develop"
      );
      handleUpdateDetail(patch);
    },
    [handleUpdateDetail, pushModeSnapshot]
  );
  const handleResetDetailStable = useCallback(() => {
    pushModeSnapshot(
      selectedLayerRef.current,
      inspectorModeRef.current === "detail" ? "detail" : "develop",
      true
    );
    handleResetDetail();
  }, [handleResetDetail, pushModeSnapshot]);
  const handleUpdateEffectsStable = useCallback(
    (patch: Partial<EffectsParams>) => {
      pushModeSnapshot(selectedLayerRef.current, "detail");
      handleUpdateEffects(patch);
    },
    [handleUpdateEffects, pushModeSnapshot]
  );
  const handleUpdateZoneParamsStable = useCallback(
    <Z extends ZoneId>(zone: Z, patch: Partial<ZoneParamsMap[Z]>) => {
      pushModeSnapshot(selectedLayerRef.current, "masks");
      handleUpdateZoneParams(zone, patch);
    },
    [handleUpdateZoneParams, pushModeSnapshot]
  );
  const handleResetZoneStable = useCallback(
    (zone: ZoneId) => {
      pushModeSnapshot(selectedLayerRef.current, "masks", true);
      handleResetZone(zone);
    },
    [handleResetZone, pushModeSnapshot]
  );

  const handleOpenAuth = useCallback(() => {
    openAuthModal();
  }, [openAuthModal]);

  const handleSignOut = useCallback(() => {
    void signOut().then(() => {
      pushToast("Sesión cerrada.", "info");
    });
  }, [pushToast, signOut]);

  const activeMaskHistory = selectedLayer
    ? maskHistoryMeta[selectedLayer.id] ?? { canUndo: false, canRedo: false }
    : { canUndo: false, canRedo: false };

  if (booting || !project) {
    return (
      <div className="flex h-[100dvh] w-full flex-col items-center justify-center gap-3 bg-[#121212] text-[#a1a1aa]">
        <Loader2 className="h-5 w-5 animate-spin text-[#fc5f2b]" />
        <p className="font-mono text-[11px] font-normal tracking-[-0.006em] uppercase">
          Inicializando motor Rivas Studio AI…
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#121212] text-[#f4f4f5]">
      {/* Hidden shared import input for Filmstrip / Empty State */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleImportPhotos(e.target.files);
            e.target.value = "";
          }
        }}
      />

      <TopBar
        projectName={project.name}
        saveStatus={saveStatus}
        viewMode={viewMode}
        photoCount={project.photos.length}
        hasActivePhoto={Boolean(activePhoto)}
        userEmail={user?.email ?? null}
        creditsBalance={credits}
        onOpenAuth={handleOpenAuth}
        onSignOut={handleSignOut}
        onRenameProject={handleRenameProject}
        onImportPhotos={handleImportPhotos}
        onViewModeChange={setViewMode}
        onOpenSync={handleOpenSync}
        onOpenExport={handleOpenExport}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onResetSamples={handleResetSamples}
      />

      {/* Responsive Workspace: 3-column desktop (lg:) / Top Canvas + Bottom Sheet mobile (< lg) */}
      <StudioInteractionContext.Provider value={handleInteractionChange}>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Layer Stack: left sidebar on lg:, bottom drawer on < lg when tab === "layers" */}
        <div
          className={`${
            mobileTab === "layers"
              ? "order-2 flex min-h-0 w-full flex-1 overflow-hidden"
              : "hidden"
          } lg:order-1 lg:flex lg:h-full lg:w-auto lg:flex-none lg:shrink-0`}
        >
          <LayerStackPanel
            layers={activePhoto?.layers ?? EMPTY_LAYERS}
            selectedLayerId={selectedLayer?.id ?? null}
            brush={brush}
            hasActivePhoto={Boolean(activePhoto)}
            canUndoMask={activeMaskHistory.canUndo}
            canRedoMask={activeMaskHistory.canRedo}
            onSelectLayer={handleSelectLayer}
            onAddLayer={handleAddLayer}
            onUpdateLayer={handleUpdateLayer}
            onMoveLayer={handleMoveLayer}
            onReorderLayers={handleReorderLayers}
            onDuplicateLayer={handleDuplicateLayer}
            onDeleteLayer={handleDeleteLayer}
            onToggleMaskOverlay={handleToggleMaskOverlay}
            onBrushChange={setBrush}
            onMaskAction={handleMaskAction}
            onUndoMask={handleUndoMask}
            onRedoMask={handleRedoMask}
          />
        </div>

        {/* Main Canvas (+ horizontal Filmstrip on desktop lg:) */}
        <main className="order-1 flex h-[52dvh] min-h-[50dvh] w-full shrink-0 flex-col overflow-hidden lg:order-2 lg:h-auto lg:min-h-0 lg:flex-1 lg:shrink">
          <CanvasViewport
            photo={displayPhoto}
            viewMode={viewMode}
            brush={brush}
            splitPosition={splitPosition}
            hasMaskOverlay={Boolean(
              usingDedicatedGenFillMask || selectedLayer?.mask.overlayVisible
            )}
            activeLayerId={
              usingDedicatedGenFillMask
                ? `__genfill__:${activePhoto?.id ?? "none"}`
                : selectedLayer?.id ?? null
            }
            activeMask={
              usingDedicatedGenFillMask ? genFillMask : selectedLayer?.mask ?? null
            }
            hasPaintedMask={hasPaintedMask}
            isInteracting={isInteracting || Boolean(previewPreset)}
            isPresetPreview={Boolean(previewPreset)}
            showShadowClipping={showShadowClipping}
            showHighlightClipping={showHighlightClipping}
            scopeMode={scopeMode}
            onVectorscopeUpdate={setVectorscope}
            huePickerActive={huePickerActive}
            onPickHueColor={handlePickHueColor}
            generativeFillVisible={Boolean(
              activePhoto &&
                (genFillForceOpen ||
                  (selectedLayer &&
                    brush.active &&
                    selectedLayer.mask.dataUrl &&
                    (selectedLayer.mask.source === "brush" ||
                      selectedLayer.mask.enabled) &&
                    !genFillDismissed))
            )}
            generativeFillLoading={genFillLoading}
            generativeFillError={genFillError}
            onGenerativeFillSubmit={handleGenerativeFill}
            onGenerativeFillDismissError={handleDismissGenFillError}
            onGenerativeFillClose={handleCloseGenFill}
            onOpenGenerativeFill={handleOpenGenerativeFill}
            onSplitChange={setSplitPosition}
            onToggleActiveMaskOverlay={handleToggleActiveMaskOverlay}
            onHistogramUpdate={setHistogram}
            onMaskCommit={handleMaskCommit}
            onMaskPixelStateChange={setHasPaintedMask}
            onBrushModeChange={handleBrushModeChange}
            onBrushSizeChange={handleBrushSizeChange}
            onClearMask={handleClearActiveMask}
            onDropFiles={handleImportPhotos}
            onLoadSamples={handleResetSamples}
            onImportClick={handleImportClick}
            providerLabel={activeProviderId}
          />
          <div className="hidden min-h-0 shrink-0 lg:block">
            <Filmstrip
              photos={project.photos}
              activePhotoId={activePhoto?.id ?? null}
              selectedPhotoIds={selectedPhotoIds}
              onSelectPhoto={handleSelectPhoto}
              onToggleBatchPhoto={handleToggleBatchPhoto}
              onClearBatchSelection={handleClearBatchSelection}
              onSyncSelected={handleOpenSync}
              onRemovePhoto={handleRemovePhoto}
              onImportClick={handleImportClick}
            />
          </div>
        </main>

        {/* Mobile Sessions (Filmstrip Grid) drawer (< lg when tab === "sessions") */}
        {mobileTab === "sessions" && (
          <div className="c1-scroll order-2 flex min-h-0 w-full flex-1 flex-col overflow-y-auto overflow-x-hidden border-t border-white/[0.06] bg-[#121212] lg:hidden">
            <Filmstrip
              variant="grid"
              photos={project.photos}
              activePhotoId={activePhoto?.id ?? null}
              selectedPhotoIds={selectedPhotoIds}
              onSelectPhoto={handleSelectPhoto}
              onToggleBatchPhoto={handleToggleBatchPhoto}
              onClearBatchSelection={handleClearBatchSelection}
              onSyncSelected={handleOpenSync}
              onRemovePhoto={handleRemovePhoto}
              onImportClick={handleImportClick}
            />
          </div>
        )}

        {/* Inspector: right sidebar on lg:, bottom drawer on < lg when tab === "adjust" */}
        <div
          className={`${
            mobileTab === "adjust"
              ? "order-2 flex min-h-0 w-full flex-1 overflow-hidden"
              : "hidden"
          } lg:order-3 lg:flex lg:h-full lg:w-auto lg:flex-none lg:shrink-0`}
        >
          <InspectorPanel
            collapsed={inspectorCollapsed}
            onToggleCollapse={handleToggleInspectorCollapse}
            activeMode={inspectorMode}
            onModeChange={setInspectorMode}
            canRevertMode={Boolean(
              selectedLayer && modeHistoryMeta[`${selectedLayer.id}:${inspectorMode}`]
            )}
            onRevertMode={handleRevertInspectorMode}
            onResetMode={handleResetInspectorMode}
            histogram={histogram}
            vectorscope={vectorscope}
            scopeMode={scopeMode}
            onScopeModeChange={setScopeMode}
            layers={activePhoto?.layers ?? EMPTY_LAYERS}
            selectedLayer={selectedLayer}
            segmentingZone={segmentingZone}
            providerId={activeProviderId}
            aiMode={aiMode}
            onToggleAiMode={handleToggleAiMode}
            showShadowClipping={showShadowClipping}
            showHighlightClipping={showHighlightClipping}
            onToggleShadowClipping={handleToggleShadowClipping}
            onToggleHighlightClipping={handleToggleHighlightClipping}
            presets={allPresets}
            activePresetId={activePresetId}
            onHoverPreset={setPreviewPreset}
            onApplyPreset={handleApplyPresetStable}
            onSavePreset={handleSavePreset}
            onDeletePreset={handleDeletePreset}
            onUpdateDevelop={handleUpdateDevelop}
            onUpdateCurveChannel={handleUpdateCurveChannelStable}
            onResetAllCurves={handleResetAllCurvesStable}
            onUpdateColorWheel={handleUpdateColorWheelStable}
            onResetColorWheels={handleResetColorWheelsStable}
            hueCurveChannel={hueCurveChannel}
            onHueCurveChannelChange={setHueCurveChannel}
            huePickerActive={huePickerActive}
            onToggleHuePicker={handleToggleHuePicker}
            onUpdateHueCurve={handleUpdateHueCurveStable}
            onResetHueCurveChannel={handleResetHueCurveChannelStable}
            onResetAllHueCurves={handleResetAllHueCurvesStable}
            onUpdateColorEditor={handleUpdateColorEditorStable}
            onResetColorEditor={handleResetColorEditorStable}
            onUpdateDetail={handleUpdateDetailStable}
            onResetDetail={handleResetDetailStable}
            onUpdateEffects={handleUpdateEffectsStable}
            onUpdateZoneParams={handleUpdateZoneParamsStable}
            onResetZone={handleResetZoneStable}
            onToggleZoneMaskOverlay={handleToggleZoneMaskOverlay}
            onRunAutoSegment={handleRunAutoSegment}
            onLinkOrCreateZoneLayer={handleLinkOrCreateZoneLayer}
            onSplitSkinLayers={handleSplitSkinLayers}
            skinRetouchStage={skinRetouchStage}
            onRunAiSkinRetouch={handleRunAiSkinRetouch}
            bgCleanLoading={genFillLoading || segmentingZone === "background"}
            onCleanBackgroundWithGemini={handleCleanBackgroundWithGemini}
          />
        </div>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar (< lg) */}
      <nav
        aria-label="Paneles de edición"
        className="flex shrink-0 items-center justify-around border-t border-white/[0.06] bg-[#1a1a1a] px-2 pb-[env(safe-area-inset-bottom)] select-none lg:hidden"
      >
        {(
          [
            { id: "adjust", label: "Ajustes", icon: SlidersHorizontal },
            { id: "layers", label: "Capas", icon: Layers },
            { id: "sessions", label: "Sesiones", icon: Images },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              id={`mobile-tab-${tab.id}`}
              onClick={() => setMobileTab(tab.id)}
              className={`relative flex h-12 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium tracking-[0.01em] transition-colors ${
                active ? "text-[#fc5f2b]" : "text-[#a1a1aa]"
              }`}
            >
              {active && (
                <span className="absolute inset-x-6 top-0 h-[2px] rounded-full bg-[#fc5f2b]" />
              )}
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
      </StudioInteractionContext.Provider>

      <ExportModal
        open={exportOpen}
        photo={activePhoto}
        exporting={exporting}
        onClose={() => setExportOpen(false)}
        onConfirm={handleConfirmExport}
      />

      <SyncModal
        open={syncOpen}
        sourceName={activePhoto?.name ?? ""}
        selectedSubsetCount={
          selectedPhotoIds.filter((id) => id !== activePhoto?.id).length
        }
        targetCount={
          selectedPhotoIds.length > 0
            ? selectedPhotoIds.filter((id) => id !== activePhoto?.id).length
            : Math.max(0, project.photos.length - 1)
        }
        syncing={syncing}
        onClose={() => setSyncOpen(false)}
        onConfirm={handleConfirmSync}
      />

      <PasteAdjustmentsModal
        open={pasteModal.open}
        mode={pasteModal.mode}
        sourceName={
          pasteModal.mode === "copy"
            ? activePhoto?.name ?? ""
            : clipboardAdj?.sourceName ?? ""
        }
        targetLabel={
          selectedPhotoIds.length > 0
            ? `${selectedPhotoIds.length} ${
                selectedPhotoIds.length === 1 ? "foto seleccionada" : "fotos seleccionadas"
              }`
            : activePhoto?.name ?? ""
        }
        initialBlocks={{
          develop: true,
          curves: true,
          colorWheels: true,
          hueCurves: true,
          colorEditor: true,
          detailEffects: true,
          zones: false,
        }}
        onClose={() => setPasteModal((s) => ({ ...s, open: false }))}
        onConfirm={handleConfirmCopyPaste}
      />

      <ToastStack toasts={toasts} />
    </div>
  );
}
