import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config.js";

/** Cliente do site público: não guarda login (o visitante nunca entra) */
export const sbPublico = () =>
  createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

/** Cliente do painel: mantém o login salvo no aparelho */
export const sbPainel = () =>
  createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "pousada-painel-auth", detectSessionInUrl: true },
  });

/** Endereço público de uma foto do Storage. ref = "foto:<arquivo>" ou link https:// */
export function fotoUrl(ref, mini = false) {
  if (typeof ref !== "string" || !ref) return "";
  if (!ref.startsWith("foto:")) return ref;
  let arq = ref.slice(5);
  if (mini) arq = arq.replace(/(\.[a-z0-9]+)$/i, "_m$1");
  return `${SUPABASE_URL}/storage/v1/object/public/fotos/${encodeURIComponent(arq)}`;
}
export const isFotoRef = (s) => typeof s === "string" && s.startsWith("foto:");
