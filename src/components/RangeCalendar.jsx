// Calendário de seleção de período (check-in / check-out) com datas ocupadas
import { useState } from "react";
import { MONTHS, WEEKDAYS, eachNight, iso, today } from "../lib/utils.js";
import Icon from "./Icon.jsx";

/**
 * value = { checkIn, checkOut }  ·  busy = Set("AAAA-MM-DD") de noites ocupadas
 * onChange({ checkIn, checkOut })
 */
export default function RangeCalendar({ value, busy, onChange }) {
  const agora = new Date();
  const [view, setView] = useState(() => new Date(agora.getFullYear(), agora.getMonth(), 1));
  const { checkIn, checkOut } = value;
  const free = (a, b) => eachNight(a, b).every((d) => !busy.has(d));
  const validCheckout = (d) => checkIn && !checkOut && d > checkIn && free(checkIn, d);

  const click = (d) => {
    if (validCheckout(d)) onChange({ checkIn, checkOut: d });
    else onChange({ checkIn: d, checkOut: null });
  };

  const nav = (n) => {
    const next = new Date(view.getFullYear(), view.getMonth() + n, 1);
    if (next >= new Date(agora.getFullYear(), agora.getMonth(), 1)) setView(next);
  };

  const month = (y, m) => {
    const first = new Date(y, m, 1);
    const days = new Date(y, m + 1, 0).getDate();
    const t = today();
    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push(<span key={"e" + i} className="cal-empty" />);
    for (let day = 1; day <= days; day++) {
      const d = iso(new Date(y, m, day));
      const past = d < t;
      const isBusy = busy.has(d);
      const okOut = validCheckout(d);
      const cls = ["cal-day"];
      if (isBusy) cls.push("busy");
      if (d === t) cls.push("today");
      if (d === checkIn) cls.push("sel", "start");
      if (d === checkOut) cls.push("sel", "end");
      if (checkIn && checkOut && d > checkIn && d < checkOut) cls.push("mid");
      if (okOut) cls.push("ok-out");
      cells.push(
        <button key={d} type="button" className={cls.join(" ")} disabled={past || (isBusy && !okOut)} aria-label={`${day} de ${MONTHS[m]}`} onClick={() => click(d)}>
          {day}
        </button>
      );
    }
    return (
      <div className="cal-month">
        <div className="cal-title">
          {MONTHS[m]} {y}
        </div>
        <div className="cal-week">
          {WEEKDAYS.map((w, i) => (
            <span key={i}>{w}</span>
          ))}
        </div>
        <div className="cal-grid">{cells}</div>
      </div>
    );
  };

  const y = view.getFullYear();
  const m = view.getMonth();
  const n = new Date(y, m + 1, 1);
  const atMin = y === agora.getFullYear() && m === agora.getMonth();
  return (
    <div className="cal">
      <button type="button" className="cal-nav prev" disabled={atMin} aria-label="Mês anterior" onClick={() => nav(-1)}>
        <Icon name="left" />
      </button>
      <button type="button" className="cal-nav next" aria-label="Próximo mês" onClick={() => nav(1)}>
        <Icon name="right" />
      </button>
      <div className="cal-months">
        {month(y, m)}
        <div className="cal-second">{month(n.getFullYear(), n.getMonth())}</div>
      </div>
      <div className="cal-legend">
        <span>
          <i className="lg sel" />
          Selecionado
        </span>
        <span>
          <i className="lg busy" />
          Ocupado
        </span>
      </div>
    </div>
  );
}
