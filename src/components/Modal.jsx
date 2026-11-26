import { useEffect, useRef } from "react";
import Icon from "./Icon.jsx";

/** Janela por cima da página. Fecha clicando fora, no X ou com Esc. */
export default function Modal({ open, onClose, title, wide = false, children, labelledBy }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    if (ref.current) ref.current.scrollTop = 0;
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-bg open" role="dialog" aria-modal="true" aria-labelledby={labelledBy || "mTitle"} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={"modal" + (wide ? " wide" : "")} ref={ref}>
        {title !== undefined && (
          <div className="modal-head">
            <h3 id={labelledBy || "mTitle"}>{title}</h3>
            <button className="x" type="button" aria-label="Fechar" onClick={onClose}>
              <Icon name="x" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
