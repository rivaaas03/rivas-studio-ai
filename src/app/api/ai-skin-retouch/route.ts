import { NextResponse } from "next/server";

export const maxDuration = 60;

interface SkinRetouchRequest {
  imageUrl?: string;
  imageDataUrl?: string;
  intensity?: number;
}

interface FalImageOutput {
  url?: string;
  content_type?: string;
}

interface FalRetouchResponse {
  images?: FalImageOutput[];
  image?: FalImageOutput;
  detail?: string;
  error?: string;
}

function isValidImageInput(value: string): boolean {
  const trimmed = value.trim();
  return (
    /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
    /^https:\/\/.+/i.test(trimmed)
  );
}

async function ensureDataUrl(urlOrDataUri: string, fallbackMime = "image/jpeg"): Promise<string> {
  if (urlOrDataUri.startsWith("data:image/")) {
    return urlOrDataUri;
  }
  const imgRes = await fetch(urlOrDataUri);
  if (!imgRes.ok) {
    throw new Error(`No se pudo descargar la imagen retocada (${imgRes.status}).`);
  }
  const contentType = imgRes.headers.get("content-type")?.split(";")[0] || fallbackMime;
  const arrayBuf = await imgRes.arrayBuffer();
  const base64 = Buffer.from(arrayBuf).toString("base64");
  return `data:${contentType};base64,${base64}`;
}

export async function POST(req: Request) {
  const falKey = process.env.FAL_KEY?.trim();
  if (!falKey) {
    return NextResponse.json(
      { error: "Falta configurar FAL_KEY en Vercel" },
      { status: 503 }
    );
  }

  let body: SkinRetouchRequest;
  try {
    body = (await req.json()) as SkinRetouchRequest;
  } catch {
    return NextResponse.json(
      { error: "Solicitud JSON inválida." },
      { status: 400 }
    );
  }

  const rawInput =
    typeof body.imageDataUrl === "string" && body.imageDataUrl.trim()
      ? body.imageDataUrl.trim()
      : typeof body.imageUrl === "string" && body.imageUrl.trim()
        ? body.imageUrl.trim()
        : "";

  if (!rawInput || !isValidImageInput(rawInput)) {
    return NextResponse.json(
      { error: "Se requiere una imagen válida en base64 o URL HTTPS." },
      { status: 400 }
    );
  }

  const intensity =
    typeof body.intensity === "number" && Number.isFinite(body.intensity)
      ? Math.max(10, Math.min(100, body.intensity))
      : 75;
  // Map 10..100 intensity to natural lora_scale range (0.35..1.15)
  const loraScale = Number((0.35 + ((intensity - 10) / 90) * 0.8).toFixed(2));

  const model =
    process.env.FAL_SKIN_RETOUCH_MODEL?.trim() || "fal-ai/image-editing/retouch";
  const endpoint = `https://fal.run/${model}`;

  try {
    const falRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Key ${falKey}`,
      },
      body: JSON.stringify({
        image_url: rawInput,
        guidance_scale: 3.5,
        num_inference_steps: 28,
        lora_scale: loraScale,
        enable_safety_checker: true,
        sync_mode: true,
      }),
    });

    const rawText = await falRes.text();
    let data: FalRetouchResponse = {};
    try {
      data = JSON.parse(rawText) as FalRetouchResponse;
    } catch {
      data = {};
    }

    if (!falRes.ok) {
      if (falRes.status === 401 || falRes.status === 403) {
        return NextResponse.json(
          { error: "La clave FAL_KEY no es válida o no tiene permisos." },
          { status: falRes.status }
        );
      }
      if (falRes.status === 429) {
        return NextResponse.json(
          { error: "Se alcanzó el límite de cuota de fal.ai. Intenta de nuevo en unos momentos." },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          error:
            data.detail ||
            data.error ||
            `Error de fal.ai (${falRes.status}).`,
        },
        { status: falRes.status >= 400 ? falRes.status : 502 }
      );
    }

    const outImg = data.images?.[0] ?? data.image;
    if (!outImg?.url) {
      return NextResponse.json(
        { error: "fal.ai no devolvió una imagen retocada." },
        { status: 502 }
      );
    }

    const imageDataUrl = await ensureDataUrl(
      outImg.url,
      outImg.content_type || "image/jpeg"
    );

    return NextResponse.json({
      imageDataUrl,
      model,
      provider: "fal.ai",
      intensity,
    });
  } catch (err) {
    console.error("[ai-skin-retouch] Error:", err);
    return NextResponse.json(
      { error: "No se pudo conectar con fal.ai para retocar la piel." },
      { status: 502 }
    );
  }
}
