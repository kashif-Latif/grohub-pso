import { supabase } from "./supabase";
import { fetchProfile } from "./profile";
import { deviceName } from "./device";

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
 * A shop signs in with its shop name (e.g. "fashion collection") and password.
 * The name is turned into the login's internal address; a full email also works.
 */
export function shopLoginEmail(name) {
  const s = String(name || "").trim().toLowerCase();
  if (s.includes("@")) return s;
  return `${s.replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "")}@shops.grohub.local`;
}

/**
 * Shop sign-in: name + password. The login is tied to its own shop in the
 * database (pos_user_shops); it opens straight into that shop and can't see
 * any other. Returns the shop to open.
 */
export async function signInToShop({ login, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: shopLoginEmail(login), password });
  if (error) {
    const m = authErrorMessage(error);
    return { ok: false, message: m.startsWith("Email or password") ? "Shop name or password is wrong. Check both and try again." : m };
  }
  const profile = await fetchProfile(data.user.id);
  const { data: links } = await supabase
    .from("pos_user_shops")
    .select("branch_id")
    .eq("user_id", data.user.id)
    .eq("active", true);
  if (links?.length) { await claimThisDevice(); return { ok: true, shopId: links[0].branch_id }; }
  if (profile?.isSuperAdmin) { await claimThisDevice(); return { ok: true, shopId: null }; }
  await supabase.auth.signOut({ scope: "local" });
  return { ok: false, message: "This login is not linked to a shop yet. Ask Head Office." };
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
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, message: "This account isn't an admin. Use Shop sign-in and choose your shop." };
  }
  await claimThisDevice();
  return { ok: true };
}

/**
 * One device per login: make this device the active one. The device that had this
 * login before is signed out by the database. Kept for the next screen to show.
 */
async function claimThisDevice() {
  try {
    const { data } = await supabase.rpc("pos_claim_session", { p_device: deviceName(), p_user_agent: navigator.userAgent });
    if (data?.replaced) sessionStorage.setItem("grohub-pos-replaced", JSON.stringify(data.replaced));
  } catch { /* the app checks again when it opens */ }
}

/** Sign out of this device only (other apps and devices are not touched). */
export async function signOut() {
  await supabase?.auth.signOut({ scope: "local" });
  // The next person on this till must not see the last login's shop list.
  try { localStorage.removeItem("grohub-pos-shops"); localStorage.removeItem("grohub-pos-shop"); } catch { /* private mode */ }
}
