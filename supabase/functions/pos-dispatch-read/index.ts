// Supabase Edge Function: pos-dispatch-read
//
// Reads a photo or PDF of the Head Office dispatch sheet (CODE, item, C.P, S.P and one
// quantity column per branch) into rows the Dispatch screen shows for checking.
// Nothing is saved here: the screen posts only after a person has checked every row.
//
// Keys live in Supabase secrets, never in the app:
//   GEMINI_API_KEY  (first choice; reads photos and PDFs)
//   GROQ_API_KEY    (backup; photos only)
//   DISPATCH_GEMINI_MODEL / DISPATCH_GROQ_MODEL  optional, to pin a model name for this reader only
//   (GEMINI_MODEL is not used: other functions set it to models that cannot read pictures)
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const PROMPT = `You are reading a handwritten stock dispatch sheet from a garment Head Office in Pakistan.
Layout: one row per item. Columns from left: CODE (like "44-373", "41-1724", "41-02372"),
ITEM DESCRIPTION, C.P (cost price, often blank), S.P (sale price), then one quantity column per branch.
Branch columns have short headers such as R-R, P-G, FORTS, MOD, DHA, THOKAR, and a number written
above each header (a GRN / reference number such as 342). Empty cells, dashes and lines mean no quantity.

Return ONLY JSON in exactly this shape:
{"date": "YYYY-MM-DD or null",
 "branches": [{"label": "header text exactly as written", "ref": "number above it or null"}],
 "rows": [{"code": "as written", "description": "as written", "cp": number|null, "sp": number|null,
           "qty": {"<branch label>": number|null}, "doubt": ["names of fields you could not read clearly"]}]}

Rules: copy codes exactly as written including the dash and any leading zero; never invent rows;
keep row order; use the same branch labels in every row's qty as in "branches"; put a field name
(code, description, cp, sp, or a branch label) in "doubt" whenever a digit is unclear.`;

async function gemini(mime: string, data: string) {
  const key = env("GEMINI_API_KEY");
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const models = [...new Set([env("DISPATCH_GEMINI_MODEL"), "gemini-flash-latest", "gemini-3.8-flash", "gemini-3.5-flash-lite"].filter(Boolean))];
  const tried: string[] = [];
  for (const model of models) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data } }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
      }),
    });
    const body = await r.json().catch(() => ({}));
    if (r.ok) {
      const text = (body?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
      return { provider: `Gemini (${model})`, text };
    }
    tried.push(`${model}: ${r.status} ${String(body?.error?.message ?? "").slice(0, 120)}`.trim());
    // a bad key will not work with any model; anything else (model gone, busy, cannot read pictures) tries the next one
    if (r.status === 401 || r.status === 403 || /API key/i.test(body?.error?.message ?? "")) break;
  }
  throw new Error(`Gemini could not read it (${tried.join("; ")})`);
}

async function groq(mime: string, data: string) {
  const key = env("GROQ_API_KEY");
  if (!key) throw new Error("GROQ_API_KEY is not set");
  if (!mime.startsWith("image/")) throw new Error("Groq reads photos only, not PDFs");
  const models = [...new Set([env("DISPATCH_GROQ_MODEL"), "qwen/qwen3.8-27b", "qwen/qwen3.6-27b", "meta-llama/llama-4-scout-17b-16e-instruct"].filter(Boolean))];
  let last = "";
  for (const model of models) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: [{ type: "text", text: PROMPT }, { type: "image_url", image_url: { url: `data:${mime};base64,${data}` } }] }],
      }),
    });
    const body = await r.json().catch(() => ({}));
    if (r.ok) return { provider: `Groq (${model})`, text: body?.choices?.[0]?.message?.content ?? "" };
    last = `${model}: ${r.status} ${body?.error?.message ?? ""}`.trim();
    if (r.status === 401 || r.status === 403) break;
  }
  throw new Error(`Groq could not read it (${last})`);
}

function parse(text: string) {
  const s = text.replace(/^[\s\S]*?(\{)/, "$1").replace(/\}[^}]*$/, "}"); // strip any words around the JSON
  const j = JSON.parse(s);
  if (!Array.isArray(j?.rows)) throw new Error("The reply had no rows");
  return j;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    // Only Head Office admins: ask the database with the caller's own login.
    const auth = req.headers.get("Authorization") ?? "";
    const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } } });
    const { data: ok, error } = await sb.rpc("pos_admin");
    if (error || ok !== true) return json({ error: "Only Head Office admins can read dispatch sheets" }, 403);

    const { mime, data, provider } = await req.json();
    if (typeof mime !== "string" || typeof data !== "string" || !data) return json({ error: "Send the file as { mime, data }" }, 400);
    if (!/^(image\/(png|jpeg|webp)|application\/pdf)$/.test(mime)) return json({ error: "Use a PNG, JPG or PDF file" }, 400);
    if (data.length > 14_000_000) return json({ error: "The file is too big (max about 10 MB)" }, 413);

    const order = provider === "groq" ? [groq, gemini] : [gemini, groq];
    const errors: string[] = [];
    for (const fn of order) {
      try {
        const r = await fn(mime, data);
        return json({ provider: r.provider, sheet: parse(r.text) });
      } catch (e) {
        errors.push(String((e as Error).message ?? e));
      }
    }
    return json({ error: `The sheet could not be read. ${errors.join(" · ")}` }, 502);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
