export type BlendMode =
  | "normal"
  | "multiply"
  | "screen"
  | "overlay"
  | "soft-light";

export type ZoneId = "skin" | "eyes" | "clothing" | "background";

export type LayerType = "color" | ZoneId;

export type ViewMode = "split" | "side-by-side" | "result";

export type ExportFormat = "image/jpeg" | "image/png" | "image/webp";

export interface DevelopParams {
  /** Exposure in EV stops (-2.0 to +2.0) */
  exposure: number;
  /** Contrast (-100 to +100) */
  contrast: number;
  /** Highlights recovery/boost (-100 to +100) */
  highlights: number;
  /** Shadows recovery/deepen (-100 to +100) */
  shadows: number;
  /** Color temperature shift (-100 cool to +100 warm) */
  temperature: number;
  /** Saturation (-100 to +100) */
  saturation: number;
}

export interface SkinZoneParams {
  smoothing: number; // 0..100
  evenTone: number; // 0..100
  shineControl: number; // 0..100
}

export interface EyesZoneParams {
  brighten: number; // 0..100
  reduceRedness: number; // 0..100
  catchlight: number; // 0..100
}

export interface ClothingZoneParams {
  softenWrinkles: number; // 0..100
  removeLint: number; // 0..100
  toneShift: number; // -100..100
}

export interface BackgroundZoneParams {
  cleanDistractions: number; // 0..100
  blur: number; // 0..100
  vignette: number; // 0..100
}

export interface ZoneParamsMap {
  skin: SkinZoneParams;
  eyes: EyesZoneParams;
  clothing: ClothingZoneParams;
  background: BackgroundZoneParams;
}

export interface LayerMask {
  /** Whether the mask actively clips this layer's adjustments */
  enabled: boolean;
  /** Whether the ruby-red mask overlay is currently visible on the canvas */
  overlayVisible: boolean;
  /** PNG grayscale/alpha dataURL persisted in sidecar JSON */
  dataUrl: string;
  /** Low-res canonical dimensions for mask storage */
  width: number;
  height: number;
  /** Source metadata ready for real AI segmentation backends */
  source: "full" | "simulated-ai" | "brush" | "mediapipe" | "onnx" | "worker";
  /** Optional zone hint attached to this mask */
  zone?: ZoneId;
  /** Revision counter to trigger efficient offscreen cache invalidation */
  revision: number;
}

export interface EditorLayer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  /** Opacity from 0 to 100 */
  opacity: number;
  blendMode: BlendMode;
  /** Develop & Color adjustments for this layer */
  develop: DevelopParams;
  /** Optional zone-specific Evoto-style retouch parameters */
  zoneParams: ZoneParamsMap;
  /** Non-destructive mask attached to this layer */
  mask: LayerMask;
  createdAt: string;
}

export interface PhotoAsset {
  id: string;
  name: string;
  /** URL (public/samples/...) or imported dataURL */
  src: string;
  width: number;
  height: number;
  /** Whether this asset is one of the bundled sample portraits */
  isSample?: boolean;
  sampleKey?: "editorial-01" | "headshot-02" | "lookbook-03";
  /** Ordered bottom-to-top internally (index 0 = closest to background image, last = top layer) */
  layers: EditorLayer[];
  /** Currently active/selected layer id */
  selectedLayerId: string | null;
  /** Timestamp of last edit (ISO string) */
  updatedAt: string;
  /** Optional indicator if adjustments were synced from another photo */
  syncedFrom?: string;
}

export interface StudioProject {
  schema: "rivas-studio-project/v1";
  id: string;
  name: string;
  activePhotoId: string | null;
  photos: PhotoAsset[];
  updatedAt: string;
}

export interface BrushToolState {
  active: boolean;
  mode: "paint" | "erase";
  /** Diameter in normalized image fraction (0.01..0.25) */
  size: number;
  /** Hardness 0..100 */
  hardness: number;
  /** Brush flow/strength 0..100 */
  strength: number;
}

export interface HistogramData {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
}

export interface SyncOptions {
  includeColor: boolean;
  includeZones: boolean;
  includeLayerStructure: boolean;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: "info" | "success" | "warning" | "error";
}
