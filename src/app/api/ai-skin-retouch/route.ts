import { NextResponse } from "next/server";
import { AI_ACTION_COSTS } from "@/lib/supabaseClient";
import { deductCreditsAtomic, requireAuthAndCredits } from "@/lib/supabaseServer";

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
  request_id?: string;
  status_url?: string;
  response_url?: string;
  status?: string;
  detail?: string;
  error?: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function isValidImageInput(value: string): boolean {
  const trimmed = value.trim();
  return (
    /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
    /^https:\/\/.+/i.test(trimmed)
  );
}

function mapFalError(status: number, data: FalRetouchResponse): string {
  if (status === 401 || status === 403) {
    return "La clave FAL_KEY no es válida o no tiene permisos.";
  }
  if (status === 429) {
    return "Se alcanzó el límite de cuota de fal.ai. Intenta de nuevo en unos momentos.";
  }
  return data.detail || data.error || `Error de fal.ai (${status}).`;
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

async function parseJsonSafe(res: Response): Promise<FalRetouchResponse> {
  const raw = await res.text();
  try {
    return JSON.parse(raw) as FalRetouchResponse;
  } catch {
    return {};
  }
}

export async function POST(req: Request) {
  // 1. Verify Bearer token and ensure sufficient credits BEFORE touching paid AI provider
  const auth = await requireAuthAndCredits(req, AI_ACTION_COSTS.skinRetouch);
  if (!auth.ok) return auth.response;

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
      : 60;
  // Map 10..100 intensity to natural lora_scale range (0.35..1.15)
  const loraScale = Number((0.35 + ((intensity - 10) / 90) * 0.8).toFixed(2));

  const model =
    process.env.FAL_SKIN_RETOUCH_MODEL?.trim() || "fal-ai/image-editing/retouch";
  const queueEndpoint = `https://queue.fal.run/${model}`;
  const authHeaders = {
    "Content-Type": "application/json",
    Authorization: `Key ${falKey}`,
  };

  try {
    // 1. Submit job to official fal.ai Queue endpoint (https://queue.fal.run/fal-ai/image-editing/retouch)
    const submitRes = await fetch(queueEndpoint, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        image_url: rawInput,
        guidance_scale: 3.5,
        num_inference_steps: 28,
        lora_scale: loraScale,
        enable_safety_checker: true,
      }),
    });

    const submitData = await parseJsonSafe(submitRes);
    if (!submitRes.ok) {
      return NextResponse.json(
        { error: mapFalError(submitRes.status, submitData) },
        { status: submitRes.status >= 400 ? submitRes.status : 502 }
      );
    }

    let resultData = submitData;
    const requestId = submitData.request_id;

    // 2. If queued, poll status_url until COMPLETED (up to ~48s within Vercel maxDuration=60)
    if (!resultData.images?.[0]?.url && !resultData.image?.url && requestId) {
      const fallbackStatusUrl = `https://queue.fal.run/${model}/requests/${encodeURIComponent(
        requestId
      )}/status`;
      const fallbackResponseUrl = `https://queue.fal.run/${model}/requests/${encodeURIComponent(
        requestId
      )}`;
      const statusUrl =
        typeof submitData.status_url === "string" &&
        submitData.status_url.startsWith("https://queue.fal.run/")
          ? submitData.status_url
          : fallbackStatusUrl;
      const responseUrl =
        typeof submitData.response_url === "string" &&
        submitData.response_url.startsWith("https://queue.fal.run/")
          ? submitData.response_url
          : fallbackResponseUrl;

      const deadline = Date.now() + 48_000;
      let completed = false;

      while (Date.now() < deadline) {
        await sleep(1200);
        const statusRes = await fetch(statusUrl, {
          method: "GET",
          headers: { Authorization: `Key ${falKey}` },
        });
        const statusData = await parseJsonSafe(statusRes);
        if (!statusRes.ok) {
          return NextResponse.json(
            { error: mapFalError(statusRes.status, statusData) },
            { status: statusRes.status >= 400 ? statusRes.status : 502 }
          );
        }

        if (statusData.status === "COMPLETED") {
          completed = true;
          break;
        }
        if (statusData.status === "FAILED") {
          return NextResponse.json(
            { error: statusData.error || "El trabajo de retoque en fal.ai falló." },
            { status: 502 }
          );
        }
      }

      if (!completed) {
        return NextResponse.json(
          { error: "fal.ai tardó demasiado en responder. Intenta de nuevo." },
          { status: 504 }
        );
      }

      const finalRes = await fetch(responseUrl, {
        method: "GET",
        headers: { Authorization: `Key ${falKey}` },
      });
      resultData = await parseJsonSafe(finalRes);
      if (!finalRes.ok) {
        return NextResponse.json(
          { error: mapFalError(finalRes.status, resultData) },
          { status: finalRes.status >= 400 ? finalRes.status : 502 }
        );
      }
    }

    const outImg = resultData.images?.[0] ?? resultData.image;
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

    // 3. Deduct credits atomically ONLY AFTER fal.ai returned a valid image
    const deduction = await deductCreditsAtomic(
      auth.admin,
      auth.user.id,
      AI_ACTION_COSTS.skinRetouch,
      "ai-skin-retouch"
    );
    if (!deduction.ok && deduction.error.includes("INSUFFICIENT_CREDITS")) {
      return NextResponse.json(
        { error: "No tienes créditos suficientes para completar esta acción IA.", creditsBalance: 0 },
        { status: 402 }
      );
    }

    return NextResponse.json({
      imageDataUrl,
      model,
      provider: "fal.ai",
      intensity,
      requestId,
      creditsBalance: deduction.ok ? deduction.balance : auth.balance,
    });
  } catch (err) {
    console.error("[ai-skin-retouch] Error:", err);
    return NextResponse.json(
      { error: "No se pudo conectar con fal.ai para retocar la piel." },
      { status: 502 }
    );
  }
}
