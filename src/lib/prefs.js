import { createContext, useContext } from "react";

/**
 * Per-device preferences: light/dark theme and menu language (English / Urdu).
 * Saved in this browser only, so each till keeps its own choice.
 */
const THEME_KEY = "grohub-pos-theme";
const LANG_KEY = "grohub-pos-lang";

export function savedTheme() {
  try { return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light"; } catch { return "light"; }
}
export function applyTheme(theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#141010" : "#1A1210");
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* private mode */ }
}

export function savedLang() {
  try { return localStorage.getItem(LANG_KEY) === "ur" ? "ur" : "en"; } catch { return "en"; }
}
export function applyLang(lang) {
  document.documentElement.lang = lang;
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* private mode */ }
}

export const PrefsContext = createContext({ theme: "light", lang: "en", setTheme: () => {}, setLang: () => {}, t: (s) => s });
export const usePrefs = () => useContext(PrefsContext);

/** Urdu for the menu, the top bar and the common buttons. Anything not listed stays in English. */
const UR = {
  Dashboard: "ڈیش بورڈ",
  Configurations: "کنفیگریشنز",
  "Item definition": "آئٹم کی تعریف",
  "Item barcode printing": "آئٹم بارکوڈ پرنٹنگ",
  "Item pricing": "آئٹم کی قیمت",
  "Purchase order": "پرچیز آرڈر",
  "GRN (goods receipt note)": "جی آر این (مال وصولی)",
  "RTV (return to vendor)": "آر ٹی وی (سپلائر کو واپسی)",
  "Sale and return": "سیل اور واپسی",
  "End of day": "دن کا اختتام",
  "Inventory MGMT": "انوینٹری مینجمنٹ",
  "STR (stock transfer)": "ایس ٹی آر (اسٹاک ٹرانسفر)",
  "Receipt template designer": "رسید ٹیمپلیٹ ڈیزائنر",
  "Security group": "سیکیورٹی گروپ",
  "Expense categories": "اخراجات کی اقسام",
  "Income categories": "آمدنی کی اقسام",
  Sale: "سیل",
  "New sale": "نئی سیل",
  "Shop sales": "دکان کی سیلز",
  "Day closing": "دن کا اختتام",
  Expenses: "اخراجات",
  Inventory: "انوینٹری",
  "Shop stock": "دکان کا اسٹاک",
  "Stock count": "اسٹاک گنتی",
  "Stock ledger": "اسٹاک لیجر",
  Transfers: "ٹرانسفر",
  "Send to shop": "دکان کو بھیجیں",
  Items: "آئٹمز",
  Products: "پروڈکٹس",
  "Barcode labels": "بارکوڈ لیبل",
  "Change prices": "قیمتیں بدلیں",
  "Item attributes": "آئٹم کی خصوصیات",
  Purchase: "خریداری",
  "Receive / GRN": "مال وصولی / جی آر این",
  "Head Office dispatch": "ہیڈ آفس ڈسپیچ",
  "Purchase orders": "پرچیز آرڈر",
  "Return to supplier": "سپلائر کو واپسی",
  Parties: "پارٹیاں",
  Customers: "گاہک",
  Suppliers: "سپلائرز",
  Salespeople: "سیلز پرسن",
  Reports: "رپورٹس",
  FBR: "ایف بی آر",
  Configuration: "کنفیگریشن",
  "System configuration": "سسٹم کنفیگریشن",
  "Store definition": "دکانوں کی تفصیل",
  Departments: "ڈیپارٹمنٹس",
  Cities: "شہر",
  "City areas": "شہر کے علاقے",
  "Wallet / Card": "والیٹ / کارڈ",
  "Item sizes": "آئٹم سائز",
  "Customer types": "گاہک کی اقسام",
  "Employee types": "ملازم کی اقسام",
  "Sales registers": "سیلز رجسٹر",
  "Store employees": "دکان کے ملازمین",
  "Loyalty club": "لائلٹی کلب",
  Utilities: "یوٹیلیٹیز",
  "Receipt designer": "رسید ڈیزائنر",
  "Update items information": "آئٹمز کی معلومات اپڈیٹ",
  "Customer loader": "گاہک لوڈر",
  "Sync data": "ڈیٹا سنک",
  "System maintenance": "سسٹم مینٹیننس",
  "Item deletion utility": "آئٹم ڈیلیٹ یوٹیلیٹی",
  Security: "سیکیورٹی",
  "Security groups": "سیکیورٹی گروپس",
  "Group rights": "گروپ کے حقوق",
  "Security users": "سیکیورٹی یوزرز",
  "Link departments to group": "گروپ سے ڈیپارٹمنٹ جوڑیں",
  "Block departments at store": "دکان پر ڈیپارٹمنٹ بند کریں",
  "Change password": "پاس ورڈ تبدیل کریں",
  Help: "مدد",
  "Help & feedback": "مدد اور رائے",
  "Share feedback": "رائے دیں",
  Settings: "سیٹنگز",
  "Profile settings": "پروفائل سیٹنگز",
  "Sign out": "سائن آؤٹ",
  Online: "آن لائن",
  "No internet": "انٹرنیٹ نہیں",
  Notifications: "اطلاعات",
  "Nothing new": "کوئی نئی اطلاع نہیں",
  "Dark mode": "ڈارک موڈ",
  "Light mode": "لائٹ موڈ",
  Sync: "سنک",
  "Syncing…": "سنک ہو رہا ہے…",
  "to sync": "سنک باقی",
  "Viewing shop": "دکان",
  Save: "محفوظ کریں",
  Cancel: "منسوخ",
  Search: "تلاش",
  Language: "زبان",
};

export function translate(lang, s) {
  return lang === "ur" ? UR[s] || s : s;
}
