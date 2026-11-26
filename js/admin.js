import { DESTAQUES_PADRAO, SITE } from "./config.js";
import * as DB from "./db.js";
import { guestSummary, kidsLimit, maxAgeOf, mountGuests } from "./guests.js";
import { $, $$, CHALE_ICONS, MONTHS, WEEKDAYS, addDays, brl, dateBR, dateShort, esc, findConflict, icon, iso, maskPhone, nightsBetween, precoNoite, priceBreakdown, seasonsOf, today, toast, waLink } from "./utils.js";

const S = {
  user: null,
  usuarios: [],
  editSeason: null,
  chales: [],
  reservas: [],
  tab: "painel",
  month: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  filtro: { status: "todas", chale: "", q: "" },
  seen: null,
  unsub: null,
  started: false,
};
const STATUS = { pendente: "Pendente", confirmada: "Confirmada", cancelada: "Cancelada", bloqueio: "Bloqueio" };
const live = () => S.reservas.filter((r) => r.status !== "cancelada");
const byId = (id) => S.reservas.find((r) => r.id === id);
const chaleById = (id) => S.chales.find((c) => c.id === id);

// ======================================================= AUTH
$("#demoHint").hidden = !DB.isDemo;
$("#demoBar").hidden = !DB.isDemo;
$("#resetDemo").onclick = () => confirm("Restaurar os dados de exemplo? Isso apaga o que você criou na demonstração.") && DB.resetDemo();
$("#logoutBtn").innerHTML = `${icon("logout", 16)} Sair`;
$("#passBtn").innerHTML = `${icon("lock", 16)} Minha senha`;

// senha forte: 8+ caracteres, com letras e números
const senhaFraca = (s) => s.length < 8 || !/[a-zA-Z]/.test(s) || !/[0-9]/.test(s);
const SENHA_REGRA = "A senha precisa ter pelo menos 8 caracteres, com letras e números.";

// sai sozinho depois de 2 horas sem uso (protege computador/celular esquecido aberto)
let idleTimer;
const IDLE_MS = 2 * 60 * 60 * 1000;
function armIdle() {
  clearTimeout(idleTimer);
  if (S.user) idleTimer = setTimeout(() => { toast("Sessão encerrada por inatividade.", "warn"); DB.logout(); }, IDLE_MS);
}
["click", "keydown", "touchstart"].forEach((ev) => document.addEventListener(ev, armIdle, { passive: true }));

DB.onAuth((user, msg, type = "err") => {
  if (!user) {
    S.unsub?.();
    S.unsub = null;
    $("#appView").hidden = true;
    $("#loginView").hidden = false;
    if (msg) $("#loginMsg").innerHTML = `<div class="${type === "ok" ? "okmsg" : "err"}">${esc(msg)}</div>`;
    return;
  }
  S.user = user;
  armIdle();
  $("#loginView").hidden = true;
  $("#appView").hidden = false;
  $("#userEmail").textContent = user.email;
  start();
});

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#loginMsg").innerHTML = "";
  const btn = $("#lBtn");
  btn.disabled = true;
  try {
    await DB.login($("#lEmail").value.trim(), $("#lPass").value);
    if (DB.isDemo) location.reload();
  } catch (ex) {
    const code = String(ex.code || "");
    const msg = /too-many-requests/.test(code)
      ? "Muitas tentativas erradas. Por segurança, espere alguns minutos ou use \"Esqueci minha senha\"."
      : /invalid|wrong|user-not-found|credential|user-disabled/i.test(code + ex.message)
        ? "E-mail ou senha incorretos."
        : /network/.test(code)
          ? "Sem conexão. Verifique a internet e tente de novo."
          : "Não foi possível entrar agora. Tente de novo.";
    $("#loginMsg").innerHTML = `<div class="err">${esc(msg)}</div>`;
  } finally {
    btn.disabled = false;
  }
});
$("#logoutBtn").onclick = () => DB.logout();
$("#passBtn").onclick = () => {
  openModal(`${head("Trocar minha senha")}
    <form id="pwForm" novalidate>
      <div id="pwErr"></div>
      <div class="field"><label for="pwAtual">Senha atual</label><input id="pwAtual" type="password" autocomplete="current-password" /></div>
      <div class="field"><label for="pwNova">Nova senha</label><input id="pwNova" type="password" autocomplete="new-password" /><span class="hint">${SENHA_REGRA}</span></div>
      <div class="field"><label for="pwNova2">Repita a nova senha</label><input id="pwNova2" type="password" autocomplete="new-password" /></div>
      <button class="btn btn-sun" style="width:100%" type="submit">Salvar nova senha</button>
    </form>`);
  $("#pwForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = (m) => ($("#pwErr").innerHTML = `<div class="err">${esc(m)}</div>`);
    const atual = $("#pwAtual").value;
    const nova = $("#pwNova").value;
    if (!atual) return err("Digite a senha atual.");
    if (senhaFraca(nova)) return err(SENHA_REGRA);
    if (nova !== $("#pwNova2").value) return err("As duas senhas novas não são iguais.");
    if (nova === atual) return err("A nova senha precisa ser diferente da atual.");
    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await DB.changePassword(atual, nova);
      closeModal();
      toast("Senha alterada!");
    } catch (ex) {
      console.error(ex);
      const code = String(ex.code || "");
      err(/wrong|invalid|credential/.test(code) ? "Senha atual incorreta." : /too-many/.test(code) ? "Muitas tentativas. Espere alguns minutos." : /weak|password-does-not-meet/.test(code) ? SENHA_REGRA : "Não foi possível trocar a senha agora.");
    } finally {
      btn.disabled = false;
    }
  });
};
$("#forgotBtn").onclick = async () => {
  const email = $("#lEmail").value.trim();
  if (!email) return ($("#loginMsg").innerHTML = `<div class="err">Digite seu e-mail no campo acima e clique de novo em "Esqueci minha senha".</div>`);
  try {
    await DB.resetPassword(email);
    $("#loginMsg").innerHTML = `<div class="okmsg">Se esse e-mail tiver acesso, enviamos um link para criar uma nova senha. Veja também a caixa de spam.</div>`;
  } catch (ex) {
    $("#loginMsg").innerHTML = `<div class="err">${esc(/invalid-email/.test(ex.code) ? "E-mail inválido." : "Não foi possível enviar agora. Tente de novo em instantes.")}</div>`;
  }
};

// ======================================================= START
async function start() {
  if (S.started) return;
  S.started = true;
  buildShell();
  $('[data-tab="usuarios"]').hidden = false;
  loadUsuarios();
  try {
    S.chales = await DB.listChales();
  } catch (e) {
    console.error(e);
    toast("Erro ao carregar chalés. Verifique as regras do Firestore.", "err");
  }
  S.unsub = DB.subscribeReservas(
    (list) => {
      const pend = list.filter((r) => r.status === "pendente" && r.origem === "site");
      if (S.seen) {
        const novas = pend.filter((r) => !S.seen.has(r.id));
        if (novas.length) {
          toast(`Nova pré-reserva de ${novas[0].nome}!`, "warn");
        }
      }
      S.seen = new Set(list.map((r) => r.id));
      S.reservas = list;
      render();
    },
    (e) => {
      console.error(e);
      toast("Sem permissão para ler reservas. Confira as regras e o documento em 'admins'.", "err");
    }
  );
  render();
}

