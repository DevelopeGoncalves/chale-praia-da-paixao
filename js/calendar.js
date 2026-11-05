// Calendário de seleção de período (check-in / check-out) com datas ocupadas

import { MONTHS, WEEKDAYS, addDays, eachNight, icon, iso, parse, today } from "./utils.js";

export class RangeCalendar {
  /**
   * @param {HTMLElement} root
   * @param {{onChange?:(range:{checkIn:string|null,checkOut:string|null})=>void, busy?:Set<string>}} opts
   */
  constructor(root, { onChange = () => {}, busy = new Set() } = {}) {
    this.root = root;
    this.onChange = onChange;
    this.busy = busy;
    this.checkIn = null;
    this.checkOut = null;
    const t = new Date();
    this.view = new Date(t.getFullYear(), t.getMonth(), 1);
    root.addEventListener("click", (e) => this.#click(e));
    this.render();
  }

  setBusy(set) {
    this.busy = set;
    // se a seleção atual passou a conflitar, limpa
    if (this.checkIn && this.checkOut && !this.#free(this.checkIn, this.checkOut)) this.clear(false);
    this.render();
  }

  clear(notify = true) {
    this.checkIn = this.checkOut = null;
    this.render();
    if (notify) this.onChange(this.range);
  }

  get range() {
    return { checkIn: this.checkIn, checkOut: this.checkOut };
  }

  #free(a, b) {
    return eachNight(a, b).every((d) => !this.busy.has(d));
  }

  #validCheckout(d) {
    return this.checkIn && !this.checkOut && d > this.checkIn && this.#free(this.checkIn, d);
  }

  #click(e) {
    const nav = e.target.closest("[data-nav]");
    if (nav) {
      const n = Number(nav.dataset.nav);
      const next = new Date(this.view.getFullYear(), this.view.getMonth() + n, 1);
      const now = new Date();
      if (next >= new Date(now.getFullYear(), now.getMonth(), 1)) {
        this.view = next;
        this.render();
      }
      return;
    }
    const btn = e.target.closest("[data-date]");
    if (!btn || btn.disabled) return;
    const d = btn.dataset.date;
    if (this.#validCheckout(d)) this.checkOut = d;
    else {
      this.checkIn = d;
      this.checkOut = null;
    }
    this.render();
    this.onChange(this.range);
  }

  #month(y, m) {
    const first = new Date(y, m, 1);
    const days = new Date(y, m + 1, 0).getDate();
    const t = today();
    let cells = "";
    for (let i = 0; i < first.getDay(); i++) cells += `<span class="cal-empty"></span>`;
    for (let day = 1; day <= days; day++) {
      const d = iso(new Date(y, m, day));
      const past = d < t;
      const busy = this.busy.has(d);
      const okOut = this.#validCheckout(d);
      const disabled = past || (busy && !okOut);
      const cls = ["cal-day"];
      if (busy) cls.push("busy");
      if (d === t) cls.push("today");
      if (d === this.checkIn) cls.push("sel", "start");
      if (d === this.checkOut) cls.push("sel", "end");
      if (this.checkIn && this.checkOut && d > this.checkIn && d < this.checkOut) cls.push("mid");
      if (okOut) cls.push("ok-out");
      cells += `<button type="button" class="${cls.join(" ")}" data-date="${d}" ${disabled ? "disabled" : ""} aria-label="${day} de ${MONTHS[m]}">${day}</button>`;
    }
    return `<div class="cal-month"><div class="cal-title">${MONTHS[m]} ${y}</div>
      <div class="cal-week">${WEEKDAYS.map((w) => `<span>${w}</span>`).join("")}</div>
      <div class="cal-grid">${cells}</div></div>`;
  }

  render() {
    const y = this.view.getFullYear();
    const m = this.view.getMonth();
    const n = new Date(y, m + 1, 1);
    const now = new Date();
    const atMin = y === now.getFullYear() && m === now.getMonth();
    this.root.innerHTML = `
      <div class="cal">
        <button type="button" class="cal-nav prev" data-nav="-1" ${atMin ? "disabled" : ""} aria-label="Mês anterior">${icon("left")}</button>
        <button type="button" class="cal-nav next" data-nav="1" aria-label="Próximo mês">${icon("right")}</button>
        <div class="cal-months">${this.#month(y, m)}<div class="cal-second">${this.#month(n.getFullYear(), n.getMonth())}</div></div>
        <div class="cal-legend"><span><i class="lg sel"></i>Selecionado</span><span><i class="lg busy"></i>Ocupado</span></div>
      </div>`;
  }
}

export { addDays, parse };
