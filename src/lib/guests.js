// Regras de hóspedes (adultos, crianças com idade, pets) — usadas no site e no painel. O seletor é components/GuestPicker.jsx

import { SITE } from "./config.js";

/** Idade máxima de criança de um chalé (definida no painel; padrão em config.js; máximo 17) */
export function maxAgeOf(c) {
  const v = Number(c?.idadeCrianca);
  return Math.max(0, Math.min(Number.isFinite(v) && c?.idadeCrianca != null && c.idadeCrianca !== "" ? Math.floor(v) : SITE.idadeCriancaPadrao ?? 17, 17));
}
export const ageShort = (a) => (a === 0 ? "<1 ano" : a === 1 ? "1 ano" : `${a} anos`);
export const ageLabel = (a) => (a === 0 ? "Menos de 1 ano" : a === 1 ? "1 ano" : `${a} anos`);

/** "2 adultos · 1 criança (5 anos) · com pet". Reservas antigas (sem detalhes) mostram só o total. */
export function guestSummary(r) {
  const a = r.adultos;
  const c = Array.isArray(r.criancas) ? r.criancas : null;
  if (a == null && !c) return r.hospedes ? `${r.hospedes} hóspede${r.hospedes > 1 ? "s" : ""}` : "";
  const parts = [`${a ?? 0} adulto${a > 1 ? "s" : ""}`];
  if (c?.length) parts.push(`${c.length} criança${c.length > 1 ? "s" : ""} (${c.map(ageShort).join(", ")})`);
  if (r.pets) parts.push("com pet");
  return parts.join(" · ");
}

/** Limite de crianças (0 a 17 anos) de um chalé: o definido no painel, nunca acima de "capacidade - 1" (precisa de 1 adulto) */
export function kidsLimit(c) {
  const cap = Math.max(1, Number(c?.capacidade) || 1);
  const v = c?.maxCriancas == null ? cap - 1 : Number(c.maxCriancas);
  return Math.max(0, Math.min(Number.isFinite(v) ? v : cap - 1, cap - 1));
}
