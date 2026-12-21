/*
 * Tiny promise wrapper around IndexedDB — the till's local "memory box".
 * No external dependency. Two jobs:
 *   1. cache the product catalog so scanning/search work with no internet
 *   2. hold an outbox of sales made while offline, until they sync
 *
 * IndexedDB (not localStorage) because a day of bills + a 19k-item catalog is
 * far past the ~5 MB localStorage limit, and writes here are transactional.
 */

const DB_NAME = "grohub-pos-offline";
const DB_VERSION = 1;

const STORE_CATALOG = "catalog"; // key: branch_id  -> { branch_id, products, cached_at }
const STORE_OUTBOX = "outbox"; // key: client_id  -> queued sale record

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB unavailable"));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CATALOG)) db.createObjectStore(STORE_CATALOG, { keyPath: "branch_id" });
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        const s = db.createObjectStore(STORE_OUTBOX, { keyPath: "client_id" });
        s.createIndex("status", "status", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        let out;
        Promise.resolve(fn(s)).then((v) => (out = v));
        t.oncomplete = () => resolve(out);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

/* ---- catalog cache ---- */
export const putCatalog = (branch_id, products) =>
  tx(STORE_CATALOG, "readwrite", (s) => s.put({ branch_id: Number(branch_id), products, cached_at: Date.now() }));

export const getCatalog = (branch_id) =>
  tx(STORE_CATALOG, "readonly", (s) => reqP(s.get(Number(branch_id))));

/* ---- sale outbox ---- */
export const putSale = (record) => tx(STORE_OUTBOX, "readwrite", (s) => s.put(record));

export const getSale = (client_id) => tx(STORE_OUTBOX, "readonly", (s) => reqP(s.get(client_id)));

export const allSales = () => tx(STORE_OUTBOX, "readonly", (s) => reqP(s.getAll()));

export const deleteSale = (client_id) => tx(STORE_OUTBOX, "readwrite", (s) => s.delete(client_id));

export async function patchSale(client_id, patch) {
  const cur = await getSale(client_id);
  if (!cur) return;
  await putSale({ ...cur, ...patch });
}
