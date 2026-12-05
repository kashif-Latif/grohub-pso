import { supabase } from "./supabase";
import { fetchProfile } from "./profile";

/**
 * Signs a cashier in and checks they may use the chosen shop.
 * Returns { ok: true } or { ok: false, message } with a message for the screen.
 *
 * Shop rule: if the account has shop links in pos_user_shops, the chosen shop
 * must be one of them. An account with no links yet is let in, so the tills
 * can be used while shop access is being set up in Karkhana.
 * Super admins (app_users.is_super_admin) may open any shop.
 */
export async function signInToShop({ email, password, shopId }) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    const msg = String(error.message || "").toLowerCase();
    if (msg.includes("invalid login") || msg.includes("invalid credentials")) {
      return { ok: false, message: "Email or password is wrong. Check both and try again." };
    }
    if (msg.includes("email not confirmed")) {
      return { ok: false, message: "This account is not activated yet. Ask Head Office to activate it." };
    }
    if (msg.includes("fetch") || msg.includes("network")) {
      return { ok: false, message: "Can't reach the server. Check the shop's internet and try again." };
    }
    return { ok: false, message: error.message };
  }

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

export async function signOut() {
  await supabase?.auth.signOut();
}
