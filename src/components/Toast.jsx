import { createContext, useCallback, useContext, useState } from "react";

const Ctx = createContext(() => {});
export const useToast = () => useContext(Ctx);

/** Avisos rápidos no topo da tela: toast("Salvo!") · toast("Erro", "err") · toast("Atenção", "warn") */
export function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const toast = useCallback((msg, type = "ok") => {
    const id = Math.random().toString(36).slice(2);
    setList((l) => [...l, { id, msg, type, show: false }]);
    requestAnimationFrame(() => requestAnimationFrame(() => setList((l) => l.map((t) => (t.id === id ? { ...t, show: true } : t)))));
    setTimeout(() => setList((l) => l.map((t) => (t.id === id ? { ...t, show: false } : t))), 3800);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 4100);
  }, []);
  return (
    <Ctx.Provider value={toast}>
      {children}
      <div id="toasts" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`toast ${t.type}${t.show ? " show" : ""}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
