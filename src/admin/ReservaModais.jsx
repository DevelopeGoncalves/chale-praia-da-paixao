import { useMemo, useState } from "react";
import * as DB from "../lib/db.js";
import { SITE } from "../lib/config.js";
import { guestSummary, kidsLimit } from "../lib/guests.js";
import { addDays, brl, dateBR, findConflict, maskPhone, moneyStr, nightsBetween, parseMoney, priceBreakdown, today, waLink } from "../lib/utils.js";
import GuestPicker, { guestsInicial, guestsValor } from "../components/GuestPicker.jsx";
import Icon from "../components/Icon.jsx";
import Modal from "../components/Modal.jsx";
import { useToast } from "../components/Toast.jsx";
import { restanteDe, STATUS, valorDivergente, waMsg } from "./comum.js";

export function DetalheReserva({ r, ctx, onClose }) {
  const { acoes, chales } = ctx;
  const toast = useToast();
  const div = valorDivergente(r, chales);
  const row = (k, v) =>
    v || v === 0 ? (
      <>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </>
    ) : null;
  const criada = r.criadoEm ? new Date(r.criadoEm).toLocaleString("pt-BR") : "";
  const ativa = r.status === "pendente" || r.status === "confirmada";
  const pagavel = ativa && Number(r.total) > 0;
  const [ent, setEnt] = useState(r.entrada ? moneyStr(r.entrada) : "");
  const entNum = parseMoney(ent);
  const restDigitado = Math.max(0, Math.round((Number(r.total || 0) - (Number.isNaN(entNum) ? 0 : entNum)) * 100) / 100);
  return (
    <Modal open onClose={onClose} title={r.nome || "Bloqueio"}>
      <span className={`st st-${r.status}`}>{STATUS[r.status] || r.status}</span>
      <dl className="kv">
        {row("Chalé", r.chaleNome)}
        {row("Entrada", dateBR(r.checkIn))}
        {row("Saída", dateBR(r.checkOut))}
        {row("Noites", r.noites)}
        {row("Hóspedes", r.hospedes || "")}
        {row("Composição", guestSummary(r))}
        {row("Total", r.status === "bloqueio" ? "" : brl(r.total))}
        {pagavel && row("Entrada recebida", brl(r.entrada || 0))}
        {pagavel && row("Restante", restanteDe(r) === 0 ? "✔ Pago por completo" : brl(restanteDe(r)))}
        {row("Confira", div !== null ? `⚠ Pela tabela de preços atual o total seria ${brl(div)}` : "")}
        {row("Telefone", r.telefone)}
        {row("E-mail", r.email)}
        {row("Observações", r.obs)}
        {row("Origem", r.origem === "admin" ? "Lançada no painel" : "Site")}
        {row("Criada em", criada)}
      </dl>
      {ativa && !pagavel && <div className="err">O valor total está zerado. Toque em <b>Editar</b> para informar o valor e depois registrar a entrada.</div>}
      {pagavel && (
        <div className="pay-box">
          <label htmlFor="entradaVal"><b>Entrada recebida (R$)</b></label>
          <div className="pay-row">
            <input id="entradaVal" type="text" inputMode="decimal" value={ent} onChange={(e) => setEnt(e.target.value)} placeholder="0,00" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEnt(moneyStr((Number(r.total) * SITE.sinalPercent) / 100))}>{SITE.sinalPercent}%</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEnt(moneyStr(r.total))}>Valor total</button>
          </div>
          <span className="hint">Restante a pagar: <b>{brl(restDigitado)}</b></span>
          <button type="button" className="btn btn-sun btn-sm" onClick={() => (Number.isNaN(entNum) ? toast("Valor inválido. Use só números (ex.: 500 ou 1.250,00).", "err") : acoes.entrada(r, entNum))}>Salvar entrada</button>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="btn btn-sun btn-sm" onClick={() => acoes.editar(r)}><Icon name="edit" size={15} /> Editar</button>
        {r.telefone && r.status !== "bloqueio" && (
          <a className="btn btn-palm btn-sm" target="_blank" rel="noopener" href={waLink(r.telefone, waMsg(r))}><Icon name="chat" size={16} /> WhatsApp</a>
        )}
        {r.status === "pendente" && <button className="btn btn-sun btn-sm" onClick={() => acoes.status(r, "confirmada")}><Icon name="check" size={16} /> Confirmar</button>}
        {r.status === "cancelada" && <button className="btn btn-sun btn-sm" onClick={() => acoes.status(r, "pendente")}>Reativar</button>}
        {(r.status === "pendente" || r.status === "confirmada") && <button className="btn btn-ghost btn-sm" onClick={() => acoes.cancelar(r)}>Cancelar reserva</button>}
        <button className="btn btn-sm" style={{ background: "#ffd2cf", color: "var(--hibisco)" }} onClick={() => acoes.excluir(r)}><Icon name="trash" size={15} /> Excluir</button>
      </div>
    </Modal>
  );
}

