import { useState } from "react";
import { guestSummary } from "../lib/guests.js";
import { MONTHS, WEEKDAYS, addDays, brl, dateBR, dateShort, iso, nightsBetween, today, waLink } from "../lib/utils.js";
import Icon from "../components/Icon.jsx";
import { pagamentoTexto, restanteDe, STATUS, valorDivergente, waMsg } from "./comum.js";
import PushBox from "./PushBox.jsx";

const IB = ({ ic, title, cls = "", onClick }) => (
  <button className={"ib " + cls} title={title} aria-label={title} onClick={onClick}>
    <Icon name={ic} size={17} />
  </button>
);

// ======================================================================= PAINEL
function MiniRow({ r, ctx, actions = false }) {
  const { acoes } = ctx;
  return (
    <div className="mini">
      <div>
        <b>{r.nome}</b>
        <small>{r.chaleNome} · {dateShort(r.checkIn)} → {dateShort(r.checkOut)} · {brl(r.total)}</small>
      </div>
      <div className="acts" style={{ display: "flex", gap: 6 }}>
        <IB ic="list" title="Detalhes" onClick={() => acoes.detalhe(r)} />
        {actions && (
          <>
            <IB ic="check" title="Confirmar" cls="ok" onClick={() => acoes.status(r, "confirmada")} />
            <IB ic="x" title="Cancelar" cls="no" onClick={() => acoes.cancelar(r)} />
          </>
        )}
      </div>
    </div>
  );
}

export function Painel({ ctx }) {
  const { reservas, acoes, setFiltro, irPara } = ctx;
  const t = today();
  const in7 = addDays(t, 7);
  const mes = t.slice(0, 7);
  const pend = reservas.filter((r) => r.status === "pendente");
  const conf = reservas.filter((r) => r.status === "confirmada");
  const chegadas = conf.filter((r) => r.checkIn >= t && r.checkIn <= in7).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const hospedados = conf.filter((r) => r.checkIn <= t && t < r.checkOut);
  const receita = conf.filter((r) => r.checkIn.startsWith(mes)).reduce((s, r) => s + Number(r.total || 0), 0);
  const Stat = ({ label, val, sub, color, onClick }) => (
    <button className="stat" style={{ "--c": color }} onClick={onClick}>
      <small>{label}</small>
      <b>{val}</b>
      <span>{sub}</span>
    </button>
  );
  return (
    <>
      <div className="pg-head">
        <h2>Visão geral</h2>
        <div className="tools"><button className="btn btn-sun btn-sm" onClick={() => acoes.nova()}><Icon name="plus" size={16} /> Nova reserva</button></div>
      </div>
      <PushBox compacto />
      <div className="stats">
        <Stat label="Aguardando confirmação" val={pend.length} sub="pré-reservas pendentes" color="var(--coco)" onClick={() => { setFiltro((f) => ({ ...f, status: "pendente" })); irPara("reservas"); }} />
        <Stat label="Chegadas em 7 dias" val={chegadas.length} sub="reservas confirmadas" color="var(--mar)" />
        <Stat label="Hospedados hoje" val={hospedados.length} sub={`chalés ocupados · ${hospedados.reduce((s, r) => s + (r.hospedes || 0), 0)} hóspedes`} color="var(--palmeira)" />
        <Stat label="Receita do mês" val={brl(receita)} sub="confirmadas com entrada no mês" color="var(--telha)" />
      </div>
      <div className="grid2">
        <div className="box">
          <h3>Aguardando confirmação</h3>
          {pend.length ? pend.slice(0, 6).map((r) => <MiniRow key={r.id} r={r} ctx={ctx} actions />) : <p className="muted">Nenhuma pré-reserva pendente. 🌴</p>}
        </div>
        <div className="box">
          <h3>Próximas chegadas</h3>
          {chegadas.length ? chegadas.slice(0, 6).map((r) => <MiniRow key={r.id} r={r} ctx={ctx} />) : <p className="muted">Nenhuma chegada nos próximos 7 dias.</p>}
        </div>
      </div>
    </>
  );
}

