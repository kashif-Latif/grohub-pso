import { createClient } from "@supabase/supabase-js";

// Public address and publishable key: safe in the browser, the database rules
// protect the data. Vercel environment variables, if set, take priority.
const url = import.meta.env.VITE_SUPABASE_URL || "https://ozkhkhlwjblzgwmjbdde.supabase.co";
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_YppNSgbxAW_mIa20GJl9ZQ_eOt-xb2u";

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
