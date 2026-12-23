import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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

const isPlaceholder = (val: string) =>
  !val ||
  val.includes("your-project-ref") ||
  val.includes("your-supabase-anon-key") ||
  val.includes("your-supabase-publishable-key");

export const hasSupabaseUrl = !isPlaceholder(supabaseUrl);
export const hasSupabaseKey = !isPlaceholder(supabaseKey);
export const isSupabaseConfigured = hasSupabaseUrl && hasSupabaseKey;

if (typeof window !== "undefined" && !isSupabaseConfigured) {
  console.error(
    "[MediPulse] Supabase env vars missing!",
    {
      NEXT_PUBLIC_SUPABASE_URL_set: hasSupabaseUrl,
      NEXT_PUBLIC_SUPABASE_KEY_set: hasSupabaseKey,
    }
  );
}

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return client;
}

export function getSupabaseConfigDiagnostics(): {
  configured: boolean;
  hasUrl: boolean;
  hasKey: boolean;
  keySource: string;
} {
  let keySource = "missing";
  if (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) {
    keySource = "NEXT_PUBLIC_SUPABASE_ANON_KEY";
  } else if (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
    keySource = "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY";
  } else if (process.env.SUPABASE_ANON_KEY?.trim()) {
    keySource = "SUPABASE_ANON_KEY";
  } else if (process.env.SUPABASE_PUBLISHABLE_KEY?.trim()) {
    keySource = "SUPABASE_PUBLISHABLE_KEY";
  }

  return {
    configured: isSupabaseConfigured,
    hasUrl: hasSupabaseUrl,
    hasKey: hasSupabaseKey,
    keySource,
  };
}
