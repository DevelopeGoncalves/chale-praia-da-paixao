// Seletor de hóspedes (adultos, crianças com a idade de cada uma e pets) — usado no site e no painel.
import { useEffect } from "react";
import { ageLabel } from "../lib/guests.js";

export const guestsInicial = (adultos = 2) => ({ adultos, idades: [], pets: false });

/** Converte o estado do seletor nos campos da reserva */
export const guestsValor = (g, showPets = true) => ({
  adultos: g.adultos,
  criancas: g.idades.slice(),
  pets: showPets ? g.pets : false,
  hospedes: g.adultos + g.idades.length,
  completo: g.idades.every((a) => a !== null),
});

/**
 * value = { adultos, idades: [n|null], pets }
 * max = máximo de pessoas · maxKids = máximo de crianças · maxAge = idade máxima de criança
 */
export default function GuestPicker({ value, onChange, max = 2, maxKids = null, maxAge = 17, showPets = true, limite = null }) {
  // limite = { max, kids }: só informativo (modo painel, que não trava no limite do chalé)
  const kidsMax = Math.max(0, Math.min(maxKids ?? max - 1, max - 1));
  const { adultos, idades, pets } = value;
  const total = adultos + idades.length;
  const cheio = total >= max;

  // ao trocar de chalé: reduz o excesso (primeiro crianças, depois adultos) e limpa idades acima do novo limite
  useEffect(() => {
    let a = adultos;
    let ids = idades.map((x) => (x !== null && x > maxAge ? null : x));
    while (ids.length > kidsMax) ids.pop();
    while (a + ids.length > Math.max(1, max)) ids.length ? ids.pop() : a--;
    a = Math.max(1, a);
    if (a !== adultos || ids.length !== idades.length || ids.some((x, i) => x !== idades[i])) onChange({ ...value, adultos: a, idades: ids });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [max, kidsMax, maxAge]);

  const set = (patch) => onChange({ ...value, ...patch });
  const stepper = (val, minus, plus, onMinus, onPlus) => (
    <div className="stepper">
      <button type="button" aria-label="Menos" disabled={!minus} onClick={onMinus}>
        −
      </button>
      <span aria-live="polite">{val}</span>
      <button type="button" aria-label="Mais" disabled={!plus} onClick={onPlus}>
        +
      </button>
    </div>
  );

  return (
    <div className="guests">
      <div className="g-row">
        <div>
          <b>Adultos</b>
        </div>
        {stepper(adultos, adultos > 1, !cheio, () => set({ adultos: adultos - 1 }), () => set({ adultos: adultos + 1 }))}
      </div>
      <div className="g-row">
        <div>
          <b>Crianças</b>
          <small>
            0 a {maxAge} anos
            {limite ? ` · limite do chalé: ${limite.kids}` : kidsMax > 0 ? ` · até ${kidsMax} neste chalé` : " · não aceitas neste chalé"}
            {maxAge < 17 ? ` · a partir de ${maxAge + 1} anos conta como adulto` : ""}
          </small>
        </div>
        {stepper(
          idades.length,
          idades.length > 0,
          !cheio && idades.length < kidsMax,
          () => set({ idades: idades.slice(0, -1) }),
          () => set({ idades: [...idades, null] })
        )}
      </div>
      {idades.length > 0 && (
        <div className="ages">
          {idades.map((a, i) => (
            <label key={i}>
              Idade da criança {i + 1}
              <select
                value={a === null ? "" : a}
                onChange={(e) => set({ idades: idades.map((x, k) => (k === i ? (e.target.value === "" ? null : Number(e.target.value)) : x)) })}
              >
                <option value="">Selecione</option>
                {Array.from({ length: maxAge + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {ageLabel(n)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      {showPets && (
        <label className="g-row switch">
          <span>
            <b>Viajando com pets?</b>
          </span>
          <input type="checkbox" checked={pets} onChange={(e) => set({ pets: e.target.checked })} />
          <i aria-hidden="true" />
        </label>
      )}
      <p className="g-note">
        Total: <b>{total}</b> hóspede{total > 1 ? "s" : ""} · {limite ? `limite do chalé: ${limite.max}` : `máximo de ${max} neste chalé`}
      </p>
    </div>
  );
}
