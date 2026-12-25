export type BlendMode =
  | "normal"
  | "multiply"
  | "screen"
  | "overlay"
  | "soft-light";

export type ZoneId = "skin" | "eyes" | "clothing" | "background";

export type LayerType = "color" | "ai-fill" | ZoneId;

export interface AiFillData {
  prompt: string;
  /** Base64 dataURL returned by Gemini image editing API */
  imageDataUrl: string;
  model?: string;
  createdAt: string;
}

export type ViewMode = "split" | "side-by-side" | "result";

export type InspectorMode = "develop" | "masks" | "color" | "detail";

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
  /** White point recovery/boost (-100 to +100) */
  whites?: number;
  /** Black point floor/crush (-100 to +100) */
  blacks?: number;
  /** Color temperature shift (-100 cool to +100 warm) */
  temperature: number;
  /** Color tint shift (-100 green to +100 magenta) */
  tint?: number;
  /** Smart vibrance protecting skin tones (-100 to +100) */
  vibrance?: number;
  /** Saturation (-100 to +100) */
  saturation: number;
}

export type CurveChannel = "luma" | "rgb" | "r" | "g" | "b";

export interface CurvePoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface CurvesParams {
  luma: CurvePoint[];
  rgb: CurvePoint[];
  r: CurvePoint[];
  g: CurvePoint[];
  b: CurvePoint[];
}

export type ColorRangeId =
  | "reds"
  | "oranges"
  | "yellows"
  | "greens"
  | "cyans"
  | "blues"
  | "magentas";

export interface ColorSliceAdjustment {
  /** Hue shift in degrees (-30 to +30) */
  hue: number;
  /** Saturation (-100 to +100) */
  saturation: number;
  /** Luminance (-100 to +100) */
  luminance: number;
}

export type ColorRangesMap = Record<ColorRangeId, ColorSliceAdjustment>;

export interface ColorEditorParams {
  /** Isolates warm red/orange skin hues with saturation/luma protection */
  skinToneMode: boolean;
  /** Uniformity pull toward balanced natural skin hue (0..100) */
  skinUniformity: number;
  /** Per-range HSL slices */
  ranges: ColorRangesMap;
}

export type ColorWheelId = "shadows" | "midtones" | "highlights" | "offset";

export interface ColorWheelValue {
  /** Normalized horizontal offset in wheel space (-1..+1) */
  x: number;
  /** Normalized vertical offset in wheel space (-1..+1) */
  y: number;
  /** Tonal luminance / lift-gamma-gain-offset master shift (-100..+100) */
  luminance: number;
}

export interface ColorWheelsParams {
  shadows: ColorWheelValue;
  midtones: ColorWheelValue;
  highlights: ColorWheelValue;
  offset?: ColorWheelValue;
}

export type HueCurveChannel = "hueVsHue" | "hueVsSat" | "hueVsLum";

export interface HueCurvePoint {
  /** Normalized hue angle 0..1 (0°..360°) */
  h: number;
  /** Relative adjustment -1..+1 (0 = neutral identity) */
  v: number;
}

export interface HueCurvesParams {
  hueVsHue: HueCurvePoint[];
  hueVsSat: HueCurvePoint[];
  hueVsLum: HueCurvePoint[];
}

export type ScopeMode = "histogram" | "vectorscope";

export interface DetailParams {
  /** Mid-frequency local contrast & volume (-100 to +100) */
  clarity: number;
  /** Fine-frequency surface crispness (-100 to +100) */
  structure: number;
}

export interface EffectsParams {
  /** Vignette intensity (-100 dark edges to +100 bright edges) */
  vignetteAmount: number;
  /** Transition softness (0 to 100) */
  vignetteFeather: number;
  /** Clear inner radius center (0 to 100) */
  vignetteMidpoint: number;
  /** Film grain amount/impact (0 to 100) */
  grainAmount: number;
  /** Film grain size & roughness (0 to 100) */
  grainSize: number;
}