export function NovaReserva({ pre = {}, edit = null, ctx, onClose }) {
  const { sb, chales, reservas, loadReservas } = ctx;
  const toast = useToast();
  const ci0 = edit?.checkIn || pre.checkIn || today();
  const chale0 = edit?.chaleId && chales.some((x) => x.id === edit.chaleId) ? edit.chaleId : pre.chaleId || chales[0].id;
  const [f, setF] = useState(() => ({
    tipo: edit ? edit.status : "confirmada", chale: chale0, in: ci0, out: edit?.checkOut || addDays(ci0, 1),
    nome: edit?.nome ?? "", tel: edit?.telefone ?? "", obs: edit?.obs ?? "",
    total: edit ? moneyStr(edit.total) : "", entrada: edit && edit.entrada ? moneyStr(edit.entrada) : "",
  }));
  const [totalManual, setTotalManual] = useState(!!edit); // editando: mantém o valor já lançado até você pedir o da tabela
  const [guests, setGuests] = useState(() =>
    edit ? { adultos: Math.max(1, edit.adultos ?? edit.hospedes ?? 1), idades: (edit.criancas || []).slice(), pets: !!edit.pets } : guestsInicial(2)
  );
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const c = chales.find((x) => x.id === f.chale);
  const n = f.in && f.out ? nightsBetween(f.in, f.out) : 0;
  const bd = useMemo(() => (c && n > 0 ? priceBreakdown(c, f.in, f.out) : null), [c, n, f.in, f.out]);
  const total = totalManual ? f.total : bd ? moneyStr(bd.total) : "";
  const totalNum = parseMoney(total);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  // no painel o limite do chalé é só um aviso: dá para lançar mais gente (ex.: criança no mesmo quarto)
  const cap = c?.capacidade || 2;
  const kl = kidsLimit(c || { capacidade: 2 });
  const gv = guestsValor(guests);
  const acima = gv.hospedes > cap || gv.criancas.length > kl;
  const restanteNova = Math.max(0, (Number.isNaN(totalNum) ? 0 : totalNum) - (parseMoney(f.entrada) || 0));

  async function salvar(e) {
    e.preventDefault();
    const tipo = f.tipo;
    if (!f.in || !f.out || n < 1) return setErro("Informe entrada e saída (mínimo 1 noite).");
    if (tipo !== "bloqueio" && f.nome.trim().length < 2) return setErro("Informe o nome do hóspede.");
    const g = guestsValor(guests);
    if (tipo !== "bloqueio" && !g.completo) return setErro("Informe a idade de cada criança.");
    const tNum = tipo === "bloqueio" ? 0 : totalNum;
    const eNum = tipo === "bloqueio" ? 0 : parseMoney(f.entrada);
    if (Number.isNaN(tNum) || Number.isNaN(eNum)) return setErro("Confira os valores: use só números (ex.: 2400 ou 2.400,00).");
    if (tipo !== "bloqueio" && tNum <= 0 && !confirm("O valor total está R$ 0,00. Salvar assim mesmo?")) return;
    if (eNum > tNum + 0.001) return setErro("A entrada não pode ser maior que o valor total.");
    const conflict = tipo === "cancelada" ? null : findConflict(reservas, c.id, f.in, f.out, edit?.id);
    if (conflict) return setErro(`Período já ocupado por "${conflict.nome || "Bloqueio"}" (${dateBR(conflict.checkIn)} → ${dateBR(conflict.checkOut)}).`);
    setBusy(true);
    try {
      const dados = {
        chaleId: c.id, chaleNome: c.nome, checkIn: f.in, checkOut: f.out, noites: n, status: tipo,
        nome: tipo === "bloqueio" ? f.nome.trim() || "Bloqueio" : f.nome.trim(),
        telefone: f.tel.trim(),
        ...(tipo === "bloqueio" ? { hospedes: 0, adultos: 0, criancas: [], pets: false } : { hospedes: g.hospedes, adultos: g.adultos, criancas: g.criancas, pets: g.pets }),
        total: tNum, entrada: eNum, obs: f.obs.trim(),
      };
      if (edit) await DB.updateReserva(sb, edit, dados);
      else await DB.adminCreateReserva(sb, dados);
      toast(edit ? "Reserva atualizada!" : "Salvo!");
      loadReservas();
      onClose();
    } catch (ex) {
      console.error(ex);
      setErro("Não foi possível salvar: " + ex.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={edit ? "Editar reserva" : "Nova reserva"} wide>
      <form onSubmit={salvar} noValidate>
        {edit ? (
          <p style={{ marginBottom: 10 }}><span className={`st st-${edit.status}`}>{STATUS[edit.status] || edit.status}</span> <span className="hint">Para confirmar, cancelar ou reativar, use os botões dos Detalhes.</span></p>
        ) : (
          <div className="seg">
            {[["confirmada", "Reserva confirmada"], ["pendente", "Pendente"], ["bloqueio", "Bloqueio de datas"]].map(([v, l]) => (
              <label key={v}><input type="radio" name="tipo" value={v} checked={f.tipo === v} onChange={() => set({ tipo: v })} /><span>{l}</span></label>
            ))}
          </div>
        )}
        {erro && <div className="err">{erro}</div>}
        <div className="field">
          <label>Chalé</label>
          <select value={f.chale} onChange={(e) => set({ chale: e.target.value })}>
            {chales.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </div>
        <div className="mod-grid">
          <div className="field"><label>Entrada</label><input type="date" value={f.in} required onChange={(e) => set({ in: e.target.value, out: f.out <= e.target.value ? addDays(e.target.value, 1) : f.out })} /></div>
          <div className="field"><label>Saída</label><input type="date" value={f.out} required onChange={(e) => set({ out: e.target.value })} /></div>
        </div>
        {f.tipo === "bloqueio" ? (
          <div className="field"><label>Descrição <span className="hint">(opcional — ex.: Manutenção)</span></label><input maxLength={100} value={f.nome} onChange={(e) => set({ nome: e.target.value })} /></div>
        ) : (
          <div>
            <div className="field"><label>Nome do hóspede</label><input maxLength={100} value={f.nome} onChange={(e) => set({ nome: e.target.value })} /></div>
            <div className="mod-grid">
              <div className="field"><label>Telefone</label><input inputMode="tel" value={f.tel} onChange={(e) => set({ tel: maskPhone(e.target.value) })} /></div>
            </div>
            <div className="field">
              <label>Hóspedes</label>
              <GuestPicker value={guests} onChange={setGuests} max={20} maxKids={10} maxAge={17} limite={{ max: cap, kids: kl }} />
              {acima && <span className="warnline">⚠ Acima do limite do chalé ({cap} pessoas, até {kl} criança{kl === 1 ? "" : "s"}). Você pode salvar mesmo assim.</span>}
            </div>
            <div className="field">
              <label htmlFor="novoTotal">Valor total (R$)</label>
              <div className="pay-row">
                <input id="novoTotal" type="text" inputMode="decimal" value={total} placeholder="0,00" onChange={(e) => { setTotalManual(true); set({ total: e.target.value }); }} />
                {bd && totalManual && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTotalManual(false)}>Usar valor da tabela</button>}
              </div>
              <span className="hint">{bd ? `Pela tabela de preços: ${bd.groups.map((g) => `${g.noites} × ${brl(g.preco)}`).join(" + ")} = ${brl(bd.total)}` : ""}</span>
            </div>
            <div className="field">
              <label htmlFor="novaEntrada">Entrada recebida (R$) <span className="hint">(opcional)</span></label>
              <div className="pay-row">
                <input id="novaEntrada" type="text" inputMode="decimal" value={f.entrada} placeholder="0,00" onChange={(e) => set({ entrada: e.target.value })} />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ entrada: moneyStr(((Number.isNaN(totalNum) ? 0 : totalNum) * SITE.sinalPercent) / 100) })}>{SITE.sinalPercent}%</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ entrada: moneyStr(Number.isNaN(totalNum) ? 0 : totalNum) })}>Valor total</button>
              </div>
              <span className="hint">Restante a pagar: <b>{brl(restanteNova)}</b></span>
            </div>
          </div>
        )}
        <div className="field"><label>Observações</label><textarea maxLength={500} value={f.obs} onChange={(e) => set({ obs: e.target.value })} /></div>
        <button className="btn btn-sun" style={{ width: "100%" }} type="submit" disabled={busy}>{busy ? "Salvando…" : edit ? "Salvar alterações" : "Salvar"}</button>
      </form>
    </Modal>
  );
}
