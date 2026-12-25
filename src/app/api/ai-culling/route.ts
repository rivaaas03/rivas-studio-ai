import { NextResponse } from "next/server";

export const maxDuration = 45;

interface CullingRequest {
  imageDataUrl?: string;
  name?: string;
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
  return {
    mimeType: rawMime === "image/jpg" ? "image/jpeg" : rawMime,
    base64: match[2],
  };
}

interface GeminiTextResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: { message?: string };
}

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { configured: false, error: "GEMINI_API_KEY no configurada en el servidor." },
      { status: 503 }
    );
  }

  let body: CullingRequest;
  try {
    body = (await req.json()) as CullingRequest;
  } catch {
    return NextResponse.json(
      { error: "Solicitud JSON inválida." },
      { status: 400 }
    );
  }

  const parsed = typeof body.imageDataUrl === "string" ? parseDataUrl(body.imageDataUrl) : null;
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
    "You are a professional photo culling assistant for portrait and editorial shoots.",
    "Inspect this photo and return ONLY a strict JSON object with these keys:",
    '- "closedEyes": boolean (true if the main subject clearly has blinking/closed eyes unintentionally)',
    '- "openMouth": boolean (true if the main subject is caught mid-speech or with an awkward open mouth)',
    '- "outOfFocus": boolean (true if the face or main subject is noticeably blurry or out of focus)',
    '- "sharpness": number from 0 to 100 (100 = tack sharp)',
    '- "note": brief Spanish summary (max 60 chars, e.g. "Enfoque nítido y buena expresión")',
    "Do not wrap in markdown fences or add extra commentary.",
  ].join("\n");

  try {
    const res = await fetch(endpoint, {
      method: "POST",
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
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    });

    const rawResText = await res.text();
    let data: GeminiTextResponse = {};
    try {
      data = JSON.parse(rawResText) as GeminiTextResponse;
    } catch {
      data = {};
    }
    if (!res.ok) {
      return NextResponse.json(
        {
          configured: true,
          error: data?.error?.message || `Error Gemini Vision (${res.status})`,
        },
        { status: res.status >= 400 ? res.status : 502 }
      );
    }

    const rawText =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";

    const cleaned = rawText.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
    const parsedResult = JSON.parse(cleaned) as {
      closedEyes?: boolean;
      openMouth?: boolean;
      outOfFocus?: boolean;
      sharpness?: number;
      note?: string;
    };

    const flags: Array<"closed-eyes" | "open-mouth" | "out-of-focus"> = [];
    if (parsedResult.closedEyes) flags.push("closed-eyes");
    if (parsedResult.openMouth) flags.push("open-mouth");
    if (parsedResult.outOfFocus) flags.push("out-of-focus");

    const sharpness =
      typeof parsedResult.sharpness === "number" && Number.isFinite(parsedResult.sharpness)
        ? Math.max(0, Math.min(100, Math.round(parsedResult.sharpness)))
        : 70;

    return NextResponse.json({
      configured: true,
      suggestedReject: flags.length > 0,
      flags,
      sharpness,
      source: "gemini-vision",
      note: typeof parsedResult.note === "string" ? parsedResult.note.slice(0, 80) : undefined,
      model,
    });
  } catch (err) {
    console.error("[ai-culling] Error:", err);
    return NextResponse.json(
      { configured: true, error: "Error analizando imagen con Gemini Vision." },
      { status: 502 }
    );
  }
}
