"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Aperture,
  Check,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Home,
  ImagePlus,
  LayoutGrid,
  Loader2,
  RotateCcw,
  Sparkles,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import {
  PhotoAsset,
  PhotoRating,
  StudioPreset,
  StudioProject,
  ToastItem,
} from "@/types/editor";
import {
  DEFAULT_DETAIL,
  DEFAULT_DEVELOP,
  DEFAULT_EFFECTS,
  cloneColorEditor,
  cloneColorWheels,
  cloneCurves,
  createDefaultColorEditor,
  createDefaultColorWheels,
  createDefaultLayer,
  isLayerEdited,
} from "@/engine/defaults";
import { createDefaultCurves } from "@/engine/curveUtils";
import { BUILTIN_PRESETS, loadCustomPresets } from "@/engine/presets";
import {
  CULLING_FLAG_META,
  reviewPhotoForCulling,
} from "@/engine/cullingEngine";
import { buildSampleProject } from "@/engine/sampleSession";
import {
  loadProjectFromLocalStorage,
  saveProjectToLocalStorage,
} from "@/engine/storage";
import {
  compressImportedImage,
  readFileAsDataUrl,
  uid,
} from "@/lib/utils";
import { ToastStack } from "./Toast";

type FilterTab = "all" | "approved" | "rejected" | "alerts";

