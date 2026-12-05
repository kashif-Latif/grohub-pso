import { supabase } from "./supabase";

/**
 * The signed-in person's Karkhana profile (same app_users table Karkhana uses).
 * Returns { name, isSuperAdmin } — or null if it can't be read.
 * The database only lets an account read its own row.
 */
export async function fetchProfile(userId) {
  if (!supabase || !userId) return null;
  const { data, error } = await supabase
    .from("app_users")
    .select("full_name, is_super_admin")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return { name: data.full_name ?? "", isSuperAdmin: data.is_super_admin === true };
}
