import { supabase } from "./supabase";

const PKEY = "grohub-pos-profile:";
const cacheKey = (userId) => PKEY + userId;
function readCache(userId) {
  try { const r = localStorage.getItem(cacheKey(userId)); return r ? JSON.parse(r) : null; } catch { return null; }
}

/**
 * The signed-in person's Karkhana profile (same app_users table Karkhana uses).
 * Returns { name, isSuperAdmin } — or null if it can't be read.
 * Cached locally so the till still knows the role when reloaded with no internet.
 */
export async function fetchProfile(userId) {
  if (!supabase || !userId) return null;
  try {
    const { data, error } = await supabase
      .from("app_users")
      .select("full_name, is_super_admin")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return readCache(userId);
    const p = { name: data.full_name ?? "", isSuperAdmin: data.is_super_admin === true };
    try { localStorage.setItem(cacheKey(userId), JSON.stringify(p)); } catch { /* private mode */ }
    return p;
  } catch {
    return readCache(userId); // offline — keep the last known role
  }
}
