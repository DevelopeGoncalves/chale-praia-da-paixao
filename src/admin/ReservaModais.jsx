import { useMemo, useState } from "react";
import * as DB from "../lib/db.js";
import { guestSummary, kidsLimit, maxAgeOf } from "../lib/guests.js";
import { addDays, brl, dateBR, findConflict, maskPhone, nightsBetween, priceBreakdown, today, waLink } from "../lib/utils.js";
import GuestPicker, { guestsInicial, guestsValor } from "../components/GuestPicker.jsx";
import Icon from "../components/Icon.jsx";
import Modal from "../components/Modal.jsx";
import { useToast } from "../components/Toast.jsx";
import { STATUS, valorDivergente, waMsg } from "./comum.js";

export function DetalheReserva({ r, ctx, onClose }) {
  const { acoes, chales } = ctx;
  const div = valorDivergente(r, chales);
  const row = (k, v) =>
    v || v === 0 ? (
      <>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </>
    ) : null;
  const criada = r.criadoEm ? new Date(r.criadoEm).toLocaleString("pt-BR") : "";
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
        {row("Confira", div !== null ? `⚠ Pela tabela de preços atual o total seria ${brl(div)}` : "")}
        {row("Telefone", r.telefone)}
        {row("E-mail", r.email)}
        {row("Observações", r.obs)}
        {row("Origem", r.origem === "admin" ? "Lançada no painel" : "Site")}
        {row("Criada em", criada)}
      </dl>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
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

export function NovaReserva({ pre = {}, ctx, onClose }) {
  const { sb, chales, reservas, loadReservas } = ctx;
  const toast = useToast();
  const ci0 = pre.checkIn || today();
  const [f, setF] = useState({ tipo: "confirmada", chale: pre.chaleId || chales[0].id, in: ci0, out: addDays(ci0, 1), nome: "", tel: "", obs: "", total: "" });
  const [totalManual, setTotalManual] = useState(false);
  const [guests, setGuests] = useState(() => guestsInicial(2));
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const c = chales.find((x) => x.id === f.chale);
  const n = f.in && f.out ? nightsBetween(f.in, f.out) : 0;
  const bd = useMemo(() => (c && n > 0 ? priceBreakdown(c, f.in, f.out) : null), [c, n, f.in, f.out]);
  const total = totalManual ? f.total : bd ? bd.total.toFixed(2) : "";
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  async function salvar(e) {
    e.preventDefault();
    const tipo = f.tipo;
    if (!f.in || !f.out || n < 1) return setErro("Informe entrada e saída (mínimo 1 noite).");
    if (tipo !== "bloqueio" && f.nome.trim().length < 2) return setErro("Informe o nome do hóspede.");
    const g = guestsValor(guests);
    if (tipo !== "bloqueio" && !g.completo) return setErro("Informe a idade de cada criança.");
    const conflict = findConflict(reservas, c.id, f.in, f.out);
    if (conflict) return setErro(`Período já ocupado por "${conflict.nome || "Bloqueio"}" (${dateBR(conflict.checkIn)} → ${dateBR(conflict.checkOut)}).`);
    setBusy(true);
    try {
      await DB.adminCreateReserva(sb, {
        chaleId: c.id, chaleNome: c.nome, checkIn: f.in, checkOut: f.out, noites: n, status: tipo,
        nome: tipo === "bloqueio" ? f.nome.trim() || "Bloqueio" : f.nome.trim(),
        telefone: f.tel.trim(),
        ...(tipo === "bloqueio" ? { hospedes: 0, adultos: 0, criancas: [], pets: false } : { hospedes: g.hospedes, adultos: g.adultos, criancas: g.criancas, pets: g.pets }),
        total: tipo === "bloqueio" ? 0 : Number(total) || 0, obs: f.obs.trim(),
      });
      toast("Salvo!");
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
    <Modal open onClose={onClose} title="Nova reserva" wide>
      <form onSubmit={salvar} noValidate>
        <div className="seg">
          {[["confirmada", "Reserva confirmada"], ["pendente", "Pendente"], ["bloqueio", "Bloqueio de datas"]].map(([v, l]) => (
            <label key={v}><input type="radio" name="tipo" value={v} checked={f.tipo === v} onChange={() => set({ tipo: v })} /><span>{l}</span></label>
          ))}
        </div>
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
              <GuestPicker value={guests} onChange={setGuests} max={c?.capacidade || 2} maxKids={kidsLimit(c || { capacidade: 2 })} maxAge={maxAgeOf(c)} />
            </div>
            <div className="field">
              <label>Valor total (R$)</label>
              <input type="number" min="0" step="0.01" value={total} onChange={(e) => { setTotalManual(true); set({ total: e.target.value }); }} />
              <span className="hint">{bd ? `${bd.groups.map((g) => `${g.noites} × ${brl(g.preco)}`).join(" + ")} = ${brl(bd.total)}` : ""}</span>
            </div>
          </div>
        )}
        <div className="field"><label>Observações</label><textarea maxLength={500} value={f.obs} onChange={(e) => set({ obs: e.target.value })} /></div>
        <button className="btn btn-sun" style={{ width: "100%" }} type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar"}</button>
      </form>
    </Modal>
  );
}
