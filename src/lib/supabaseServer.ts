import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export type AuthCreditsCheckResult =
  | {
      ok: true;
      admin: SupabaseClient;
      user: User;
      balance: number;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Server-only Supabase admin client (uses SUPABASE_SERVICE_ROLE_KEY).
 * NEVER import this module from any client component.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) return null;

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization") ?? req.headers.get("Authorization");
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const token = match?.[1]?.trim();
  return token && token.length > 0 ? token : null;
}

/**
 * Verifies the user's Supabase Bearer token and ensures their account has
 * at least `requiredCredits` before invoking any paid AI provider.
 */
export async function requireAuthAndCredits(
  req: Request,
  requiredCredits = 1
): Promise<AuthCreditsCheckResult> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Falta configurar Supabase (NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY) en Vercel.",
        },
        { status: 503 }
      ),
    };
  }

  const token = extractBearerToken(req);
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Inicia sesión para usar funciones de IA." },
        { status: 401 }
      ),
    };
  }

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Tu sesión expiró o no es válida. Vuelve a iniciar sesión." },
        { status: 401 }
      ),
    };
  }

  const user = userData.user;

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("credits_balance")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("[supabaseServer] Error reading profile:", profileError);
    return {
      ok: false,
      response: NextResponse.json(
        { error: "No se pudo verificar el saldo de créditos." },
        { status: 500 }
      ),
    };
  }

  // If the auth trigger wasn't executed for an existing user, initialize safely with 0 credits
  let balance = 0;
  if (!profile) {
    await admin
      .from("profiles")
      .upsert(
        { id: user.id, email: user.email ?? null, credits_balance: 0 },
        { onConflict: "id", ignoreDuplicates: true }
      );
    balance = 0;
  } else {
    balance =
      typeof profile.credits_balance === "number" && Number.isFinite(profile.credits_balance)
        ? profile.credits_balance
        : 0;
  }

  if (balance < requiredCredits) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `No tienes créditos suficientes (${balance} cr.). Recarga créditos para usar esta acción IA.`,
          creditsBalance: balance,
        },
        { status: 402 }
      ),
    };
  }

  return { ok: true, admin, user, balance };
}

/**
 * Atomically deducts credits using the service-role-only Postgres RPC `deduct_credits`.
 * Call ONLY AFTER the AI provider successfully returned a valid edited image.
 */
export async function deductCreditsAtomic(
  admin: SupabaseClient,
  userId: string,
  amount: number,
  action: string
): Promise<{ ok: true; balance: number } | { ok: false; error: string }> {
  const { data, error } = await admin.rpc("deduct_credits", {
    p_user_id: userId,
    p_amount: amount,
    p_action: action,
  });

  if (error) {
    console.error("[supabaseServer] deduct_credits failed:", error);
    return { ok: false, error: error.message };
  }

  const newBalance = typeof data === "number" ? data : Number(data);
  if (!Number.isFinite(newBalance)) {
    return { ok: false, error: "Saldo inválido devuelto por deduct_credits." };
  }

  return { ok: true, balance: newBalance };
}
