import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/**
 * Supabase browser client, created on first use.
 *
 * Deliberately lazy: validating at module scope threw during `next build`,
 * because Next evaluates every imported module while collecting page data.
 * That made the whole app unbuildable without Supabase credentials — including
 * pages that never touch the database, and CI or preview builds.
 *
 * The validation is unchanged, it just runs when the client is first used.
 */
export function getSupabase(): SupabaseClient {
  if (client) return client;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
  }

  if (!supabasePublishableKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }

  client = createClient(supabaseUrl, supabasePublishableKey);
  return client;
}