function buildShell() {
  const labels = { painel: ["grid", "Painel"], reservas: ["list", "Reservas"], calendario: ["calendar", "Calendário"], chales: ["home", "Chalés"], precos: ["star", "Preços"], usuarios: ["lock", "Usuários"] };
  $$("#tabs button").forEach((b) => (b.innerHTML = `${icon(labels[b.dataset.tab][0], 18)} ${labels[b.dataset.tab][1]} <span class="cnt" data-cnt="${b.dataset.tab}" hidden></span>`));
  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) setTab(b.dataset.tab);
  });

  // reservas: barra de ferramentas fixa (não perde o foco ao atualizar)
  $("#tab-reservas").innerHTML = `
    <div class="pg-head"><h2>Reservas</h2>
      <div class="tools">
        <input id="fQ" type="search" placeholder="Buscar nome ou telefone" />
        <select id="fStatus"><option value="todas">Todos os status</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
        <select id="fChale"><option value="">Todos os chalés</option></select>
        <button class="btn btn-sun btn-sm" data-act="new-res">${icon("plus", 16)} Nova reserva</button>
      </div></div>
    <div class="res-list" id="resList"></div>`;
  $("#fQ").oninput = (e) => { S.filtro.q = e.target.value; renderReservas(); };
  $("#fStatus").onchange = (e) => { S.filtro.status = e.target.value; renderReservas(); };
  $("#fChale").onchange = (e) => { S.filtro.chale = e.target.value; renderReservas(); };

  $(".adm-main").addEventListener("click", onAction);
  $("#modal").addEventListener("click", (e) => e.target.closest("[data-act]") && onAction(e));
  $("#modalBg").addEventListener("click", (e) => {
    if (e.target.id === "modalBg" || e.target.closest("[data-close]")) closeModal();
  });
  document.addEventListener("keydown", (e) => e.key === "Escape" && closeModal());
}

