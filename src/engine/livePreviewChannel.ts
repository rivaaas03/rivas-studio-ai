import { PhotoAsset } from "@/types/editor";

type LivePhotoListener = (photo: PhotoAsset | null) => void;

let currentLivePhoto: PhotoAsset | null = null;
const listeners = new Set<LivePhotoListener>();

/**
 * Lightweight zero-re-render pub/sub channel used during active slider, wheel,
 * and curve drags so CanvasViewport can repaint in requestAnimationFrame via GPU
 * WebGL2 without reconciling the full React tree on every pointer pixel moved.
 */
export function publishLivePhoto(photo: PhotoAsset): void {
  currentLivePhoto = photo;
  for (const listener of listeners) {
    listener(photo);
  }
}

export function clearLivePhoto(): void {
  if (currentLivePhoto === null) return;
  currentLivePhoto = null;
  for (const listener of listeners) {
    listener(null);
  }
}

export function getLivePhoto(): PhotoAsset | null {
  return currentLivePhoto;
}

export function subscribeLivePhoto(listener: LivePhotoListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
