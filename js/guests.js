// Seletor de hóspedes (adultos, crianças com a idade de cada uma e pets) — usado no site e no painel.

import { SITE } from "./config.js";

/** Idade máxima de criança de um chalé (definida no painel; padrão em config.js; máximo 17) */
export function maxAgeOf(c) {
  const v = Number(c?.idadeCrianca);
  return Math.max(0, Math.min(Number.isFinite(v) && c?.idadeCrianca != null && c.idadeCrianca !== "" ? Math.floor(v) : SITE.idadeCriancaPadrao ?? 17, 17));
}
export const ageLabel = (a) => (a === 0 ? "Menos de 1 ano" : a === 1 ? "1 ano" : `${a} anos`);
const ageShort = (a) => (a === 0 ? "<1 ano" : a === 1 ? "1 ano" : `${a} anos`);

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

/**
 * @param {HTMLElement} root
 * @param {{max?:number, adults?:number, showPets?:boolean, onChange?:()=>void}} opts
 */
export function mountGuests(root, { max = 2, maxKids = null, maxAge = 17, adults = 2, showPets = true, onChange = () => {} } = {}) {
  const st = { max, maxAge, maxKids: maxKids ?? max - 1, adultos: Math.max(1, Math.min(adults, max)), idades: [], pets: false };
  const kidsFull = () => st.idades.length >= st.maxKids;
  const total = () => st.adultos + st.idades.length;

  const stepper = (key, val, minus, plus) => `
    <div class="stepper">
      <button type="button" data-g="${key}-" aria-label="Menos" ${minus ? "" : "disabled"}>−</button>
      <span aria-live="polite">${val}</span>
      <button type="button" data-g="${key}+" aria-label="Mais" ${plus ? "" : "disabled"}>+</button>
    </div>`;

  function render() {
    const cheio = total() >= st.max;
    root.innerHTML = `
      <div class="guests">
        <div class="g-row"><div><b>Adultos</b></div>${stepper("a", st.adultos, st.adultos > 1, !cheio)}</div>
        <div class="g-row"><div><b>Crianças</b><small>0 a ${st.maxAge} anos${st.maxKids > 0 ? ` · até ${st.maxKids} neste chalé` : " · não aceitas neste chalé"}${st.maxAge < 17 ? ` · a partir de ${st.maxAge + 1} anos conta como adulto` : ""}</small></div>${stepper("c", st.idades.length, st.idades.length > 0, !cheio && !kidsFull())}</div>
        ${
          st.idades.length
            ? `<div class="ages">${st.idades
                .map(
                  (a, i) => `<label>Idade da criança ${i + 1}<select data-age="${i}">
                    <option value="" ${a === null ? "selected" : ""}>Selecione</option>
                    ${Array.from({ length: st.maxAge + 1 }, (_, n) => n).map((n) => `<option value="${n}" ${a === n ? "selected" : ""}>${ageLabel(n)}</option>`).join("")}
                  </select></label>`
                )
                .join("")}</div>`
            : ""
        }
        ${
          showPets
            ? `<label class="g-row switch"><span><b>Viajando com pets?</b></span><input type="checkbox" data-pets ${st.pets ? "checked" : ""} /><i aria-hidden="true"></i></label>`
            : ""
        }
        <p class="g-note">Total: <b>${total()}</b> hóspede${total() > 1 ? "s" : ""} · máximo de ${st.max} neste chalé</p>
      </div>`;
  }

  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-g]");
    if (!b || b.disabled) return;
    const k = b.dataset.g;
    if (k === "a+" && total() < st.max) st.adultos++;
    if (k === "a-" && st.adultos > 1) st.adultos--;
    if (k === "c+" && total() < st.max && !kidsFull()) st.idades.push(null);
    if (k === "c-" && st.idades.length) st.idades.pop();
    render();
    onChange();
  });
  root.addEventListener("change", (e) => {
    if (e.target.matches("[data-age]")) st.idades[Number(e.target.dataset.age)] = e.target.value === "" ? null : Number(e.target.value);
    if (e.target.matches("[data-pets]")) st.pets = e.target.checked;
    onChange();
  });

  render();
  return {
    get: () => ({
      adultos: st.adultos,
      criancas: st.idades.map((a) => (a === null ? null : a)),
      pets: showPets ? st.pets : false,
      hospedes: total(),
      completo: st.idades.every((a) => a !== null),
    }),
    /** muda o limite do chalé e reduz o excesso (primeiro crianças, depois adultos) */
    setMax(n, kids = null, age = null) {
      if (age != null) {
        st.maxAge = age;
        st.idades = st.idades.map((a) => (a !== null && a > age ? null : a)); // idade acima do novo limite precisa ser escolhida de novo
      }
      st.max = Math.max(1, n);
      st.maxKids = Math.max(0, Math.min(kids ?? st.max - 1, st.max - 1));
      while (st.idades.length > st.maxKids) st.idades.pop();
      while (total() > st.max) st.idades.length ? st.idades.pop() : st.adultos--;
      st.adultos = Math.max(1, st.adultos);
      render();
      onChange();
    },
  };
}