export function LibraryGallery() {
  const router = useRouter();
  const [project, setProject] = useState<StudioProject | null>(null);
  const [booting, setBooting] = useState(true);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const lastClickedIdRef = useRef<string | null>(null);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const presetMenuRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [reviewing, setReviewing] = useState(false);
  const [reviewProgress, setReviewProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "warning" | "idle">(
    "saved"
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [customPresets, setCustomPresets] = useState<StudioPreset[]>([]);

  const allPresets = useMemo<StudioPreset[]>(
    () => [...customPresets, ...BUILTIN_PRESETS],
    [customPresets]
  );

  const pushToast = useCallback(
    (message: string, tone: ToastItem["tone"] = "info") => {
      const id = uid("toast");
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  // Hydrate shared session project & custom presets from localStorage (falls back to sample portraits)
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

  // Debounced autosave synced with /studio
  const hasHydratedRef = useRef(false);
  useEffect(() => {
    if (!project || booting) return;
    const savingTimer = hasHydratedRef.current
      ? window.setTimeout(() => setSaveStatus("saving"), 0)
      : null;
    hasHydratedRef.current = true;
    const timer = window.setTimeout(() => {
      const res = saveProjectToLocalStorage(project);
      if (res.ok) setSaveStatus("saved");
      else if (res.reason === "quota") setSaveStatus("warning");
      else setSaveStatus("idle");
    }, 350);
    return () => {
      if (savingTimer !== null) window.clearTimeout(savingTimer);
      window.clearTimeout(timer);
    };
  }, [project, booting]);

  // Close preset popover on outside click
  useEffect(() => {
    if (!presetMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (
        presetMenuRef.current &&
        !presetMenuRef.current.contains(e.target as Node)
      ) {
        setPresetMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [presetMenuOpen]);

  const counts = useMemo(() => {
    const photos = project?.photos ?? [];
    return {
      all: photos.length,
      approved: photos.filter((p) => p.rating === "approved").length,
      rejected: photos.filter((p) => p.rating === "rejected").length,
      alerts: photos.filter((p) => Boolean(p.culling?.suggestedReject)).length,
    };
  }, [project]);

  const filteredPhotos = useMemo(() => {
    const photos = project?.photos ?? [];
    if (filter === "approved") return photos.filter((p) => p.rating === "approved");
    if (filter === "rejected") return photos.filter((p) => p.rating === "rejected");
    if (filter === "alerts") {
      return photos.filter((p) => Boolean(p.culling?.suggestedReject));
    }
    return photos;
  }, [filter, project]);

  const handleCardClick = useCallback(
    (e: React.MouseEvent, photoId: string) => {
      const isCtrl = e.metaKey || e.ctrlKey;
      const isShift = e.shiftKey;

      if (isShift && lastClickedIdRef.current) {
        const ids = filteredPhotos.map((p) => p.id);
        const start = ids.indexOf(lastClickedIdRef.current);
        const end = ids.indexOf(photoId);
        if (start >= 0 && end >= 0) {
          const [lo, hi] = start < end ? [start, end] : [end, start];
          const rangeIds = ids.slice(lo, hi + 1);
          setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
          lastClickedIdRef.current = photoId;
          return;
        }
      }

      if (isCtrl) {
        setSelectedIds((prev) =>
          prev.includes(photoId)
            ? prev.filter((id) => id !== photoId)
            : [...prev, photoId]
        );
        lastClickedIdRef.current = photoId;
        return;
      }

      setSelectedIds([photoId]);
      lastClickedIdRef.current = photoId;
    },
    [filteredPhotos]
  );

  const toggleSelectCheckbox = useCallback((photoId: string) => {
    setSelectedIds((prev) =>
      prev.includes(photoId)
        ? prev.filter((id) => id !== photoId)
        : [...prev, photoId]
    );
    lastClickedIdRef.current = photoId;
  }, []);

  const openPhotoInEditor = useCallback(
    (photoId: string) => {
      if (!project) return;
      const updated: StudioProject = {
        ...project,
        activePhotoId: photoId,
        updatedAt: new Date().toISOString(),
      };
      saveProjectToLocalStorage(updated);
      setProject(updated);
      router.push("/studio");
    },
    [project, router]
  );

  const setBatchRating = useCallback(
    (ids: string[], rating: PhotoRating, clearAlert = false) => {
      if (ids.length === 0) return;
      const set = new Set(ids);
      setProject((prev) =>
        prev
          ? {
              ...prev,
              photos: prev.photos.map((p) =>
                set.has(p.id)
                  ? {
                      ...p,
                      rating,
                      culling:
                        clearAlert && p.culling
                          ? { ...p.culling, suggestedReject: false }
                          : p.culling,
                      updatedAt: new Date().toISOString(),
                    }
                  : p
              ),
              updatedAt: new Date().toISOString(),
            }
          : prev
      );
      const label =
        rating === "approved"
          ? "aprobadas"
          : rating === "rejected"
            ? "descartadas"
            : "restauradas";
      pushToast(
        `${ids.length} ${ids.length === 1 ? "fotografía" : "fotografías"} marcadas como ${label}.`,
        rating === "rejected" ? "warning" : "success"
      );
    },
    [pushToast]
  );

  const handleRestorePhoto = useCallback(
    (photoId: string) => {
      setProject((prev) =>
        prev
          ? {
              ...prev,
              photos: prev.photos.map((p) =>
                p.id === photoId
                  ? {
                      ...p,
                      rating: "approved",
                      culling: p.culling
                        ? { ...p.culling, suggestedReject: false }
                        : p.culling,
                      updatedAt: new Date().toISOString(),
                    }
                  : p
              ),
              updatedAt: new Date().toISOString(),
            }
          : prev
      );
      pushToast("Alerta descartada y foto restaurada como aprobada.", "success");
    },
    [pushToast]
  );

  const handleApplyPresetToSelected = useCallback(
    (preset: StudioPreset) => {
      if (selectedIds.length === 0) return;
      const idSet = new Set(selectedIds);
      setProject((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          photos: prev.photos.map((photo) => {
            if (!idSet.has(photo.id)) return photo;
            const developPatch = { ...DEFAULT_DEVELOP, ...preset.develop };
            const curvesPatch = preset.curves
              ? cloneCurves({ ...createDefaultCurves(), ...preset.curves })
              : createDefaultCurves();
            const wheelsPatch = preset.colorWheels
              ? cloneColorWheels(preset.colorWheels)
              : createDefaultColorWheels();
            const editorPatch = preset.colorEditor
              ? cloneColorEditor(preset.colorEditor)
              : createDefaultColorEditor();
            const detailPatch = { ...DEFAULT_DETAIL, ...(preset.detail ?? {}) };
            const effectsPatch = { ...DEFAULT_EFFECTS, ...(preset.effects ?? {}) };

            const targetIdx = photo.layers.findIndex(
              (l) => l.type === "color" && !(l.mask.enabled && l.mask.dataUrl)
            );
            let nextLayers = [...photo.layers];
            if (targetIdx >= 0) {
              nextLayers[targetIdx] = {
                ...nextLayers[targetIdx],
                develop: developPatch,
                curves: curvesPatch,
                colorWheels: wheelsPatch,
                colorEditor: editorPatch,
                detail: detailPatch,
                effects: effectsPatch,
              };
            } else {
              nextLayers = [
                createDefaultLayer("color", {
                  name: "Revelado Base",
                  develop: developPatch,
                  curves: curvesPatch,
                  colorWheels: wheelsPatch,
                  colorEditor: editorPatch,
                  detail: detailPatch,
                  effects: effectsPatch,
                }),
                ...nextLayers,
              ];
            }
            return {
              ...photo,
              layers: nextLayers,
              syncedFrom: `Preset: ${preset.name}`,
              updatedAt: new Date().toISOString(),
            };
          }),
          updatedAt: new Date().toISOString(),
        };
      });
      setPresetMenuOpen(false);
      pushToast(
        `Preset "${preset.name}" aplicado a ${selectedIds.length} ${
          selectedIds.length === 1 ? "foto" : "fotos"
        }.`,
        "success"
      );
    },
    [pushToast, selectedIds]
  );

  const handleImportPhotos = useCallback(
    async (files: FileList) => {
      const valid = Array.from(files).filter((f) =>
        /^image\/(jpeg|png|webp)$/i.test(f.type)
      );
      if (valid.length === 0) {
        pushToast("Solo se admiten JPG, PNG y WEBP.", "warning");
        return;
      }

      const added: PhotoAsset[] = [];
      for (const file of valid) {
        try {
          const rawUrl = await readFileAsDataUrl(file);
          const compressed = await compressImportedImage(rawUrl, 1600, 0.88);
          const base = createDefaultLayer("color", { name: "Revelado Base" });
          added.push({
            id: uid("photo"),
            name: file.name,
            src: compressed.dataUrl,
            width: compressed.width,
            height: compressed.height,
            layers: [base],
            selectedLayerId: base.id,
            rating: "none",
            updatedAt: new Date().toISOString(),
          });
        } catch (err) {
          console.error(err);
        }
      }

      if (added.length > 0) {
        setProject((prev) =>
          prev
            ? {
                ...prev,
                photos: [...prev.photos, ...added],
                updatedAt: new Date().toISOString(),
              }
            : prev
        );
        pushToast(
          `${added.length} ${added.length === 1 ? "foto añadida" : "fotos añadidas"} a la sesión.`,
          "success"
        );
      }
    },
    [pushToast]
  );

  // AI Culling Assistant (Gemini Vision when GEMINI_API_KEY is configured, local fallback otherwise)
  const handleRunAiCulling = useCallback(async () => {
    if (!project || project.photos.length === 0 || reviewing) return;
    setReviewing(true);
    setReviewProgress({ done: 0, total: project.photos.length });

    let allowRemote = true;
    let flaggedCount = 0;
    let usedGemini = false;
    const updatedMap = new Map<string, PhotoAsset["culling"]>();

    try {
      for (let i = 0; i < project.photos.length; i++) {
        const photo = project.photos[i];
        const { result, remoteAvailable } = await reviewPhotoForCulling(
          photo,
          allowRemote
        );
        if (!remoteAvailable) allowRemote = false;
        if (result.source === "gemini-vision") usedGemini = true;
        if (result.suggestedReject) flaggedCount++;
        updatedMap.set(photo.id, result);
        setReviewProgress({ done: i + 1, total: project.photos.length });
      }

      setProject((prev) =>
        prev
          ? {
              ...prev,
              photos: prev.photos.map((p) => {
                const nextCull = updatedMap.get(p.id);
                return nextCull
                  ? { ...p, culling: nextCull, updatedAt: new Date().toISOString() }
                  : p;
              }),
              updatedAt: new Date().toISOString(),
            }
          : prev
      );

      if (flaggedCount > 0) {
        setFilter("alerts");
      }

      pushToast(
        `Revisión completada (${usedGemini ? "Gemini Vision" : "Análisis local"}): ${flaggedCount} ${
          flaggedCount === 1 ? "alerta sugerida" : "alertas sugeridas"
        }. Ningún archivo fue eliminado.`,
        flaggedCount > 0 ? "warning" : "success"
      );
    } catch (err) {
      console.error(err);
      pushToast("Error durante la revisión con IA.", "error");
    } finally {
      setReviewing(false);
    }
  }, [project, pushToast, reviewing]);

  if (booting || !project) {
    return (
      <div className="flex h-[100dvh] w-full flex-col items-center justify-center gap-3 bg-[#121212] text-[#a1a1aa]">
        <Loader2 className="h-5 w-5 animate-spin text-[#fc5f2b]" />
        <p className="font-mono text-[11px] uppercase tracking-[-0.006em]">
          Cargando galería de sesión…
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] w-full flex-col bg-[#0d0d0d] text-[#f4f4f5]">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleImportPhotos(e.target.files);
            e.target.value = "";
          }
        }}
      />

      {/* Top Header */}
      <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-[#121212]/95 px-3 backdrop-blur-md md:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/"
            title="Ir al Inicio"
            className="studio-press flex h-7 w-7 shrink-0 items-center justify-center rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] text-[#f4f4f5] hover:border-[#fc5f2b]/60 hover:text-[#fc5f2b]"
          >
            <Aperture className="h-3.5 w-3.5" />
          </Link>

          <Link
            href="/"
            className="studio-press hidden h-7 items-center gap-1.5 rounded-[7.5px] px-2 text-[12px] text-[#a1a1aa] hover:bg-[#1a1a1a] hover:text-[#f4f4f5] sm:inline-flex"
          >
            <Home className="h-3 w-3" />
            <span>Inicio</span>
          </Link>

          <span className="inline-flex h-7 items-center gap-1.5 rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] px-2.5 text-[12px] text-[#f4f4f5]">
            <LayoutGrid className="h-3 w-3 text-[#fc5f2b]" />
            <span>Galería</span>
          </span>

          <div className="hidden h-4 w-[1px] bg-white/[0.08] md:block" />

          <h1 className="hidden truncate text-[13px] font-medium tracking-[-0.015em] text-[#f4f4f5] md:block">
            {project.name}
          </h1>

          <span className="hidden items-center gap-1.5 font-mono text-[10.5px] tabular-nums text-[#71717a] lg:inline-flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                saveStatus === "saving"
                  ? "animate-pulse bg-[#fc5f2b]"
                  : saveStatus === "warning"
                    ? "bg-[#f59e0b]"
                    : "bg-[#3fa174]"
              }`}
            />
            {saveStatus === "saving"
              ? "Guardando…"
              : saveStatus === "warning"
                ? "Límite local"
                : "Guardado"}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="studio-press inline-flex h-7 items-center gap-1.5 rounded-[7.5px] border border-white/[0.06] bg-[#1a1a1a] px-2.5 text-[11.5px] text-[#d4d4d8] hover:border-white/[0.2] hover:text-[#f4f4f5]"
          >
            <ImagePlus className="h-3 w-3" />
            <span className="hidden sm:inline">Importar</span>
          </button>

          <button
            type="button"
            id="btn-ai-culling"
            disabled={reviewing || project.photos.length === 0}
            onClick={() => void handleRunAiCulling()}
            className="studio-press inline-flex h-7 items-center gap-1.5 rounded-full border border-[#fc5f2b]/45 bg-[#fc5f2b]/12 px-3 text-[11.5px] font-medium text-[#fc5f2b] hover:bg-[#fc5f2b]/22 disabled:opacity-50"
          >
            {reviewing ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                <span className="font-mono text-[10.5px] tabular-nums">
                  {reviewProgress.done}/{reviewProgress.total}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="h-3 w-3" />
                <span>Revisar con IA</span>
              </>
            )}
          </button>

          <Link
            href="/studio"
            className="studio-press inline-flex h-7 items-center gap-1.5 rounded-full bg-[#fc5f2b] px-3 text-[11.5px] font-medium text-white hover:bg-[#ff7142]"
          >
            <span>Abrir editor</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </header>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#121212]/60 px-3 py-2.5 md:px-5">
        <div
          role="tablist"
          aria-label="Filtros de galería"
          className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {(
            [
              { id: "all", label: "Todas", count: counts.all },
              { id: "approved", label: "Aprobadas", count: counts.approved },
              { id: "rejected", label: "Descartadas", count: counts.rejected },
              { id: "alerts", label: "Alertas IA", count: counts.alerts },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                id={`filter-tab-${tab.id}`}
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-normal tracking-[-0.005em] transition-colors ${
                  active
                    ? tab.id === "alerts"
                      ? "border-[#f59e0b]/55 bg-[#f59e0b]/15 text-[#fbbf24]"
                      : "border-[#fc5f2b]/55 bg-[#fc5f2b]/14 text-[#f4f4f5]"
                    : "border-white/[0.06] bg-[#1a1a1a] text-[#a1a1aa] hover:border-white/[0.16] hover:text-[#f4f4f5]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[10.5px] tabular-nums ${
                    active ? "text-[#f4f4f5]/90" : "text-[#71717a]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#71717a]">
          <span className="hidden md:inline">
            Shift / Ctrl+clic para seleccionar varias
          </span>
          {filteredPhotos.length > 0 && (
            <button
              type="button"
              onClick={() =>
                selectedIds.length === filteredPhotos.length
                  ? setSelectedIds([])
                  : setSelectedIds(filteredPhotos.map((p) => p.id))
              }
              className="rounded-[6px] border border-white/[0.06] bg-[#1a1a1a] px-2 py-0.5 text-[11px] text-[#a1a1aa] hover:text-[#f4f4f5]"
            >
              {selectedIds.length === filteredPhotos.length
                ? "Deseleccionar"
                : "Seleccionar todas"}
            </button>
          )}
        </div>
      </div>

      {/* Main Grid */}
      <main className="flex-1 px-3 pb-24 pt-4 md:px-5 md:pt-5">
        {filteredPhotos.length === 0 ? (
          <div className="flex min-h-[45vh] flex-col items-center justify-center rounded-[15px] border border-dashed border-white/[0.1] bg-[#121212] p-8 text-center">
            <p className="text-[14px] text-[#d4d4d8]">
              {filter === "alerts"
                ? "Sin alertas IA pendientes en esta sesión."
                : filter === "approved"
                  ? "Todavía no hay fotos aprobadas."
                  : filter === "rejected"
                    ? "No hay fotos marcadas como descartadas."
                    : "La sesión no tiene fotografías."}
            </p>
            <p className="mt-1 text-[12px] text-[#71717a]">
              {filter === "alerts"
                ? 'Pulsa "Revisar con IA" para analizar nitidez y posibles descartes.'
                : "Cambia el filtro o importa nuevas imágenes."}
            </p>
            {filter !== "all" && (
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="mt-4 rounded-full border border-white/[0.12] bg-[#1a1a1a] px-3.5 py-1 text-[12px] text-[#f4f4f5] hover:border-[#fc5f2b]/60"
              >
                Ver todas
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {filteredPhotos.map((photo, idx) => {
              const isSelected = selectedIds.includes(photo.id);
              const isApproved = photo.rating === "approved";
              const isRejected = photo.rating === "rejected";
              const isAlert = Boolean(photo.culling?.suggestedReject);
              const edited = photo.layers.some(isLayerEdited);

              return (
                <article
                  key={photo.id}
                  data-photo-id={photo.id}
                  onClick={(e) => handleCardClick(e, photo.id)}
                  onDoubleClick={() => openPhotoInEditor(photo.id)}
                  className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-[6px] border bg-[#161616] transition-colors select-none ${
                    isSelected
                      ? "border-[#fc5f2b]/85"
                      : isAlert
                        ? "border-[#f59e0b]/45 hover:border-[#f59e0b]/80"
                        : isApproved
                          ? "border-[#3fa174]/45 hover:border-[#3fa174]/80"
                          : isRejected
                            ? "border-[#ef4444]/30 hover:border-[#ef4444]/60"
                            : "border-white/[0.06] hover:border-white/[0.18]"
                  }`}
                >
                  {/* Clean thumbnail frame (no overlaid text covering the photograph) */}
                  <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#0d0d0d]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.src}
                      alt={photo.name}
                      draggable={false}
                      className={`h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.015] ${
                        isRejected ? "opacity-45 grayscale-[35%]" : ""
                      }`}
                    />

                    {/* Top-left selection checkbox */}
                    <button
                      type="button"
                      aria-label={
                        isSelected ? `Deseleccionar ${photo.name}` : `Seleccionar ${photo.name}`
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectCheckbox(photo.id);
                      }}
                      className={`absolute left-2 top-2 flex h-4.5 w-4.5 items-center justify-center rounded-[4px] border transition-opacity ${
                        isSelected
                          ? "border-[#fc5f2b] bg-[#fc5f2b] text-white opacity-100"
                          : "border-white/30 bg-black/50 text-transparent opacity-0 backdrop-blur-sm group-hover:opacity-100"
                      }`}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={1.75} />
                    </button>

                    {/* Top-right discreet corner status indicators */}
                    <div className="absolute right-2 top-2 flex items-center gap-1">
                      {edited && (
                        <span
                          title="Con ajustes aplicados"
                          className="h-1.5 w-1.5 rounded-full bg-[#fc5f2b]"
                        />
                      )}
                      {isApproved && (
                        <span
                          title="Aprobada"
                          className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#3fa174]/90 text-white"
                        >
                          <Check className="h-2.5 w-2.5" strokeWidth={1.75} />
                        </span>
                      )}
                      {isRejected && (
                        <span
                          title="Descartada"
                          className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#ef4444]/85 text-white"
                        >
                          <X className="h-2.5 w-2.5" strokeWidth={1.75} />
                        </span>
                      )}
                      {isAlert && !isRejected && (
                        <span
                          title="Sugerida para descartar por IA"
                          className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#f59e0b]/90 text-[#121212]"
                        >
                          <AlertTriangle className="h-2.5 w-2.5" strokeWidth={1.75} />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Metadata, AI review flags & quick review actions (cleanly below image) */}
                  <div className="flex flex-col gap-1.5 border-t border-white/[0.06] p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-normal tracking-[-0.005em] text-[#e5e5e5]">
                        <span className="mr-1.5 font-mono text-[10px] tabular-nums text-[#737373]">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        {photo.name}
                      </span>
                      {photo.culling && (
                        <span
                          title={`Nitidez: ${photo.culling.sharpness}/100`}
                          className="shrink-0 font-mono text-[10px] tabular-nums text-[#737373]"
                        >
                          {photo.culling.sharpness}%
                        </span>
                      )}
                    </div>
                    {photo.culling && photo.culling.flags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {photo.culling.flags.map((flag) => (
                          <span
                            key={flag}
                            className={`rounded-[4px] border px-1.5 py-0.5 font-mono text-[9.5px] leading-none ${CULLING_FLAG_META[flag].colorClass}`}
                          >
                            {CULLING_FLAG_META[flag].shortLabel}
                          </span>
                        ))}
                      </div>
                    )}

                    {isAlert && (
                      <div className="flex items-center gap-1 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setBatchRating([photo.id], "rejected", false);
                          }}
                          className="flex h-6 flex-1 items-center justify-center gap-1 rounded-[6px] border border-[#ef4444]/35 bg-[#ef4444]/10 text-[10.5px] text-[#fca5a5] hover:bg-[#ef4444]/20"
                        >
                          <XCircle className="h-2.5 w-2.5" />
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRestorePhoto(photo.id);
                          }}
                          className="flex h-6 flex-1 items-center justify-center gap-1 rounded-[6px] border border-[#3fa174]/35 bg-[#3fa174]/10 text-[10.5px] text-[#86efac] hover:bg-[#3fa174]/20"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          Restaurar
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Floating Batch Action Bar */}
      {selectedIds.length > 0 && (
        <div
          id="library-batch-bar"
          className="fixed bottom-4 left-1/2 z-40 flex max-w-[calc(100%-20px)] -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/[0.12] bg-[#1a1a1a]/95 px-2.5 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.5)] backdrop-blur-md"
        >
          <span className="shrink-0 pl-1.5 pr-1 font-mono text-[11px] tabular-nums text-[#f4f4f5]">
            {selectedIds.length} sel.
          </span>

          <div className="h-4 w-[1px] bg-white/[0.1]" />

          <button
            type="button"
            id="btn-batch-approve"
            onClick={() => setBatchRating(selectedIds, "approved", true)}
            className="studio-press inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11.5px] text-[#86efac] hover:bg-[#3fa174]/18"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Aprobar</span>
          </button>

          <button
            type="button"
            id="btn-batch-reject"
            onClick={() => setBatchRating(selectedIds, "rejected", false)}
            className="studio-press inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11.5px] text-[#fca5a5] hover:bg-[#ef4444]/18"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>Descartar</span>
          </button>

          {/* Preset popover */}
          <div ref={presetMenuRef} className="relative">
            <button
              type="button"
              id="btn-batch-preset"
              onClick={() => setPresetMenuOpen((o) => !o)}
              className="studio-press inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-white/[0.1] bg-[#121212] px-2.5 text-[11.5px] text-[#e4e4e7] hover:border-[#fc5f2b]/55"
            >
              <Wand2 className="h-3 w-3 text-[#fc5f2b]" />
              <span className="hidden sm:inline">Preset</span>
              <ChevronDown className="h-3 w-3 text-[#71717a]" />
            </button>

            {presetMenuOpen && (
              <div className="absolute bottom-9 left-1/2 z-50 w-52 -translate-x-1/2 overflow-hidden rounded-[12px] border border-white/[0.1] bg-[#1a1a1a] p-1 shadow-[0_8px_28px_rgba(0,0,0,0.55)]">
                <p className="px-2 py-1 font-mono text-[10px] uppercase tracking-[0.04em] text-[#71717a]">
                  Aplicar a {selectedIds.length} {selectedIds.length === 1 ? "foto" : "fotos"}
                </p>
                <div className="c1-scroll max-h-56 overflow-y-auto">
                  {allPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPresetToSelected(preset)}
                      className="flex w-full items-center justify-between rounded-[7px] px-2 py-1.5 text-left text-[12px] text-[#e4e4e7] hover:bg-white/[0.08]"
                    >
                      <span className="truncate">{preset.name}</span>
                      <span className="font-mono text-[9.5px] text-[#71717a]">
                        {preset.category}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            id="btn-batch-open-editor"
            onClick={() => openPhotoInEditor(selectedIds[0])}
            className="studio-press inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[#fc5f2b] px-3 text-[11.5px] font-medium text-white hover:bg-[#ff7142]"
          >
            <span>Abrir</span>
            <ExternalLink className="h-3 w-3" />
          </button>

          <button
            type="button"
            aria-label="Limpiar selección"
            onClick={() => setSelectedIds([])}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#71717a] hover:bg-white/[0.08] hover:text-[#f4f4f5]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <ToastStack toasts={toasts} />
    </div>
  );
}
