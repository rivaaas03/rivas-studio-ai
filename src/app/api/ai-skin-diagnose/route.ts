import { NextResponse } from "next/server";

export const maxDuration = 30;

const DEFAULT_INTENSITY = 0.6;
const MIN_INTENSITY = 0.45;
const MAX_INTENSITY = 0.75;

interface DiagnoseRequest {
  imageDataUrl?: string;
}

interface ParsedDataUrl {
  mimeType: string;
  base64: string;
}

interface GeminiTextResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: { message?: string };
}

function parseDataUrl(value: string): ParsedDataUrl | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    value.trim()
  );
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  return {
    mimeType: rawMime === "image/jpg" ? "image/jpeg" : rawMime,
    base64: match[2],
  };
}

function clampIntensity(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_INTENSITY;
  }
  return Number(Math.max(MIN_INTENSITY, Math.min(MAX_INTENSITY, value)).toFixed(2));
}

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    // Clean non-error fallback so client UI runs smoothly at default 60% without console errors
    return NextResponse.json({
      configured: false,
      suggestedIntensity: DEFAULT_INTENSITY,
    });
  }

  let body: DiagnoseRequest;
  try {
    body = (await req.json()) as DiagnoseRequest;
  } catch {
    return NextResponse.json({
      configured: true,
      suggestedIntensity: DEFAULT_INTENSITY,
    });
  }

  const parsed =
    typeof body.imageDataUrl === "string" ? parseDataUrl(body.imageDataUrl) : null;
  if (!parsed) {
    return NextResponse.json(
      { error: "Formato de imagen inválido." },
      { status: 400 }
    );
  }

  const model = process.env.GEMINI_VISION_MODEL?.trim() || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const prompt = [
    "Eres un retocador editorial senior evaluando un retrato antes del retoque de piel.",
    "Evalúa imperfecciones, brillos y dureza de la luz para sugerir la opacidad inicial ideal de una capa de retoque de piel que conserve el poro real.",
    "Devuelve ÚNICAMENTE un objeto JSON estricto con estas claves:",
    '- "intensidad_sugerida": número entre 0.45 y 0.75 (0.45 = piel muy limpia/editorial sutil, 0.60 = balance natural, 0.75 = más imperfecciones o brillos)',
    '- "nota": resumen breve en español (máx. 60 caracteres)',
    "No envuelvas en markdown ni agregues texto adicional.",
  ].join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: parsed.mimeType,
                  data: parsed.base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    });

    const rawText = await res.text();
    let data: GeminiTextResponse = {};
    try {
      data = JSON.parse(rawText) as GeminiTextResponse;
    } catch {
      data = {};
    }

    if (!res.ok) {
      return NextResponse.json({
        configured: true,
        suggestedIntensity: DEFAULT_INTENSITY,
        fallbackUsed: true,
      });
    }

    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";

    const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    let parsedResult: { intensidad_sugerida?: unknown; nota?: unknown } = {};
    try {
      parsedResult = JSON.parse(cleaned) as typeof parsedResult;
    } catch {
      return NextResponse.json({
        configured: true,
        suggestedIntensity: DEFAULT_INTENSITY,
        fallbackUsed: true,
      });
    }

    return NextResponse.json({
      configured: true,
      suggestedIntensity: clampIntensity(parsedResult.intensidad_sugerida),
      nota:
        typeof parsedResult.nota === "string"
          ? parsedResult.nota.trim().slice(0, 72)
          : undefined,
      model,
    });
  } catch {
    return NextResponse.json({
      configured: true,
      suggestedIntensity: DEFAULT_INTENSITY,
      fallbackUsed: true,
    });
  } finally {
    clearTimeout(timeout);
  }
}