// ======================================================================= RESERVAS
function ResCard({ r, ctx }) {
  const { acoes, chales } = ctx;
  const div = valorDivergente(r, chales);
  return (
    <article className={`res s-${r.status}`}>
      <div><b>{r.nome || "—"}</b><small>{r.telefone}</small><small>{guestSummary(r)}</small></div>
      <div><b>{r.chaleNome}</b><small>{dateBR(r.checkIn)} → {dateBR(r.checkOut)} · {r.noites} noite{r.noites > 1 ? "s" : ""}</small></div>
      <div>
        <b>{r.status === "bloqueio" ? "—" : brl(r.total)}</b>
        {(r.status === "pendente" || r.status === "confirmada") && !(Number(r.total) > 0) && <small className="warnline">⚠ valor zerado — toque em Editar</small>}
        {pagamentoTexto(r) && <small className={restanteDe(r) === 0 ? "okline" : "payline"}>{pagamentoTexto(r)}</small>}
        {div !== null && <small className="warnline">⚠ pela tabela seria {brl(div)}</small>}
        <span className={`st st-${r.status}`}>{STATUS[r.status] || r.status}</span>
      </div>
      <div className="acts">
        <IB ic="list" title="Detalhes" onClick={() => acoes.detalhe(r)} />
        <IB ic="edit" title="Editar" onClick={() => acoes.editar(r)} />
        {r.telefone && r.status !== "bloqueio" && (
          <a className="ib wa" title="WhatsApp" aria-label="WhatsApp" target="_blank" rel="noopener" href={waLink(r.telefone, waMsg(r))}><Icon name="chat" size={17} /></a>
        )}
        {r.status === "pendente" && <IB ic="check" title="Confirmar" cls="ok" onClick={() => acoes.status(r, "confirmada")} />}
        {r.status === "cancelada" && <IB ic="refresh" title="Reativar como pendente" onClick={() => acoes.status(r, "pendente")} />}
        {(r.status === "pendente" || r.status === "confirmada") && <IB ic="x" title="Cancelar" cls="no" onClick={() => acoes.cancelar(r)} />}
        <IB ic="trash" title="Excluir" cls="no" onClick={() => acoes.excluir(r)} />
      </div>
    </article>
  );
}