function setTab(t) {
  S.tab = t;
  $$("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  ["painel", "reservas", "calendario", "chales", "precos", "usuarios"].forEach((x) => ($(`#tab-${x}`).hidden = x !== t));
  render();
}

function render() {
  const pend = S.reservas.filter((r) => r.status === "pendente").length;
  const c = $('[data-cnt="reservas"]');
  c.hidden = !pend;
  c.textContent = pend;
  document.title = (pend ? `(${pend}) ` : "") + "Painel · Pousada Encanto do Sol";
  $("#fChale").innerHTML = `<option value="">Todos os chalés</option>` + S.chales.map((c) => `<option value="${esc(c.id)}" ${S.filtro.chale === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("");
  ({ painel: renderPainel, reservas: renderReservas, calendario: renderCal, chales: renderChales, precos: renderPrecos, usuarios: renderUsuarios })[S.tab]();
}

// ======================================================= PAINEL
function renderPainel() {
  const t = today();
  const in7 = addDays(t, 7);
  const mes = t.slice(0, 7);
  const pend = S.reservas.filter((r) => r.status === "pendente");
  const conf = S.reservas.filter((r) => r.status === "confirmada");
  const chegadas = conf.filter((r) => r.checkIn >= t && r.checkIn <= in7).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const hospedados = conf.filter((r) => r.checkIn <= t && t < r.checkOut);
  const receita = conf.filter((r) => r.checkIn.startsWith(mes)).reduce((s, r) => s + Number(r.total || 0), 0);
  const stat = (label, val, sub, color, act = "") => `<button class="stat" style="--c:${color}" ${act}><small>${label}</small><b>${val}</b><span>${sub}</span></button>`;

  $("#tab-painel").innerHTML = `
    <div class="pg-head"><h2>Visão geral</h2><div class="tools"><button class="btn btn-sun btn-sm" data-act="new-res">${icon("plus", 16)} Nova reserva</button></div></div>
    <div class="stats">
      ${stat("Aguardando confirmação", pend.length, "pré-reservas pendentes", "var(--coco)", 'data-act="goto-pend"')}
      ${stat("Chegadas em 7 dias", chegadas.length, "reservas confirmadas", "var(--mar)")}
      ${stat("Hospedados hoje", hospedados.length, `chalés ocupados · ${hospedados.reduce((s, r) => s + (r.hospedes || 0), 0)} hóspedes`, "var(--palmeira)")}
      ${stat("Receita do mês", brl(receita), "confirmadas com entrada no mês", "var(--telha)")}
    </div>
    <div class="grid2">
      <div class="box"><h3>Aguardando confirmação</h3>${pend.length ? pend.slice(0, 6).map((r) => miniRow(r, true)).join("") : `<p class="muted">Nenhuma pré-reserva pendente. 🌴</p>`}</div>
      <div class="box"><h3>Próximas chegadas</h3>${chegadas.length ? chegadas.slice(0, 6).map((r) => miniRow(r)).join("") : `<p class="muted">Nenhuma chegada nos próximos 7 dias.</p>`}</div>
    </div>`;
}

function miniRow(r, actions = false) {
  return `<div class="mini">
    <div><b>${esc(r.nome)}</b><small>${esc(r.chaleNome)} · ${dateShort(r.checkIn)} → ${dateShort(r.checkOut)} · ${brl(r.total)}</small></div>
    <div class="acts" style="display:flex;gap:6px">
      <button class="ib" title="Detalhes" data-act="detail" data-id="${esc(r.id)}">${icon("list", 17)}</button>
      ${actions ? `<button class="ib ok" title="Confirmar" data-act="confirm" data-id="${esc(r.id)}">${icon("check", 17)}</button><button class="ib no" title="Cancelar" data-act="cancel" data-id="${esc(r.id)}">${icon("x", 17)}</button>` : ""}
    </div></div>`;
}

// ======================================================= RESERVAS
function renderReservas() {
  const { status, chale, q } = S.filtro;
  const qq = q.trim().toLowerCase();
  const qd = q.replace(/\D/g, "");
  const list = S.reservas.filter(
    (r) =>
      (status === "todas" || r.status === status) &&
      (!chale || r.chaleId === chale) &&
      (!qq || r.nome.toLowerCase().includes(qq) || (qd && String(r.telefone).replace(/\D/g, "").includes(qd)))
  );
  $("#resList").innerHTML = list.length
    ? list.map(resCard).join("")
    : `<div class="empty">Nenhuma reserva encontrada.</div>`;
}

function waMsg(r) {
  const nome = (r.nome || "").split(" ")[0];
  const base = `Olá, ${nome}! Aqui é da ${SITE.nome}.`;
  const dados = `${r.chaleNome}, de ${dateBR(r.checkIn)} a ${dateBR(r.checkOut)} (${r.noites} noite${r.noites > 1 ? "s" : ""}), total ${brl(r.total)}`;
  if (r.status === "confirmada") return `${base} Sua reserva está *confirmada*! 🌴\n${dados}.\nCheck-in a partir das ${SITE.checkInHora} e check-out até as ${SITE.checkOutHora}. Mal podemos esperar por você!`;
  if (r.status === "cancelada") return `${base} Sua reserva (${dados}) foi cancelada. Qualquer dúvida, estamos à disposição.`;
  const sinal = brl((r.total * SITE.sinalPercent) / 100);
  return `${base} Recebemos sua pré-reserva:\n${dados}.\nPara confirmar, solicitamos um sinal de ${SITE.sinalPercent}% (${sinal}). Posso te passar os dados para o pagamento?`;
}

/** Valor pelas tabelas de preço atuais; só para pré-reservas do site ainda pendentes */
function valorDivergente(r) {
  const c = chaleById(r.chaleId);
  if (!c || r.status !== "pendente" || r.origem !== "site") return null;
  const calc = priceBreakdown(c, r.checkIn, r.checkOut).total;
  return Math.abs(calc - Number(r.total || 0)) > 0.5 ? calc : null;
}

function resCard(r) {
  const id = esc(r.id);
  const btn = (act, ic, title, cls = "") => `<button class="ib ${cls}" title="${title}" data-act="${act}" data-id="${id}">${icon(ic, 17)}</button>`;
  return `<article class="res s-${esc(r.status)}">
    <div><b>${esc(r.nome || "—")}</b><small>${esc(r.telefone || "")}</small><small>${esc(guestSummary(r))}</small></div>
    <div><b>${esc(r.chaleNome)}</b><small>${dateBR(r.checkIn)} → ${dateBR(r.checkOut)} · ${r.noites} noite${r.noites > 1 ? "s" : ""}</small></div>
    <div><b>${r.status === "bloqueio" ? "—" : brl(r.total)}</b>${valorDivergente(r) !== null ? `<small class="warnline">⚠ pela tabela seria ${brl(valorDivergente(r))}</small>` : ""}<span class="st st-${esc(r.status)}">${STATUS[r.status] || esc(r.status)}</span></div>
    <div class="acts">
      ${btn("detail", "list", "Detalhes")}
      ${r.telefone && r.status !== "bloqueio" ? `<a class="ib wa" title="WhatsApp" target="_blank" rel="noopener" href="${waLink(r.telefone, waMsg(r))}">${icon("chat", 17)}</a>` : ""}
      ${r.status === "pendente" ? btn("confirm", "check", "Confirmar", "ok") : ""}
      ${r.status === "cancelada" ? btn("reativar", "refresh", "Reativar como pendente") : ""}
      ${r.status === "pendente" || r.status === "confirmada" ? btn("cancel", "x", "Cancelar", "no") : ""}
      ${btn("delete", "trash", "Excluir", "no")}
    </div></article>`;
}

// ======================================================= CALENDÁRIO
function renderCal() {
  const y = S.month.getFullYear();
  const m = S.month.getMonth();
  const days = new Date(y, m + 1, 0).getDate();
  const nextFirst = iso(new Date(y, m + 1, 1));
  const t = today();
  const dates = Array.from({ length: days }, (_, i) => iso(new Date(y, m, i + 1)));
  const we = (d) => [0, 6].includes(new Date(d + "T12:00").getDay());
  const act = live();

  const head = dates
    .map((d) => `<th class="${we(d) ? "we" : ""} ${d === t ? "td-today" : ""}">${Number(d.slice(8))}<small>${WEEKDAYS[new Date(d + "T12:00").getDay()]}</small></th>`)
    .join("");

  const rows = S.chales
    .map((c) => {
      let cells = "";
      let i = 0;
      while (i < days) {
        const d = dates[i];
        const r = act.find((x) => x.chaleId === c.id && x.checkIn <= d && d < x.checkOut);
        if (r) {
          const end = r.checkOut < nextFirst ? r.checkOut : nextFirst;
          const span = nightsBetween(d, end);
          cells += `<td class="bar" colspan="${span}"><button class="b-${esc(r.status)}" data-act="detail" data-id="${esc(r.id)}" title="${esc(r.nome)} · ${dateBR(r.checkIn)} → ${dateBR(r.checkOut)}">${esc(r.nome || "Bloqueio")}</button></td>`;
          i += span;
        } else {
          cells += `<td class="free ${we(d) ? "we" : ""}" data-act="cell" data-chale="${esc(c.id)}" data-date="${d}" title="Nova reserva em ${dateBR(d)}"></td>`;
          i++;
        }
      }
      return `<tr><td class="name">${esc(c.nome)}</td>${cells}</tr>`;
    })
    .join("");

  $("#tab-calendario").innerHTML = `
    <div class="pg-head"><h2>Calendário</h2>
      <div class="tools">
        <button class="ib" data-act="cal-prev" aria-label="Mês anterior">${icon("left", 18)}</button>
        <b style="min-width:150px;text-align:center;font-family:var(--font-display);font-size:1.5rem">${MONTHS[m]} ${y}</b>
        <button class="ib" data-act="cal-next" aria-label="Próximo mês">${icon("right", 18)}</button>
        <button class="btn btn-ghost btn-sm" data-act="cal-today">Hoje</button>
        <button class="btn btn-sun btn-sm" data-act="new-res">${icon("plus", 16)} Nova reserva</button>
      </div></div>
    ${S.chales.length ? `<div class="gantt-wrap"><table class="gantt" style="min-width:${150 + days * 38}px"><thead><tr><th class="name">Chalé</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>
    <div class="legend"><span><i style="background:var(--palmeira)"></i>Confirmada</span><span><i style="background:var(--manga)"></i>Pendente</span><span><i style="background:#8a7a6e"></i>Bloqueio</span><span class="muted">Clique num dia livre para criar uma reserva ou bloqueio.</span></div>` : `<div class="empty">Cadastre seus chalés na aba "Chalés".</div>`}`;
}

// ======================================================= CHALÉS
function renderChales() {
  $("#tab-chales").innerHTML = `
    <div class="pg-head"><h2>Chalés</h2><div class="tools"><button class="btn btn-sun btn-sm" data-act="new-chale">${icon("plus", 16)} Novo chalé</button></div></div>
    <div class="ch-list">${
      S.chales.length
        ? S.chales
            .map(
              (c) => `<div class="ch ${c.ativo === false ? "off" : ""}">
      <div class="pic" ${c.fotos?.[0] ? `data-foto="${esc(c.fotos[0])}"` : ""}></div>
      <div class="in"><h3>${esc(c.nome)}</h3>
        <p class="muted">${c.capacidade} hóspedes (até ${kidsLimit(c)} criança${kidsLimit(c) === 1 ? "" : "s"}) · ${c.quartos} quarto(s) · <b>${brl(c.preco)}</b>/noite${seasonsOf(c).length ? ` · ${seasonsOf(c).length} temporada(s)` : ""}</p>
        ${c.ativo === false ? `<span class="st st-cancelada">Oculto no site</span>` : `<span class="st st-confirmada">Visível no site</span>`}
        <div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-ghost btn-sm" data-act="edit-chale" data-id="${esc(c.id)}">${icon("edit", 15)} Editar</button><button class="btn btn-sm" style="background:#ffd2cf;color:var(--hibisco)" data-act="del-chale" data-id="${esc(c.id)}">${icon("trash", 15)}</button></div>
      </div></div>`
            )
            .join("")
        : `<div class="empty">Nenhum chalé cadastrado ainda. Clique em "Novo chalé".</div>`
    }</div>`;
  DB.hydrateFotos($("#tab-chales"));
}

// ======================================================= USUÁRIOS (o master nunca aparece na lista)
async function loadUsuarios() {
  try {
    S.usuarios = await DB.listUsuarios();
  } catch (e) {
    console.error(e);
    toast("Erro ao carregar usuários. Publique as novas regras do Firestore (firestore.rules).", "err");
  }
  if (S.tab === "usuarios") renderUsuarios();
}

function renderUsuarios() {
  const box = $("#tab-usuarios");
  if (!$("#uForm")) {
    box.innerHTML = `
      <div class="pg-head"><h2>Usuários</h2></div>
      <div class="users-grid">
        <div class="box">
          <h3>Novo administrador</h3>
          <form id="uForm" novalidate>
            <div id="uErr"></div>
            <div class="field"><label for="uNome">Nome</label><input id="uNome" maxlength="80" autocomplete="off" /></div>
            <div class="field"><label for="uEmail">E-mail (login)</label><input id="uEmail" type="email" maxlength="120" autocomplete="off" /></div>
            <div class="field"><label for="uSenha">Senha inicial</label><input id="uSenha" type="text" minlength="8" maxlength="60" autocomplete="new-password" /><span class="hint">Mínimo 8 caracteres, com letras e números. Passe a senha para a pessoa; ela pode trocar depois em "Minha senha".</span></div>
            <button class="btn btn-sun" style="width:100%" id="uBtn" type="submit">${icon("plus", 16)} Criar administrador</button>
          </form>
        </div>
        <div class="box">
          <h3>Administradores</h3>
          <p class="muted" style="margin-bottom:8px">Administradores gerenciam reservas, calendário e chalés. Qualquer administrador pode criar outros.${S.user?.master ? " O seu usuário master não aparece para eles." : ""}</p>
          <div id="uList"></div>
        </div>
      </div>`;
    $("#uForm").addEventListener("submit", onCreateUsuario);
  }
  $("#uList").innerHTML = S.usuarios.length
    ? S.usuarios
        .map((u) => {
          const id = esc(u.id);
          const off = u.ativo === false;
          const eu = u.id === S.user?.uid || (u.email || "").toLowerCase() === (S.user?.email || "").toLowerCase();
          return `<div class="mini user-row ${off ? "off" : ""}">
        <div><b>${esc(u.nome || "(sem nome)")}</b><small>${esc(u.email || "e-mail não informado · " + u.id)}</small>
          <span class="st ${off ? "st-cancelada" : "st-confirmada"}" style="margin-top:4px">${off ? "Bloqueado" : "Ativo"}</span></div>
        <div style="display:flex;gap:6px">
          ${eu ? `<span class="muted" style="font-weight:700">Você</span>` : `${u.email ? `<button class="ib" title="Enviar link para nova senha" data-act="u-reset" data-id="${id}">${icon("mail", 17)}</button>` : ""}
          ${off ? `<button class="ib ok" title="Reativar acesso" data-act="u-on" data-id="${id}">${icon("check", 17)}</button>` : `<button class="ib" title="Bloquear acesso" data-act="u-off" data-id="${id}">${icon("lock", 17)}</button>`}
          <button class="ib no" title="Remover acesso" data-act="u-del" data-id="${id}">${icon("trash", 17)}</button>`}
        </div></div>`;
        })
        .join("")
    : `<p class="muted">Nenhum administrador ainda. Crie o primeiro ao lado.</p>`;
}

async function onCreateUsuario(e) {
  e.preventDefault();
  const err = (m) => ($("#uErr").innerHTML = m ? `<div class="err">${esc(m)}</div>` : "");
  err("");
  const nome = $("#uNome").value.trim();
  const email = $("#uEmail").value.trim();
  const senha = $("#uSenha").value;
  if (nome.length < 2) return err("Informe o nome.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("Informe um e-mail válido.");
  if (senhaFraca(senha)) return err(SENHA_REGRA);
  const btn = $("#uBtn");
  btn.disabled = true;
  try {
    await DB.createUsuario({ nome, email, senha });
    $("#uForm").reset();
    toast(`Administrador ${nome} criado!`);
    await loadUsuarios();
  } catch (ex) {
    console.error(ex);
    err(ex.message || "Não foi possível criar o usuário.");
  } finally {
    btn.disabled = false;
  }
}

async function usuarioAction(act, id) {
  const u = S.usuarios.find((x) => x.id === id);
  if (!u || u.id === S.user?.uid) return;
  const quem = u.nome || u.email;
  if (act === "u-reset") {
    await DB.resetPassword(u.email);
    return toast(`Link para nova senha enviado para ${u.email}.`);
  }
  if (act === "u-off") {
    if (!confirm(`Bloquear o acesso de ${quem} ao painel?`)) return;
    await DB.setUsuarioAtivo(u, false);
    toast("Acesso bloqueado.");
  }
  if (act === "u-on") {
    await DB.setUsuarioAtivo(u, true);
    toast("Acesso reativado.");
  }
  if (act === "u-del") {
    if (!confirm(`Remover ${quem} dos administradores? A pessoa perde o acesso ao painel.`)) return;
    await DB.deleteUsuario(u);
    toast("Usuário removido.");
  }
  await loadUsuarios();
}

// ======================================================= PREÇOS E TEMPORADAS
const novaId = () => "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Temporadas de todos os chalés, juntando a mesma temporada (mesmo id) */
function temporadasAgrupadas() {
  const m = new Map();
  S.chales.forEach((c) =>
    seasonsOf(c).forEach((t) => {
      const g = m.get(t.id) || { ...t, chales: [] };
      g.chales.push(c.id);
      m.set(t.id, g);
    })
  );
  return [...m.values()].sort((a, b) => a.inicio.localeCompare(b.inicio));
}

function renderPrecos() {
  const box = $("#tab-precos");
  if (!$("#pForm")) {
    box.innerHTML = `
      <div class="pg-head"><h2>Preços e temporadas</h2></div>
      <div class="users-grid">
        <div>
          <div class="box" style="margin-bottom:18px">
            <h3>Diária padrão</h3>
            <p class="muted" style="margin-bottom:10px">Valor da noite fora de temporada.</p>
            <div class="field"><label for="pPadrao">Valor por noite (R$)</label><input id="pPadrao" type="number" min="0" step="0.01" /></div>
            <button class="btn btn-sun btn-sm" type="button" data-act="p-default">Aplicar a todos os chalés</button>
          </div>
          <div class="box">
            <h3 id="pTitulo">Nova temporada</h3>
            <p class="muted" style="margin-bottom:10px">Nas datas da temporada, a noite usa o valor da temporada em vez da diária padrão.</p>
            <form id="pForm" novalidate>
              <div id="pErr"></div>
              <div class="field"><label for="pNome">Nome <span class="hint">(opcional)</span></label><input id="pNome" maxlength="60" placeholder="Ex.: Réveillon, Alta temporada" /></div>
              <div class="mod-grid">
                <div class="field"><label for="pDe">A partir de</label><input id="pDe" type="date" /></div>
                <div class="field"><label for="pAte">Até <span class="hint">(inclusive)</span></label><input id="pAte" type="date" /></div>
              </div>
              <div class="field"><label for="pValor">Valor por noite na temporada (R$)</label><input id="pValor" type="number" min="1" step="0.01" /></div>
              <div class="field"><label>Vale para</label><div id="pChales" class="checks"></div></div>
              <button class="btn btn-sun" style="width:100%" id="pBtn" type="submit">Salvar temporada</button>
              <button class="btn btn-ghost" style="width:100%;margin-top:8px" id="pCancel" type="button" data-act="p-cancel" hidden>Cancelar edição</button>
            </form>
          </div>
        </div>
        <div class="box"><h3>Temporadas cadastradas</h3><div id="pList"></div></div>
      </div>`;
    $("#pForm").addEventListener("submit", onSaveTemporada);
  }
  const key = S.chales.map((c) => c.id).join(",");
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    $("#pChales").innerHTML = S.chales.map((c) => `<label><input type="checkbox" value="${esc(c.id)}" checked /> ${esc(c.nome)}</label>`).join("");
  }
  if (!$("#pPadrao").value && S.chales.length) $("#pPadrao").value = S.chales[0].preco;

  const hoje = today();
  const lista = temporadasAgrupadas();
  $("#pList").innerHTML = lista.length
    ? lista
        .map((t) => {
          const fim = t.fim < hoje;
          const nomes = t.chales.length === S.chales.length ? "Todos os chalés" : t.chales.map((id) => chaleById(id)?.nome).filter(Boolean).join(", ");
          return `<div class="mini ${fim ? "off" : ""}">
        <div><b>${esc(t.nome || "Temporada")}</b>
          <small>${dateBR(t.inicio)} a ${dateBR(t.fim)} · <b>${brl(t.preco)}</b> por noite</small>
          <small>${esc(nomes)}</small>${fim ? `<span class="st st-cancelada" style="margin-top:4px">Encerrada</span>` : ""}</div>
        <div style="display:flex;gap:6px">
          <button class="ib" title="Editar" data-act="p-edit" data-id="${esc(t.id)}">${icon("edit", 17)}</button>
          <button class="ib no" title="Excluir" data-act="p-del" data-id="${esc(t.id)}">${icon("trash", 17)}</button>
        </div></div>`;
        })
        .join("")
    : `<p class="muted">Nenhuma temporada ainda. Todas as noites usam a diária padrão.</p>`;
}

function resetSeasonForm() {
  S.editSeason = null;
  $("#pForm").reset();
  $$("#pChales input").forEach((i) => (i.checked = true));
  $("#pTitulo").textContent = "Nova temporada";
  $("#pCancel").hidden = true;
  $("#pErr").innerHTML = "";
}

async function onSaveTemporada(e) {
  e.preventDefault();
  const err = (m) => ($("#pErr").innerHTML = m ? `<div class="err">${esc(m)}</div>` : "");
  err("");
  const inicio = $("#pDe").value;
  const fim = $("#pAte").value;
  const preco = Number($("#pValor").value);
  const ids = $$("#pChales input:checked").map((i) => i.value);
  if (!inicio || !fim) return err("Informe a data de início e a data final.");
  if (fim < inicio) return err("A data final precisa ser igual ou depois da data inicial.");
  if (!(preco > 0)) return err("Informe o valor da noite na temporada.");
  if (!ids.length) return err("Escolha pelo menos um chalé.");
  const id = S.editSeason || novaId();
  const nova = { id, nome: $("#pNome").value.trim(), inicio, fim, preco };
  for (const cid of ids) {
    const c = chaleById(cid);
    const bate = seasonsOf(c).find((t) => t.id !== id && inicio <= t.fim && t.inicio <= fim);
    if (bate) return err(`${c.nome} já tem a temporada "${bate.nome || "sem nome"}" (${dateBR(bate.inicio)} a ${dateBR(bate.fim)}) nesse período. Ajuste as datas ou edite a outra.`);
  }
  const btn = $("#pBtn");
  btn.disabled = true;
  try {
    for (const c of S.chales) {
      if (!ids.includes(c.id) && !seasonsOf(c).some((t) => t.id === id)) continue;
      const resto = seasonsOf(c).filter((t) => t.id !== id);
      await DB.saveChale({ ...c, temporadas: ids.includes(c.id) ? [...resto, nova] : resto });
    }
    S.chales = await DB.listChales();
    resetSeasonForm();
    toast("Temporada salva!");
    render();
  } catch (ex) {
    console.error(ex);
    err("Não foi possível salvar: " + ex.message);
  } finally {
    btn.disabled = false;
  }
}

async function precoAction(act, id) {
  if (act === "p-cancel") return resetSeasonForm();
  if (act === "p-edit") {
    const t = temporadasAgrupadas().find((x) => x.id === id);
    if (!t) return;
    S.editSeason = id;
    $("#pNome").value = t.nome || "";
    $("#pDe").value = t.inicio;
    $("#pAte").value = t.fim;
    $("#pValor").value = t.preco;
    $$("#pChales input").forEach((i) => (i.checked = t.chales.includes(i.value)));
    $("#pTitulo").textContent = "Editar temporada";
    $("#pCancel").hidden = false;
    $("#pForm").scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  if (act === "p-del") {
    const t = temporadasAgrupadas().find((x) => x.id === id);
    if (!t || !confirm(`Excluir a temporada "${t.nome || "sem nome"}" (${dateBR(t.inicio)} a ${dateBR(t.fim)})? Essas noites voltam à diária padrão.`)) return;
    for (const c of S.chales) if (seasonsOf(c).some((x) => x.id === id)) await DB.saveChale({ ...c, temporadas: seasonsOf(c).filter((x) => x.id !== id) });
    S.chales = await DB.listChales();
    if (S.editSeason === id) resetSeasonForm();
    toast("Temporada excluída.");
    return render();
  }
  if (act !== "p-cancel" && !S.chales.length) return toast("Cadastre ou aguarde carregar os chalés antes de mexer nos preços.", "warn");
  if (act === "p-default") {
    const v = Number($("#pPadrao").value);
    if (!(v > 0)) return toast("Informe o valor da diária padrão.", "err");
    if (!confirm(`Mudar a diária padrão de TODOS os chalés para ${brl(v)}?`)) return;
    for (const c of S.chales) await DB.saveChale({ ...c, preco: v });
    S.chales = await DB.listChales();
    toast("Diária padrão atualizada em todos os chalés.");
    render();
  }
}

// ======================================================= AÇÕES
async function onAction(e) {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const { act, id } = el.dataset;
  const r = id ? byId(id) : null;
  try {
    if (act.startsWith("u-")) return await usuarioAction(act, id);
    if (act.startsWith("p-")) return await precoAction(act, id);
    switch (act) {
      case "goto-pend": S.filtro.status = "pendente"; $("#fStatus").value = "pendente"; setTab("reservas"); break;
      case "detail": r && openDetail(r); break;
      case "confirm": await changeStatus(r, "confirmada"); break;
      case "cancel": if (confirm(`Cancelar a reserva de ${r.nome}? As datas serão liberadas no site.`)) await changeStatus(r, "cancelada"); break;
      case "reativar": await changeStatus(r, "pendente"); break;
      case "delete":
        if (confirm(`Excluir DEFINITIVAMENTE ${r.status === "bloqueio" ? "este bloqueio" : "a reserva de " + r.nome}?`)) {
          await DB.deleteReserva(r);
          toast("Excluída.");
          closeModal();
        }
        break;
      case "cal-prev": S.month = new Date(S.month.getFullYear(), S.month.getMonth() - 1, 1); renderCal(); break;
      case "cal-next": S.month = new Date(S.month.getFullYear(), S.month.getMonth() + 1, 1); renderCal(); break;
      case "cal-today": S.month = new Date(new Date().getFullYear(), new Date().getMonth(), 1); renderCal(); break;
      case "cell": openNewRes({ chaleId: el.dataset.chale, checkIn: el.dataset.date }); break;
      case "new-res": openNewRes(); break;
      case "new-chale": openChaleForm(); break;
      case "edit-chale": openChaleForm(chaleById(id)); break;
      case "del-chale":
        if (confirm("Excluir este chalé? As reservas existentes continuam no histórico.")) {
          const fotosDoChale = chaleById(id)?.fotos || [];
          await DB.deleteChale(id);
          await DB.deleteFotos(fotosDoChale);
          S.chales = await DB.listChales();
          render();
          toast("Chalé excluído.");
        }
        break;
    }
  } catch (ex) {
    console.error(ex);
    toast(ex.message || "Algo deu errado.", "err");
  }
}

async function changeStatus(r, status) {
  if (status !== "cancelada" && r.status === "cancelada") {
    const c = findConflict(S.reservas, r.chaleId, r.checkIn, r.checkOut, r.id);
    if (c) return toast(`Conflito: as datas já estão ocupadas (${c.nome}).`, "err");
  }
  await DB.setReservaStatus(r, status);
  toast(status === "confirmada" ? "Reserva confirmada! Avise o hóspede pelo WhatsApp." : status === "cancelada" ? "Reserva cancelada e datas liberadas." : "Reserva reativada.");
  closeModal();
}

// ======================================================= MODAIS
function openModal(html, wide = false) {
  $("#modal").className = "modal" + (wide ? " wide" : "");
  $("#modal").innerHTML = html;
  $("#modalBg").classList.add("open");
}
function closeModal() { $("#modalBg").classList.remove("open"); }
const head = (t) => `<div class="modal-head"><h3>${t}</h3><button class="x" data-close aria-label="Fechar">${icon("x")}</button></div>`;

function openDetail(r) {
  const row = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : "");
  const criada = r.criadoEm ? new Date(r.criadoEm).toLocaleString("pt-BR") : "";
  const id = esc(r.id);
  openModal(`${head(esc(r.nome || "Bloqueio"))}
    <span class="st st-${esc(r.status)}">${STATUS[r.status] || esc(r.status)}</span>
    <dl class="kv">
      ${row("Chalé", esc(r.chaleNome))}${row("Entrada", dateBR(r.checkIn))}${row("Saída", dateBR(r.checkOut))}${row("Noites", r.noites)}
      ${row("Hóspedes", r.hospedes || "")}${row("Composição", esc(guestSummary(r)))}${row("Total", r.status === "bloqueio" ? "" : brl(r.total))}${row("Confira", valorDivergente(r) !== null ? `⚠ Pela tabela de preços atual o total seria ${brl(valorDivergente(r))}` : "")}
      ${row("Telefone", esc(r.telefone))}${row("E-mail", esc(r.email))}${row("Observações", esc(r.obs))}
      ${row("Origem", r.origem === "admin" ? "Lançada no painel" : "Site")}${row("Criada em", esc(criada))}
    </dl>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      ${r.telefone && r.status !== "bloqueio" ? `<a class="btn btn-palm btn-sm" target="_blank" rel="noopener" href="${waLink(r.telefone, waMsg(r))}">${icon("chat", 16)} WhatsApp</a>` : ""}
      ${r.status === "pendente" ? `<button class="btn btn-sun btn-sm" data-act="confirm" data-id="${id}">${icon("check", 16)} Confirmar</button>` : ""}
      ${r.status === "cancelada" ? `<button class="btn btn-sun btn-sm" data-act="reativar" data-id="${id}">Reativar</button>` : ""}
      ${r.status === "pendente" || r.status === "confirmada" ? `<button class="btn btn-ghost btn-sm" data-act="cancel" data-id="${id}">Cancelar reserva</button>` : ""}
      <button class="btn btn-sm" style="background:#ffd2cf;color:var(--hibisco)" data-act="delete" data-id="${id}">${icon("trash", 15)} Excluir</button>
    </div>`);
}

function openNewRes({ chaleId, checkIn } = {}) {
  if (!S.chales.length) return toast("Cadastre um chalé primeiro.", "warn");
  const cid = chaleId || S.chales[0].id;
  const ci = checkIn || today();
  openModal(
    `${head("Nova reserva")}
    <form id="nrForm" novalidate>
      <div class="seg">
        <label><input type="radio" name="tipo" value="confirmada" checked /><span>Reserva confirmada</span></label>
        <label><input type="radio" name="tipo" value="pendente" /><span>Pendente</span></label>
        <label><input type="radio" name="tipo" value="bloqueio" /><span>Bloqueio de datas</span></label>
      </div>
      <div id="nrErr"></div>
      <div class="field"><label>Chalé</label><select name="chale">${S.chales.map((c) => `<option value="${esc(c.id)}" ${c.id === cid ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></div>
      <div class="mod-grid">
        <div class="field"><label>Entrada</label><input type="date" name="in" value="${ci}" required /></div>
        <div class="field"><label>Saída</label><input type="date" name="out" value="${addDays(ci, 1)}" required /></div>
      </div>
      <div id="nrGuest">
        <div class="field"><label>Nome do hóspede</label><input name="nome" maxlength="100" /></div>
        <div class="mod-grid">
          <div class="field"><label>Telefone</label><input name="tel" inputmode="tel" /></div>
        </div>
        <div class="field"><label>Hóspedes</label><div id="nrGuests"></div></div>
        <div class="field"><label>Valor total (R$)</label><input type="number" name="total" min="0" step="0.01" /><span class="hint" id="nrHint"></span></div>
      </div>
      <div class="field"><label>Observações</label><textarea name="obs" maxlength="500"></textarea></div>
      <button class="btn btn-sun" style="width:100%" type="submit">Salvar</button>
    </form>`,
    true
  );
  const f = $("#nrForm");
  let totalManual = false;
  let chaleAtual = null;
  const guests = mountGuests($("#nrGuests"), { max: chaleById(cid)?.capacidade || 2, maxKids: kidsLimit(chaleById(cid) || { capacidade: 2 }), maxAge: maxAgeOf(chaleById(cid)), adults: 2 });
  const upd = () => {
    const tipo = f.tipo.value;
    $("#nrGuest").hidden = tipo === "bloqueio";
    const c = chaleById(f.chale.value);
    if (c && c.id !== chaleAtual) {
      if (chaleAtual !== null) guests.setMax(c.capacidade, kidsLimit(c), maxAgeOf(c)); // só ao trocar de chalé (não perde o foco ao digitar)
      chaleAtual = c.id;
    }
    const n = f.in.value && f.out.value ? nightsBetween(f.in.value, f.out.value) : 0;
    const bd = c && n > 0 ? priceBreakdown(c, f.in.value, f.out.value) : null;
    if (!totalManual && bd) f.total.value = bd.total.toFixed(2);
    $("#nrHint").textContent = bd ? `${bd.groups.map((g) => `${g.noites} × ${brl(g.preco)}`).join(" + ")} = ${brl(bd.total)}` : "";
  };
  f.addEventListener("input", (e) => {
    if (e.target.name === "total") totalManual = true;
    if (e.target.name === "tel") e.target.value = maskPhone(e.target.value);
    upd();
  });
  f.in.addEventListener("change", () => { if (f.out.value <= f.in.value) f.out.value = addDays(f.in.value, 1); upd(); });
  upd();
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = (m) => ($("#nrErr").innerHTML = `<div class="err">${esc(m)}</div>`);
    const tipo = f.tipo.value;
    const c = chaleById(f.chale.value);
    const n = nightsBetween(f.in.value, f.out.value);
    if (!f.in.value || !f.out.value || n < 1) return err("Informe entrada e saída (mínimo 1 noite).");
    if (tipo !== "bloqueio" && f.nome.value.trim().length < 2) return err("Informe o nome do hóspede.");
    const g = guests.get();
    if (tipo !== "bloqueio" && !g.completo) return err("Informe a idade de cada criança.");
    const conflict = findConflict(S.reservas, c.id, f.in.value, f.out.value);
    if (conflict) return err(`Período já ocupado por "${conflict.nome || "Bloqueio"}" (${dateBR(conflict.checkIn)} → ${dateBR(conflict.checkOut)}).`);
    try {
      await DB.adminCreateReserva({
        chaleId: c.id, chaleNome: c.nome, checkIn: f.in.value, checkOut: f.out.value, noites: n, status: tipo,
        nome: tipo === "bloqueio" ? f.nome.value.trim() || "Bloqueio" : f.nome.value.trim(),
        telefone: f.tel?.value.trim() || "",
        ...(tipo === "bloqueio" ? { hospedes: 0, adultos: 0, criancas: [], pets: false } : { hospedes: g.hospedes, adultos: g.adultos, criancas: g.criancas, pets: g.pets }),
        total: tipo === "bloqueio" ? 0 : Number(f.total.value) || 0, obs: f.obs.value.trim(),
      });
      toast("Salvo!");
      closeModal();
    } catch (ex) {
      console.error(ex);
      err("Não foi possível salvar: " + ex.message);
    }
  });
}

function openChaleForm(c = {}) {
  openModal(
    `${head(c.id ? "Editar chalé" : "Novo chalé")}
    <form id="chForm" novalidate>
      <div id="chErr"></div>
      <div class="field"><label>Nome do chalé</label><input name="nome" value="${esc(c.nome || "")}" maxlength="80" required /></div>
      <div class="field"><label>Descrição</label><textarea name="descricao" maxlength="600">${esc(c.descricao || "")}</textarea></div>
      <div class="mod-grid">
        <div class="field"><label>Camas de casal</label><input type="number" name="camasCasal" min="0" max="10" value="${c.camasCasal || 0}" /></div>
        <div class="field"><label>Camas de solteiro</label><input type="number" name="camasSolteiro" min="0" max="20" value="${c.camasSolteiro || 0}" /><span class="hint">Ao mudar as camas, o máximo de pessoas é recalculado (casal = 2, solteiro = 1). Você pode ajustar depois.</span></div>
        <div class="field"><label>Máximo de pessoas</label><input type="number" name="capacidade" min="1" max="50" value="${c.capacidade || 2}" /><span class="hint">Adultos + crianças</span></div>
        <div class="field"><label>Máximo de crianças</label><input type="number" name="maxCriancas" min="0" max="49" value="${c.id ? kidsLimit(c) : 1}" /><span class="hint">Dentro do máximo de pessoas. Use 0 para não aceitar crianças.</span></div>
        <div class="field"><label>Criança vai até (anos)</label><input type="number" name="idadeCrianca" min="0" max="17" value="${maxAgeOf(c)}" /><span class="hint">Até essa idade conta como criança; a partir da seguinte conta como adulto.</span></div>
        <div class="field"><label>Quartos</label><input type="number" name="quartos" min="1" value="${c.quartos || 1}" /></div>
        <div class="field"><label>Diária padrão (R$)</label><input type="number" name="preco" min="0" step="0.01" value="${c.preco ?? ""}" /></div>
        <div class="field"><label>Ordem na lista</label><input type="number" name="ordem" min="1" value="${c.ordem || S.chales.length + 1}" /></div>
      </div>
      <div class="field"><label>Descrição curta das comodidades <span class="hint">(uma por linha — aparece nos chips do card do site)</span></label><textarea name="comodidades">${esc((c.comodidades || []).join("\n"))}</textarea></div>
      <div class="field"><label>Destaques com ícone <span class="hint">(aparecem no topo dos detalhes: ex. Wi-Fi grátis, 30 m², Café da manhã)</span></label>
        <div id="destEd" class="ed-list"></div>
        <button type="button" class="btn btn-ghost btn-sm" id="destAdd">${icon("plus", 15)} Adicionar destaque</button>
        <button type="button" class="btn btn-ghost btn-sm" id="destPadrao">Carregar lista padrão</button>
      </div>
      <div class="field"><label>Comodidades por categoria <span class="hint">(ex.: Banheiro, Entretenimento, Cozinha)</span></label>
        <div id="catEd" class="ed-list"></div>
        <button type="button" class="btn btn-ghost btn-sm" id="catAdd">${icon("plus", 15)} Adicionar categoria</button>
      </div>
      <label class="check-line"><input type="checkbox" name="aplicarTodos" /> Aplicar estes destaques e categorias também aos outros chalés</label>
      <div class="field"><label>Fotos <span class="hint">(a primeira é a capa)</span></label>
        <div class="fotos-ed" id="fotosEd"></div>
        <div class="fotos-add">
          <label class="btn btn-sun btn-sm">${icon("plus", 15)} Escolher fotos<input type="file" id="fotoFile" accept="image/*" multiple hidden /></label>
          <input id="fotoLink" type="url" placeholder="ou cole um link https://" />
          <button type="button" class="btn btn-ghost btn-sm" id="fotoLinkBtn">Adicionar link</button>
        </div>
        <span class="hint" id="fotoMsg"></span>
      </div>
      <label style="display:flex;gap:8px;align-items:center;font-weight:800;margin-bottom:14px"><input type="checkbox" name="ativo" ${c.ativo === false ? "" : "checked"} /> Visível no site</label>
      <button class="btn btn-sun" style="width:100%" type="submit">Salvar chalé</button>
    </form>`,
    true
  );
  const f = $("#chForm");
  // camas -> máximo de pessoas (casal = 2, solteiro = 1)
  const recalc = () => {
    const n = (Number(f.camasCasal.value) || 0) * 2 + (Number(f.camasSolteiro.value) || 0);
    if (n > 0) f.capacidade.value = n;
  };
  f.camasCasal.addEventListener("input", recalc);
  f.camasSolteiro.addEventListener("input", recalc);
  const original = [...(c.fotos || [])];

  // destaques com ícone e comodidades por categoria
  // chalé novo já vem com a lista padrão (config.js); chalé existente mantém o que tem
  const dest = (c.id ? c.destaques || [] : DESTAQUES_PADRAO).map((d) => ({ ...d }));
  const cats = (c.categorias || []).map((k) => ({ icone: k.icone || "", titulo: k.titulo || "", itens: [...(k.itens || [])] }));
  const iconSel = (attr, val) => `<select ${attr} aria-label="Ícone"><option value="">Ícone automático</option>${CHALE_ICONS.map(([id, nome]) => `<option value="${id}" ${val === id ? "selected" : ""}>${nome}</option>`).join("")}</select>`;
  const drawDest = () => {
    $("#destEd").innerHTML = dest.length
      ? dest.map((d, i) => `<div class="ed-row">${iconSel(`data-di="${i}"`, d.icone)}<input data-dt="${i}" value="${esc(d.texto || "")}" maxlength="80" placeholder="Ex.: Wi-Fi grátis" /><button type="button" class="ib no" data-drm="${i}" title="Remover">${icon("x", 15)}</button></div>`).join("")
      : `<p class="hint">Nenhum destaque ainda.</p>`;
  };
  const drawCats = () => {
    $("#catEd").innerHTML = cats.length
      ? cats.map((k, i) => `<div class="ed-cat"><div class="ed-row">${iconSel(`data-ci="${i}"`, k.icone)}<input data-ct="${i}" value="${esc(k.titulo)}" maxlength="60" placeholder="Nome da categoria (ex.: Banheiro)" /><button type="button" class="ib no" data-crm="${i}" title="Remover categoria">${icon("x", 15)}</button></div><textarea data-cl="${i}" placeholder="Um item por linha&#10;Chuveiro&#10;Toalhas&#10;Papel higiênico">${esc(k.itens.join("\n"))}</textarea></div>`).join("")
      : `<p class="hint">Nenhuma categoria ainda.</p>`;
  };
  drawDest();
  drawCats();
  $("#destAdd").addEventListener("click", () => { if (dest.length < 30) { dest.push({ icone: "", texto: "" }); drawDest(); } });
  $("#destPadrao").addEventListener("click", () => {
    if (dest.length && !confirm("Substituir os destaques atuais pela lista padrão?")) return;
    dest.splice(0, dest.length, ...DESTAQUES_PADRAO.map((d) => ({ ...d })));
    drawDest();
  });
  $("#catAdd").addEventListener("click", () => { if (cats.length < 12) { cats.push({ icone: "", titulo: "", itens: [] }); drawCats(); } });
  $("#destEd").addEventListener("input", (e) => { if (e.target.dataset.dt != null) dest[Number(e.target.dataset.dt)].texto = e.target.value; });
  $("#destEd").addEventListener("change", (e) => { if (e.target.dataset.di != null) dest[Number(e.target.dataset.di)].icone = e.target.value; });
  $("#destEd").addEventListener("click", (e) => { const b = e.target.closest("[data-drm]"); if (b) { dest.splice(Number(b.dataset.drm), 1); drawDest(); } });
  $("#catEd").addEventListener("input", (e) => {
    if (e.target.dataset.ct != null) cats[Number(e.target.dataset.ct)].titulo = e.target.value;
    if (e.target.dataset.cl != null) cats[Number(e.target.dataset.cl)].itens = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean);
  });
  $("#catEd").addEventListener("change", (e) => { if (e.target.dataset.ci != null) cats[Number(e.target.dataset.ci)].icone = e.target.value; });
  $("#catEd").addEventListener("click", (e) => { const b = e.target.closest("[data-crm]"); if (b) { cats.splice(Number(b.dataset.crm), 1); drawCats(); } });
  // cada item: { ref } (já salva) ou { data } (nova, ainda não enviada)
  const fotos = original.map((ref) => ({ ref }));
  const drawFotos = () => {
    $("#fotosEd").innerHTML = fotos.length
      ? fotos
          .map(
            (p, i) => `<div class="ft">
        <img ${p.data ? `src="${p.data}"` : `data-foto="${esc(p.ref)}"`} alt="Foto ${i + 1}" />
        ${i === 0 ? `<span class="cap">Capa</span>` : ""}
        <div class="fb">
          ${i > 0 ? `<button type="button" data-ft="cover" data-i="${i}" title="Usar como capa">${icon("star", 14)}</button><button type="button" data-ft="left" data-i="${i}" title="Mover para a esquerda">${icon("left", 14)}</button>` : ""}
          <button type="button" data-ft="del" data-i="${i}" title="Remover foto">${icon("x", 14)}</button>
        </div></div>`
          )
          .join("")
      : `<p class="muted" style="font-size:.85rem">Nenhuma foto ainda.</p>`;
    DB.hydrateFotos($("#fotosEd"));
  };
  drawFotos();
  $("#fotosEd").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ft]");
    if (!b) return;
    const i = Number(b.dataset.i);
    if (b.dataset.ft === "del") fotos.splice(i, 1);
    if (b.dataset.ft === "left") [fotos[i - 1], fotos[i]] = [fotos[i], fotos[i - 1]];
    if (b.dataset.ft === "cover") fotos.unshift(...fotos.splice(i, 1));
    drawFotos();
  });
  $("#fotoFile").addEventListener("change", async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    $("#fotoMsg").textContent = "Preparando fotos…";
    for (const file of files) {
      try {
        fotos.push({ data: await compressImage(file), mini: await compressImage(file, 640, 150000) });
        drawFotos();
      } catch (ex) {
        console.error(ex);
        toast(`Não foi possível usar "${file.name}". Tente outra imagem (JPG ou PNG).`, "err");
      }
    }
    $("#fotoMsg").textContent = "";
  });
  $("#fotoLinkBtn").addEventListener("click", () => {
    const u = $("#fotoLink").value.trim();
    if (!/^https:\/\//i.test(u)) return toast("O link precisa começar com https://", "err");
    fotos.push({ ref: u });
    $("#fotoLink").value = "";
    drawFotos();
  });
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const lines = (v) => v.split("\n").map((s) => s.trim()).filter(Boolean);
    if (f.nome.value.trim().length < 2) return ($("#chErr").innerHTML = `<div class="err">Informe o nome.</div>`);
    const btn = f.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const novas = fotos.filter((p) => p.data).length;
      let feitas = 0;
      for (const p of fotos) {
        if (!p.data) continue;
        btn.textContent = `Enviando fotos… ${++feitas}/${novas}`;
        p.ref = await DB.uploadFoto(p.data, p.mini);
        delete p.data;
        delete p.mini;
      }
      btn.textContent = "Salvando…";
      const refs = fotos.map((p) => p.ref);
      const salvoId = await DB.saveChale({
        id: c.id, destaques: dest, categorias: cats, nome: f.nome.value.trim(), descricao: f.descricao.value.trim(), capacidade: f.capacidade.value, maxCriancas: f.maxCriancas.value, idadeCrianca: f.idadeCrianca.value, camasCasal: f.camasCasal.value, camasSolteiro: f.camasSolteiro.value, quartos: f.quartos.value,
        preco: f.preco.value, temporadas: c.temporadas, ordem: f.ordem.value, comodidades: lines(f.comodidades.value), fotos: refs, ativo: f.ativo.checked,
      });
      await DB.deleteFotos(original.filter((r) => !refs.includes(r)));
      if (f.aplicarTodos.checked) {
        btn.textContent = "Aplicando aos outros chalés…";
        for (const o of S.chales) if (o.id !== salvoId) await DB.saveChale({ ...o, destaques: dest, categorias: cats });
      }
      S.chales = await DB.listChales();
      render();
      closeModal();
      toast("Chalé salvo!");
    } catch (ex) {
      console.error(ex);
      $("#chErr").innerHTML = `<div class="err">Erro ao salvar: ${esc(ex.message)}</div>`;
      $("#chErr").scrollIntoView({ block: "nearest" });
    } finally {
      btn.disabled = false;
      btn.textContent = "Salvar chalé";
    }
  });
}

/** Reduz a foto (máx. 1600px, JPEG) para caber no banco: cada foto fica com no máximo ~700 KB */
async function compressImage(file, max = 1600, limit = 700000) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error("imagem inválida"));
      i.src = url;
    });
    let scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    let q = 0.82;
    const cv = document.createElement("canvas");
    for (let k = 0; k < 12; k++) {
      cv.width = Math.max(1, Math.round(img.naturalWidth * scale));
      cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const out = cv.toDataURL("image/jpeg", q);
      if (out.length <= limit) return out;
      if (q > 0.6) q -= 0.1;
      else scale *= 0.8;
    }
    throw new Error("imagem grande demais");
  } finally {
    URL.revokeObjectURL(url);
  }
}
