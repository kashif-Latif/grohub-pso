import { findShop } from "../config/shops";

/*
 * Which shop this till is signed in to. A till laptop normally stays in one
 * shop, so the last choice is remembered and pre-selected next morning.
 */
const SHOP_KEY = "grohub-pos-shop";

export function rememberShop(id) {
  try { localStorage.setItem(SHOP_KEY, String(id)); } catch { /* private mode */ }
}

export function lastShop() {
  try { return findShop(localStorage.getItem(SHOP_KEY)); } catch { return null; }
}

export function forgetShop() {
  try { localStorage.removeItem(SHOP_KEY); } catch { /* private mode */ }
}