export interface SkinZoneParams {
  /** Two-band frequency-separation smoothing preserving pores (0..100) */
  smoothing: number;
  /** High-frequency pore/texture detail preservation (0..100) */
  texturePreserve?: number;
  /** Skin tone harmonizer across face/neck/exposed skin (0..100) */
  evenTone: number;
  /** Local skin color temperature shift (-100 cool to +100 warm) */
  localTemp?: number;
  /** Matizador layer blend opacity (0..100) */
  skinToneOpacity?: number;
  /** Local specular shine suppression (0..100) */
  shineControl: number;
  /** Local micro-blemish & spot cleanup (0..100) */
  blemishCleanup?: number;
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
  /** Edge feathering in pixels scaled cleanly at render time (0..100) */
  feather?: number;
  /** Morphological expand (+) / contract (-) edge refinement (-100..100) */
  expand?: number;
  /** Source metadata ready for real AI segmentation backends */
  source: "full" | "simulated-ai" | "brush" | "mediapipe" | "onnx" | "worker";
  /** Optional zone hint attached to this mask */
  zone?: ZoneId;
  /** Revision counter to trigger efficient offscreen cache invalidation */
  revision: number;
}

export interface StudioPreset {
  id: string;
  name: string;
  category: "Editorial" | "Retrato" | "Fílmico" | "Usuario";
  builtIn?: boolean;
  develop: Partial<DevelopParams>;
  curves?: Partial<CurvesParams>;
  colorWheels?: Partial<ColorWheelsParams>;
  hueCurves?: Partial<HueCurvesParams>;
  colorEditor?: ColorEditorParams;
  detail?: Partial<DetailParams>;
  effects?: Partial<EffectsParams>;
  createdAt?: string;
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
  /** RGB & per-channel tone curves */
  curves: CurvesParams;
  /** 4-Way Primary Color Wheels (Lift, Gamma, Gain, Offset) */
  colorWheels: ColorWheelsParams;
  /** Vectorial DaVinci Hue Curves (Hue vs Hue / Sat / Lum) */
  hueCurves?: HueCurvesParams;
  /** HSL color slices & Skin Tone protection */
  colorEditor: ColorEditorParams;
  /** Mid/fine-frequency micro-contrast */
  detail: DetailParams;
  /** Elliptical vignette & organic film grain */
  effects: EffectsParams;
  /** Optional zone-specific Evoto-style retouch parameters */
  zoneParams: ZoneParamsMap;
  /** Optional non-destructive Gemini Generative Fill image data clipped by mask */
  aiFill?: AiFillData;
  /** Non-destructive mask attached to this layer */
  mask: LayerMask;
  createdAt: string;
}

export type PhotoRating = "none" | "approved" | "rejected";

export type CullingFlag = "closed-eyes" | "open-mouth" | "out-of-focus";

export interface PhotoCullingResult {
  suggestedReject: boolean;
  flags: CullingFlag[];
  /** Relative optical sharpness score (0..100, higher = crisper) */
  sharpness: number;
  source: "gemini-vision" | "local-analysis";
  note?: string;
  reviewedAt: string;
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
  /** Session organizer culling rating (never deletes files automatically) */
  rating?: PhotoRating;
  /** Optional AI culling review flags & sharpness metric */
  culling?: PhotoCullingResult;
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

export interface AdjustmentBlockSelection {
  develop: boolean;
  curves: boolean;
  colorWheels: boolean;
  hueCurves?: boolean;
  colorEditor: boolean;
  detailEffects: boolean;
  zones: boolean;
}

export interface ClipboardAdjustments {
  sourceName: string;
  sourceLayer: EditorLayer;
  sourceLayers: EditorLayer[];
  copiedAt: string;
}

export interface SyncOptions {
  includeColor: boolean;
  includeZones: boolean;
  includeLayerStructure: boolean;
  blocks?: AdjustmentBlockSelection;
  targetPhotoIds?: string[];
}

export interface ToastItem {
  id: string;
  message: string;
  tone: "info" | "success" | "warning" | "error";
}

export type SkinRetouchStage = "idle" | "analyzing" | "retouching" | "done";

