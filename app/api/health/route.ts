import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseUrl = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  ).trim();

  const supabaseKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();

  const supabaseUrlSet = Boolean(
    supabaseUrl && !supabaseUrl.includes("your-project-ref")
  );
  const supabaseKeySet = Boolean(
    supabaseKey &&
      !supabaseKey.includes("your-supabase-anon-key") &&
      !supabaseKey.includes("your-supabase-publishable-key")
  );

  const keyEnvDetected = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
    ? "NEXT_PUBLIC_SUPABASE_ANON_KEY"
    : process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
    ? "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
    : process.env.SUPABASE_ANON_KEY?.trim()
    ? "SUPABASE_ANON_KEY"
    : process.env.SUPABASE_PUBLISHABLE_KEY?.trim()
    ? "SUPABASE_PUBLISHABLE_KEY"
    : null;

  const smtpHost = process.env.SMTP_HOST?.trim() ?? "";
  const smtpUser = process.env.SMTP_USER?.trim() ?? "";
  const smtpPass = process.env.SMTP_PASS?.trim() ?? "";
  const smtpConfigured = Boolean(
    smtpHost &&
      smtpUser &&
      smtpPass &&
      !smtpUser.includes("your-clinic-email") &&
      !smtpPass.includes("your-app-password")
  );

  let visitsCount: number | null = null;
  let supabaseOk = false;
  let supabaseError: string | null = null;

  if (!supabaseUrlSet || !supabaseKeySet) {
    supabaseError = `Missing environment variable(s): ${[
      !supabaseUrlSet ? "NEXT_PUBLIC_SUPABASE_URL" : "",
      !supabaseKeySet
        ? "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY)"
        : "",
    ]
      .filter(Boolean)
      .join(", ")}`;
  } else {
    try {
      const supabase = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false },
      });
      const { count, error } = await supabase
        .from("visits")
        .select("*", { count: "exact", head: true });

      if (error) {
        supabaseError = `${error.message}${error.code ? ` (code: ${error.code})` : ""}${
          error.hint ? ` — ${error.hint}` : ""
        }`;
      } else {
        supabaseOk = true;
        visitsCount = count ?? 0;
      }
    } catch (err) {
      supabaseError = err instanceof Error ? err.message : String(err);
    }
  }

  return NextResponse.json(
    {
      status: supabaseOk ? "ok" : "error",
      supabaseUrlSet,
      supabaseKeySet,
      keyEnvDetected,
      smtpConfigured,
      visitsCount,
      supabaseError,
    },
    { status: supabaseOk ? 200 : 500 }
  );
}
