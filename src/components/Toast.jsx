import { createContext, useCallback, useContext, useRef, useState } from "react";
import Icon from "./Icon";

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

/** Lightweight toasts. toast({ type:'ok'|'error'|'info', text }). */
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const id = useRef(0);

  const push = useCallback((t) => {
    const key = ++id.current;
    const item = { key, type: "info", ...(typeof t === "string" ? { text: t } : t) };
    setItems((xs) => [...xs, item]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.key !== key)), item.ms || 3200);
  }, []);

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div
            key={t.key}
            role="status"
            className={`toast pointer-events-auto flex max-w-[92vw] items-center gap-2.5 rounded-control px-4 py-3 text-base font-medium text-snow shadow-lift ${
              t.type === "error" ? "bg-danger" : t.type === "ok" ? "bg-ok" : "bg-counter"
            }`}
          >
            <Icon name={t.type === "error" ? "alert" : t.type === "ok" ? "check" : "store"} className="h-[18px] w-[18px] shrink-0" />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
