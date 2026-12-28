/**
 * A readable name for this device, shown to Head Office next to the IP address
 * (Security users, login history). Browsers can't read the computer's real name,
 * so it starts as e.g. "Chrome on Windows" and can be renamed in Settings ("DHA counter 1").
 */
const KEY = "grohub-pos-device";

export function autoDeviceName() {
  const ua = navigator.userAgent || "";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? (/Mobile/.test(ua) ? "Android phone" : "Android tablet")
    : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "device";
  return `${browser} on ${os}`;
}
export function deviceName() {
  try { return localStorage.getItem(KEY) || autoDeviceName(); } catch { return autoDeviceName(); }
}
export function setDeviceName(name) {
  try { name?.trim() ? localStorage.setItem(KEY, name.trim().slice(0, 60)) : localStorage.removeItem(KEY); } catch { /* private mode */ }
}
