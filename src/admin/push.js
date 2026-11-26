// Notificações push do painel instalado (Web Push + service worker /admin/sw.js)
import { FunctionsHttpError } from "@supabase/supabase-js";
import { VAPID_PUBLIC_KEY } from "../lib/config.js";

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
export const pushSuportado = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const b64ToU8 = (b64) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function registrarSW() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const r = await navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin/", updateViaCache: "none" });
    r.update().catch(() => {}); // sempre confere se há versão nova (o iPhone segura a antiga)
    return r;
  } catch (e) {
    console.warn("Service worker não registrado:", e);
    return null;
  }
}

async function reg() {
  return (await navigator.serviceWorker.getRegistration("/admin/")) || (await registrarSW());
}

/** "indisponivel" | "ios-instalar" | "bloqueado" | "desligado" | "ativo" */
export async function estadoPush() {
  if (!pushSuportado()) return isIOS() && !isStandalone() ? "ios-instalar" : "indisponivel";
  if (Notification.permission === "denied") return "bloqueado";
  const r = await reg();
  const sub = await r?.pushManager.getSubscription();
  return Notification.permission === "granted" && sub ? "ativo" : "desligado";
}

const salvar = async (sb, sub) => {
  const j = sub.toJSON();
  const { error } = await sb.rpc("registrar_push", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_user_agent: navigator.userAgent });
  if (error) throw new Error(error.message);
};

/** Pede permissão, assina e grava o aparelho no banco */
export async function ativarPush(sb) {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error(perm === "denied" ? "As notificações foram bloqueadas neste aparelho. Libere nas configurações do navegador/celular." : "Permissão não concedida.");
  const r = await reg();
  if (!r) throw new Error("Não foi possível preparar o app neste navegador.");
  await navigator.serviceWorker.ready;
  let sub = await r.pushManager.getSubscription();
  if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(VAPID_PUBLIC_KEY) });
  await salvar(sb, sub);
}

/** Depois do login: se este aparelho já tinha permissão, garante que está ligado a quem entrou */
export async function sincronizarPush(sb) {
  try {
    if (!pushSuportado() || Notification.permission !== "granted") return;
    const r = await reg();
    const sub = await r?.pushManager.getSubscription();
    if (sub) await salvar(sb, sub);
  } catch (e) {
    console.warn("sincronizarPush", e);
  }
}

/** Para de receber neste aparelho (usado no "Desativar" e ao sair) */
export async function desativarPush(sb, { cancelarNoNavegador = true } = {}) {
  if (!pushSuportado()) return;
  const r = await navigator.serviceWorker.getRegistration("/admin/");
  const sub = await r?.pushManager.getSubscription();
  if (!sub) return;
  await sb.rpc("remover_push", { p_endpoint: sub.endpoint });
  if (cancelarNoNavegador) await sub.unsubscribe();
}

export async function testarPush(sb) {
  const { data, error } = await sb.functions.invoke("notificar-reserva", { body: { teste: true } });
  if (error) {
    let msg = error.message;
    if (error instanceof FunctionsHttpError) {
      try {
        msg = (await error.context.json()).erro || msg;
      } catch {}
    }
    throw new Error(msg);
  }
  return data;
}
