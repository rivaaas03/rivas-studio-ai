import { PhotoAsset, StudioProject } from "@/types/editor";
import { createDefaultLayer } from "./defaults";
import { segmentImageZone } from "./segmentationEngine";
import { uid } from "@/lib/utils";

interface SampleDescriptor {
  sampleKey: "editorial-01" | "headshot-02" | "lookbook-03";
  name: string;
  src: string;
  width: number;
  height: number;
}

const SAMPLE_DESCRIPTORS: SampleDescriptor[] = [
  {
    sampleKey: "editorial-01",
    name: "Editorial_Blazer_01.jpg",
    src: "/samples/editorial-01.jpg",
    width: 896,
    height: 1152,
  },
  {
    sampleKey: "headshot-02",
    name: "Headshot_Lino_02.jpg",
    src: "/samples/headshot-02.jpg",
    width: 896,
    height: 1152,
  },
  {
    sampleKey: "lookbook-03",
    name: "Lookbook_Trench_03.jpg",
    src: "/samples/lookbook-03.jpg",
    width: 1152,
    height: 896,
  },
];

/**
 * Generates the initial ready-to-test sample session with 3 high-res studio
 * portraits and pre-segmented subtle adjustment layers so Before/After and
 * layer stack controls work immediately on first load.
 */
export async function buildSampleProject(): Promise<StudioProject> {
  const photos: PhotoAsset[] = [];

  for (let i = 0; i < SAMPLE_DESCRIPTORS.length; i++) {
    const desc = SAMPLE_DESCRIPTORS[i];
    const [skinSeg, eyesSeg, bgSeg] = await Promise.all([
      segmentImageZone(desc.src, "skin", {
        sampleKey: desc.sampleKey,
        resolution: 256,
        preferLocal: true,
      }),
      segmentImageZone(desc.src, "eyes", {
        sampleKey: desc.sampleKey,
        resolution: 256,
        preferLocal: true,
      }),
      segmentImageZone(desc.src, "background", {
        sampleKey: desc.sampleKey,
        resolution: 256,
        preferLocal: true,
      }),
    ]);

    const colorLayer = createDefaultLayer("color", {
      name: "Revelado Base",
      develop: {
        exposure: i === 1 ? 0.18 : 0.12,
        contrast: 12,
        highlights: -18,
        shadows: 14,
        temperature: i === 1 ? -4 : 7,
        saturation: 4,
      },
      opacity: 100,
    });

    const bgLayer = createDefaultLayer("background", {
      name: "Fondo — Limpieza",
      mask: bgSeg.mask,
      zoneParams: {
        background: {
          cleanDistractions: i === 2 ? 32 : 16,
          blur: i === 2 ? 34 : 18,
          vignette: 26,
        },
      },
      opacity: 90,
    });

    const skinLayer = createDefaultLayer("skin", {
      name: "Piel — Editorial",
      mask: skinSeg.mask,
      zoneParams: {
        skin: {
          smoothing: 34,
          evenTone: 22,
          shineControl: 28,
        },
      },
      opacity: 85,
    });

    const eyesLayer = createDefaultLayer("eyes", {
      name: "Ojos — Mirada",
      mask: eyesSeg.mask,
      zoneParams: {
        eyes: {
          brighten: 28,
          reduceRedness: 20,
          catchlight: 32,
        },
      },
      opacity: 85,
    });

    // Bottom-to-top order: Revelado Base -> Fondo -> Piel -> Ojos (top)
    const layers = [colorLayer, bgLayer, skinLayer, eyesLayer];

    photos.push({
      id: `sample_${desc.sampleKey}`,
      name: desc.name,
      src: desc.src,
      width: desc.width,
      height: desc.height,
      isSample: true,
      sampleKey: desc.sampleKey,
      layers,
      selectedLayerId: colorLayer.id,
      updatedAt: new Date().toISOString(),
    });
  }

  return {
    schema: "rivas-studio-project/v1",
    id: uid("proj"),
    name: "Rivas Studio AI",
    activePhotoId: photos[0]?.id ?? null,
    photos,
    updatedAt: new Date().toISOString(),
  };
}
