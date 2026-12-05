import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** True when the two Vercel environment variables are set. */
export const isConfigured = Boolean(url && anonKey);

/**
 * One Supabase client for the whole POS. Same project as Karkhana, so sales,
 * stock and closings land in the same database Head Office reads.
 */
export const supabase = isConfigured
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "grohub-pos-auth" },
    })
  : null;