export function Reservas({ ctx }) {
  const { reservas, chales, filtro, setFiltro, acoes } = ctx;
  const { status, chale, q } = filtro;
  const qq = q.trim().toLowerCase();
  const qd = q.replace(/\D/g, "");
  const list = reservas.filter(
    (r) =>
      (status === "todas" || r.status === status) &&
      (!chale || r.chaleId === chale) &&
      (!qq || (r.nome || "").toLowerCase().includes(qq) || (qd && String(r.telefone).replace(/\D/g, "").includes(qd)))
  );
  return (
    <>
      <div className="pg-head">
        <h2>Reservas</h2>
        <div className="tools">
          <input type="search" placeholder="Buscar nome ou telefone" value={q} onChange={(e) => setFiltro({ ...filtro, q: e.target.value })} />
          <select value={status} onChange={(e) => setFiltro({ ...filtro, status: e.target.value })}>
            <option value="todas">Todos os status</option>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select value={chale} onChange={(e) => setFiltro({ ...filtro, chale: e.target.value })}>
            <option value="">Todos os chalés</option>
            {chales.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          <button className="btn btn-sun btn-sm" onClick={() => acoes.nova()}><Icon name="plus" size={16} /> Nova reserva</button>
        </div>
      </div>
      <div className="res-list">
        {list.length ? list.map((r) => <ResCard key={r.id} r={r} ctx={ctx} />) : <div className="empty">Nenhuma reserva encontrada.</div>}
      </div>
    </>
  );
}

// ======================================================================= CALENDÁRIO (linhas = chalés)
export function Calendario({ ctx }) {
  const { reservas, chales, acoes } = ctx;
  const agora = new Date();
  const [month, setMonth] = useState(() => new Date(agora.getFullYear(), agora.getMonth(), 1));
  const y = month.getFullYear();
  const m = month.getMonth();
  const days = new Date(y, m + 1, 0).getDate();
  const nextFirst = iso(new Date(y, m + 1, 1));
  const t = today();
  const dates = Array.from({ length: days }, (_, i) => iso(new Date(y, m, i + 1)));
  const dow = (d) => new Date(d + "T12:00").getDay();
  const we = (d) => [0, 6].includes(dow(d));
  const act = reservas.filter((r) => r.status !== "cancelada");

  const linha = (c) => {
    const cells = [];
    let i = 0;
    while (i < days) {
      const d = dates[i];
      const r = act.find((x) => x.chaleId === c.id && x.checkIn <= d && d < x.checkOut);
      if (r) {
        const end = r.checkOut < nextFirst ? r.checkOut : nextFirst;
        const span = nightsBetween(d, end);
        cells.push(
          <td key={d} className="bar" colSpan={span}>
            <button className={`b-${r.status}`} title={`${r.nome} · ${dateBR(r.checkIn)} → ${dateBR(r.checkOut)}`} onClick={() => acoes.detalhe(r)}>{r.nome || "Bloqueio"}</button>
          </td>
        );
        i += span;
      } else {
        cells.push(<td key={d} className={`free ${we(d) ? "we" : ""}`} title={`Nova reserva em ${dateBR(d)}`} onClick={() => acoes.nova({ chaleId: c.id, checkIn: d })} />);
        i++;
      }
    }
    return (
      <tr key={c.id}>
        <td className="name">{c.nome}</td>
        {cells}
      </tr>
    );
  };

  return (
    <>
      <div className="pg-head">
        <h2>Calendário</h2>
        <div className="tools">
          <IB ic="left" title="Mês anterior" onClick={() => setMonth(new Date(y, m - 1, 1))} />
          <b style={{ minWidth: 150, textAlign: "center", fontFamily: "var(--font-display)", fontSize: "1.5rem" }}>{MONTHS[m]} {y}</b>
          <IB ic="right" title="Próximo mês" onClick={() => setMonth(new Date(y, m + 1, 1))} />
          <button className="btn btn-ghost btn-sm" onClick={() => setMonth(new Date(agora.getFullYear(), agora.getMonth(), 1))}>Hoje</button>
          <button className="btn btn-sun btn-sm" onClick={() => acoes.nova()}><Icon name="plus" size={16} /> Nova reserva</button>
        </div>
      </div>
      {chales.length ? (
        <>
          <div className="gantt-wrap">
            <table className="gantt" style={{ minWidth: 150 + days * 38 }}>
              <thead>
                <tr>
                  <th className="name">Chalé</th>
                  {dates.map((d) => (
                    <th key={d} className={`${we(d) ? "we" : ""} ${d === t ? "td-today" : ""}`}>{Number(d.slice(8))}<small>{WEEKDAYS[dow(d)]}</small></th>
                  ))}
                </tr>
              </thead>
              <tbody>{chales.map(linha)}</tbody>
            </table>
          </div>
          <div className="legend">
            <span><i style={{ background: "var(--palmeira)" }} />Confirmada</span>
            <span><i style={{ background: "var(--manga)" }} />Pendente</span>
            <span><i style={{ background: "#8a7a6e" }} />Bloqueio</span>
            <span className="muted">Clique num dia livre para criar uma reserva ou bloqueio.</span>
          </div>
        </>
      ) : (
        <div className="empty">Cadastre seus chalés na aba "Chalés".</div>
      )}
    </>
  );
}
