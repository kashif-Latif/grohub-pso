import { supabase } from "./supabase";
import { fetchProfile } from "./profile";

/** Turn a Supabase auth error into a short message for the screen. */
function authErrorMessage(error) {
  const msg = String(error?.message || "").toLowerCase();
  if (msg.includes("invalid login") || msg.includes("invalid credentials"))
    return "Email or password is wrong. Check both and try again.";
  if (msg.includes("email not confirmed"))
    return "This account is not activated yet. Ask Head Office to activate it.";
  if (msg.includes("fetch") || msg.includes("network"))
    return "Can't reach the server. Check the shop's internet and try again.";
  return error?.message || "Sign in failed. Try again.";
}

/**
 * Shop sign-in: a cashier signs in and must have access to the chosen shop.
 * Super admins may open any shop. An account with no shop links yet is let in,
 * so tills can be used while shop access is being set up in Karkhana.
 */
export async function signInToShop({ email, password, shopId }) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) return { ok: false, message: authErrorMessage(error) };

  const profile = await fetchProfile(data.user.id);
  if (profile?.isSuperAdmin) return { ok: true };

  const { data: links, error: linkError } = await supabase
    .from("pos_user_shops")
    .select("branch_id")
    .eq("user_id", data.user.id)
    .eq("active", true);

  if (!linkError && links && links.length > 0) {
    const allowed = links.some((l) => String(l.branch_id) === String(shopId));
    if (!allowed) {
      await supabase.auth.signOut();
      return { ok: false, message: "This account is not set up for the shop you chose. Pick your own shop, or ask Head Office." };
    }
  }
  return { ok: true };
}

/**
 * Admin sign-in: email + password only, no shop. The account must be a super
 * admin (app_users.is_super_admin); anyone else is signed out and refused.
 * This is a UI gate only — the database still enforces every permission.
 */
export async function signInAsAdmin({ email, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) return { ok: false, message: authErrorMessage(error) };

  const profile = await fetchProfile(data.user.id);
  if (!profile?.isSuperAdmin) {
    await supabase.auth.signOut();
    return { ok: false, message: "This account isn't an admin. Use Shop sign-in and choose your shop." };
  }
  return { ok: true };
}

export async function signOut() {
  await supabase?.auth.signOut();
}
