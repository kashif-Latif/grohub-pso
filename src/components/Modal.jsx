import { useEffect } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";

/** Centered dialog on desktop, bottom sheet on phones. */
export default function Modal({ open, onClose, title, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  // Rendered on <body>: inside the animated page, "fixed" would be measured from the page, not the screen.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button aria-label="Close" onClick={onClose} className="modal-backdrop absolute inset-0 bg-black/55" />
      <div role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} className={`modal-panel chrome relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-white/50 bg-white/80 shadow-lift backdrop-blur-xl supports-[height:100dvh]:max-h-[92dvh] sm:rounded-2xl ${wide ? "sm:max-w-[760px]" : "sm:max-w-[460px]"}`}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <h3 className="min-w-0 truncate text-md font-bold text-ink">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="focus-ring rounded-lg p-1.5 text-mist hover:bg-paper">
            <Icon name="close" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
        {footer ? (
          <div className="border-t border-line px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:px-5 sm:pb-3.5">{footer}</div>
        ) : (
          <div className="pb-[env(safe-area-inset-bottom)] sm:pb-0" />
        )}
      </div>
    </div>,
    document.body,
  );
}
