/** Turns FBR's raw reply into one plain sentence that says what to do. */
export function explainFbr(text) {
  const t = String(text || "");
  if (!t) return "";
  if (/token is not set/i.test(t)) return "The FBR token for this POS ID is not saved on the server yet.";
  if (/90090[0-8]/.test(t)) return "FBR refused the token. The saved token is wrong or belongs to another system (test and live tokens are different).";
  if (/"?code"?\s*:?\s*"?112\b/i.test(t)) return "FBR does not allow this POS ID to send bills from this system. FBR support must allow it.";
  if (/"?code"?\s*:?\s*"?102\b/i.test(t)) return "FBR says something in the bill is not valid. Check the POS ID and the items' FBR codes.";
  if (/no answer from fbr|timed? ?out|could not reach/i.test(t)) return "FBR did not answer in time.";
  return t;
}

/** What a shop still needs before it can report real bills. `done: null` = not known yet. */
export function readiness(row, tokens) {
  const live = row.pos_id ? tokens && !!tokens.live?.[row.pos_id] : false;
  return [
    { key: "pos_id", label: "FBR POS ID", done: !!row.pos_id, todo: "Register the shop on FBR's POS site and enter its POS ID." },
    { key: "token", label: "Live token saved", done: row.pos_id && !tokens ? null : !!live && !tokens?.mixed,
      todo: tokens?.mixed ? "The test token and live token are the same. One was pasted in the wrong place."
        : row.pos_id ? `Save it on the server as FBR_LIVE_TOKEN_${row.pos_id}.` : "Needs the POS ID first." },
    { key: "bill", label: "NTN and address on the bill", done: !!(row.ntn && row.receipt_address), todo: "Fill in the NTN and shop address below." },
    { key: "products", label: "Products have FBR codes", done: row.products > 0 && !row.no_code,
      todo: row.products > 0 ? `${row.no_code} products have no FBR code.` : "This shop's products are not loaded yet." },
    { key: "test_sale", label: "Test sale accepted", done: !!row.test_sale, todo: "Switch to Test and send one bill." },
    { key: "test_return", label: "Test return accepted", done: !!row.test_return, todo: "In Test, return that bill once." },
  ];
}
