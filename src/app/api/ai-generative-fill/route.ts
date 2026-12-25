import { NextResponse } from "next/server";
import { AI_ACTION_COSTS } from "@/lib/supabaseClient";
import { deductCreditsAtomic, requireAuthAndCredits } from "@/lib/supabaseServer";

export const maxDuration = 60;

interface GenerativeFillRequest {
  imageDataUrl?: string;
  maskDataUrl?: string;
  prompt?: string;
}

interface ParsedDataUrl {
  mimeType: string;
  base64: string;
}

function parseDataUrl(value: string): ParsedDataUrl | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    value.trim()
  );
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  return { mimeType, base64: match[2] };
}

interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
}

interface GeminiResponse {
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: GeminiPart[];
    };
  }>;
  error?: {
    message?: string;
    status?: string;
    code?: number;
  };
}

export async function POST(req: Request) {
  // 1. Verify Bearer token and ensure sufficient credits BEFORE touching paid AI provider
  const auth = await requireAuthAndCredits(req, AI_ACTION_COSTS.generativeFill);
  if (!auth.ok) return auth.response;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Falta configurar GEMINI_API_KEY en Vercel" },
      { status: 503 }
    );
  }

  let body: GenerativeFillRequest;
  try {
    body = (await req.json()) as GenerativeFillRequest;
  } catch {
    return NextResponse.json(
      { error: "Solicitud JSON inválida." },
      { status: 400 }
    );
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return NextResponse.json(
      { error: "Escribe una instrucción antes de generar." },
      { status: 400 }
    );
  }
  if (prompt.length > 500) {
    return NextResponse.json(
      { error: "La instrucción supera el límite de 500 caracteres." },
      { status: 400 }
    );
  }

  if (typeof body.imageDataUrl !== "string") {
    return NextResponse.json(
      { error: "No se recibió la imagen base para editar." },
      { status: 400 }
    );
  }

  const baseImage = parseDataUrl(body.imageDataUrl);
  if (!baseImage) {
    return NextResponse.json(
      { error: "Formato de imagen no válido (se requiere JPG, PNG o WEBP en base64)." },
      { status: 400 }
    );
  }

  const maskImage =
    typeof body.maskDataUrl === "string" && body.maskDataUrl.trim().length > 0
      ? parseDataUrl(body.maskDataUrl)
      : null;

  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const instruction = maskImage
    ? [
        "Act as a senior editorial photo retoucher performing non-destructive Photoshop-style Generative Fill (inpainting).",
        "Image 1 is the original photograph. Image 2 is the binary/grayscale mask where WHITE marks the ONLY region you may modify and BLACK marks the region that must remain completely untouched and pixel-aligned.",
        `User request: "${prompt}".`,
        "Modify ONLY the white masked area to fulfill the user request with natural photorealistic lighting, shadows, skin/fabric/background texture, color temperature, lens blur, and subtle film grain matching the rest of Image 1.",
        "Preserve framing, exact dimensions, subject identity, and every unmasked pixel from Image 1. Do NOT add watermarks, borders, or text. Output the edited full image.",
      ].join(" ")
    : [
        "Act as a senior editorial photo retoucher performing photorealistic local image editing.",
        `User request: "${prompt}".`,
        "Keep the exact framing, subject identity, natural lighting, grain, and color grade consistent with the input photograph. Do NOT add watermarks, borders, or text. Output the edited full image.",
      ].join(" ");

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: instruction },
    {
      inlineData: {
        mimeType: baseImage.mimeType,
        data: baseImage.base64,
      },
    },
  ];

  if (maskImage) {
    parts.push({
      inlineData: {
        mimeType: maskImage.mimeType,
        data: maskImage.base64,
      },
    });
  }

  try {
    const geminiRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseModalities: ["IMAGE", "TEXT"],
        },
      }),
    });

    const rawGeminiText = await geminiRes.text();
    let data: GeminiResponse = {};
    try {
      data = JSON.parse(rawGeminiText) as GeminiResponse;
    } catch {
      data = {};
    }

    if (!geminiRes.ok) {
      const apiMsg = data?.error?.message ?? "";
      if (geminiRes.status === 401 || geminiRes.status === 403) {
        return NextResponse.json(
          { error: "La clave GEMINI_API_KEY no es válida o no tiene permisos para este modelo." },
          { status: geminiRes.status }
        );
      }
      if (geminiRes.status === 429) {
        return NextResponse.json(
          { error: "Se alcanzó el límite de cuota de Gemini API. Intenta de nuevo en unos momentos." },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { error: apiMsg || `Error de Gemini API (${geminiRes.status}).` },
        { status: geminiRes.status >= 400 ? geminiRes.status : 502 }
      );
    }

    const candidate = data?.candidates?.[0];
    if (candidate?.finishReason === "IMAGE_SAFETY" || candidate?.finishReason === "SAFETY") {
      return NextResponse.json(
        { error: "La solicitud fue bloqueada por los filtros de seguridad de imagen." },
        { status: 422 }
      );
    }

    const imagePart = candidate?.content?.parts?.find(
      (part) => part.inlineData && typeof part.inlineData.data === "string"
    );

    if (!imagePart?.inlineData?.data) {
      return NextResponse.json(
        { error: "Gemini no devolvió una imagen editada para esa instrucción. Prueba reformularla." },
        { status: 502 }
      );
    }

    const outMime = imagePart.inlineData.mimeType || "image/png";

    // 3. Deduct credits atomically ONLY AFTER Gemini returned a valid image
    const deduction = await deductCreditsAtomic(
      auth.admin,
      auth.user.id,
      AI_ACTION_COSTS.generativeFill,
      "ai-generative-fill"
    );
    if (!deduction.ok && deduction.error.includes("INSUFFICIENT_CREDITS")) {
      return NextResponse.json(
        { error: "No tienes créditos suficientes para completar esta acción IA.", creditsBalance: 0 },
        { status: 402 }
      );
    }

    return NextResponse.json({
      imageDataUrl: `data:${outMime};base64,${imagePart.inlineData.data}`,
      model,
      creditsBalance: deduction.ok ? deduction.balance : auth.balance,
    });
  } catch (err) {
    console.error("[ai-generative-fill] Error:", err);
    return NextResponse.json(
      { error: "No se pudo conectar con la API de Gemini." },
      { status: 502 }
    );
  }
}
