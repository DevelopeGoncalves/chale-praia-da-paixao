import { SITE, firebaseConfig } from "./config.js";
import { RangeCalendar } from "./calendar.js";
import { guestSummary, kidsLimit, maxAgeOf, mountGuests } from "./guests.js";
import { $, $$, addDays, brl, busyNights, dateBR, camasTexto, esc, guessIcon, icon, maskPhone, minPreco, nightsBetween, priceBreakdown, seasonsOf, today, waLink } from "./utils.js";

// A conexão com o Firebase (db.js) carrega à parte: se demorar ou for bloqueada na rede da pessoa,
// o resto do site (menu, fotos, contato, mapa) continua funcionando e a lista mostra erro + "Tentar de novo".
const isDemo = !firebaseConfig.apiKey;
const dbReady = import("./db.js");
dbReady.catch(() => {});
const comTempo = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("tempo esgotado")), ms))]);
const hydrateFotos = (el) => dbReady.then((m) => m.hydrateFotos(el)).catch(() => {});

const state = { chales: [], ocup: [], chale: null };
let cal;

// ---------- elementos estáticos ----------
$$("[data-ic]").forEach((el) => (el.innerHTML = icon(el.dataset.ic, Number(el.dataset.s) || 22)));
$("#year").textContent = new Date().getFullYear();
$("#fab").innerHTML = icon("chat", 28);
$("#fab").href = waLink(SITE.whatsapp, "Olá! Vim pelo site da Pousada Encanto do Sol e gostaria de informações.");
$("#heroBadges").innerHTML = `
  <span class="chip">${icon("clock", 16)} Check-in ${esc(SITE.checkInHora)}</span>
  <span class="chip">${icon("clock", 16)} Check-out ${esc(SITE.checkOutHora)}</span>
  <span class="chip">${icon("shield", 16)} Reserva segura</span>`;
$("#timesNote").innerHTML = `${icon("clock", 16)} <span>Entrada a partir das ${esc(SITE.checkInHora)} · saída até as ${esc(SITE.checkOutHora)}.</span>`;
$("#sinalNote").innerHTML = `${icon("shield", 16)} <span>Isto é uma <b>pré-reserva</b>: nenhum pagamento é feito agora. Entraremos em contato pelo WhatsApp para combinar o sinal de ${SITE.sinalPercent}% e confirmar.</span>`;

const temMapa = Number.isFinite(SITE.latitude) && Number.isFinite(SITE.longitude);
const coord = `${SITE.latitude},${SITE.longitude}`;
const mapaLink = `https://www.google.com/maps/search/?api=1&query=${coord}`;
const rotaLink = `https://www.google.com/maps/dir/?api=1&destination=${coord}`;
const info = [];
info.push(
  temMapa
    ? `<a href="${mapaLink}" target="_blank" rel="noopener"><span class="ic">${icon("pin")}</span><span><small>Endereço · abrir no mapa</small><b>${esc(SITE.endereco)}</b></span></a>`
    : `<div><span class="ic">${icon("pin")}</span><span><small>Endereço</small><b>${esc(SITE.endereco)}</b></span></div>`
);
info.push(`<a href="${waLink(SITE.whatsapp)}" target="_blank" rel="noopener"><span class="ic">${icon("chat")}</span><span><small>WhatsApp</small><b>${esc(fmtWa(SITE.whatsapp))}</b></span></a>`);
if (SITE.email) info.push(`<a href="mailto:${esc(SITE.email)}"><span class="ic">${icon("mail")}</span><span><small>E-mail</small><b>${esc(SITE.email)}</b></span></a>`);
if (SITE.instagram) info.push(`<a href="https://instagram.com/${esc(SITE.instagram)}" target="_blank" rel="noopener"><span class="ic">${icon("instagram")}</span><span><small>Instagram</small><b>@${esc(SITE.instagram)}</b></span></a>`);
$("#infoList").innerHTML = info.join("");
$("#mapBox").innerHTML = temMapa
  ? `<iframe src="https://www.google.com/maps?q=${coord}&z=16&hl=pt-BR&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Localização da ${esc(SITE.nome)} no mapa"></iframe>
     <a class="map-go btn btn-sun btn-sm" href="${rotaLink}" target="_blank" rel="noopener">${icon("pin", 16)} Como chegar</a>`
  : `<div class="ph">${icon("pin", 40)}<br />Pé na areia da Praia da Paixão</div>`;

function fmtWa(n) {
  const d = String(n).replace(/\D/g, "");
  return d.length >= 12 ? `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, -4)}-${d.slice(-4)}` : n;
}

$("#menuBtn").addEventListener("click", () => {
  const open = $("#nav").classList.toggle("open");
  $("#menuBtn").setAttribute("aria-expanded", open);
});
$$("#nav a").forEach((a) => a.addEventListener("click", () => $("#nav").classList.remove("open")));

if (isDemo) {
  const b = document.createElement("div");
  b.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:70;background:#3c0f03;color:#fff0a6;padding:6px 12px;border-radius:999px;font:800 12px Nunito,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.3)";
  b.textContent = "Modo demonstração · dados só neste navegador";
  document.body.appendChild(b);
}

// ---------- capa: fotos em rodízio ----------
(() => {
  const box = $("#heroSlides");
  const imgs = $$("img", box);
  const dots = $("#heroDots");
  let cur = 0;
  let timer;
  const go = (i) => {
    cur = (i + imgs.length) % imgs.length;
    imgs.forEach((im, k) => im.classList.toggle("on", k === cur));
    $$("button", dots).forEach((b, k) => b.classList.toggle("on", k === cur));
  };
  const play = () => {
    clearInterval(timer);
    timer = setInterval(() => !document.hidden && go(cur + 1), 5500);
  };
  dots.innerHTML = imgs.map((_, k) => `<button type="button" aria-label="Ver foto ${k + 1}" class="${k ? "" : "on"}"></button>`).join("");
  dots.addEventListener("click", (e) => {
    const k = $$("button", dots).indexOf(e.target.closest("button"));
    if (k >= 0) { go(k); play(); }
  });
  play();

  // arrastar para o lado (dedo ou mouse) troca a foto; o passar sozinho continua
  let x0 = null;
  let y0 = 0;
  box.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    x0 = e.clientX;
    y0 = e.clientY;
  });
  const end = (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    const dy = e.clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      go(cur + (dx < 0 ? 1 : -1));
      play(); // reinicia a contagem para não trocar logo em seguida
    }
  };
  box.addEventListener("pointerup", end);
  box.addEventListener("pointercancel", () => (x0 = null));
})();

// ---------- chalés ----------
const phImg = (c) => `<div class="ph">${icon("home", 44)}${esc(c.nome)}</div>`;

function renderChales() {
  const grid = $("#chalesGrid");
  if (!state.chales.length) {
    grid.innerHTML = `<div class="empty">Em breve novos chalés por aqui. Fale com a gente pelo WhatsApp!</div>`;
    return;
  }
  grid.innerHTML = state.chales
    .map(
      (c) => `
    <article class="card">
      <div class="card-img">
        ${c.fotos?.[0] ? `<img data-foto="${esc(c.fotos[0])}" data-mini alt="${esc(c.nome)}" />` : phImg(c)}
        <span class="tag">até ${c.capacidade} pessoas</span>
      </div>
      <div class="card-body">
        <h3>${esc(c.nome)}</h3>
        <div class="meta"><span>${icon("users", 17)} ${c.capacidade} hóspedes</span><span>${icon("bed", 17)} ${c.quartos} ${c.quartos > 1 ? "quartos" : "quarto"}</span></div>
        ${camasTexto(c) ? `<p class="camas">${icon("bed", 16)} ${esc(camasTexto(c))}</p>` : ""}
        <p>${esc(c.descricao)}</p>
        <div class="amen">${chipsDoCard(c).map((a) => `<span>${esc(a)}</span>`).join("")}</div>
        <div class="card-foot">
          <div class="price"><small>a partir de</small><b>${brl(minPreco(c))} <span>/ noite</span></b></div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-ghost btn-sm" data-det="${esc(c.id)}">Detalhes</button>
            <button class="btn btn-sun btn-sm" data-book="${esc(c.id)}">Reservar</button>
          </div>
        </div>
      </div>
    </article>`
    )
    .join("");
  hydrateFotos(grid);
}

$("#chalesGrid").addEventListener("click", (e) => {
  const det = e.target.closest("[data-det]");
  const book = e.target.closest("[data-book]");
  if (det) openDetails(det.dataset.det);
  if (book) chooseChale(book.dataset.book, true);
});

/** Chips do card: as comodidades simples ou, se não houver, os textos dos destaques */
function chipsDoCard(c) {
  return (c.comodidades || []).length ? c.comodidades : (c.destaques || []).map((d) => d.texto);
}

/** Destaques com ícone + comodidades por categoria (ou lista simples com ícones se só houver "comodidades") */
function comodidadesHtml(c) {
  const dest = (c.destaques || []).filter((d) => d.texto);
  const cats = (c.categorias || []).filter((k) => k.titulo && (k.itens || []).length);
  const li = (ic, t) => `<li><span class="di">${icon(ic, 20)}</span><span>${esc(t)}</span></li>`;
  let h = "";
  if (dest.length) h += `<ul class="dest-list">${dest.map((d) => li(d.icone || guessIcon(d.texto), d.texto)).join("")}</ul>`;
  if (cats.length)
    h += `<h4 class="mh">Comodidades do chalé</h4>` +
      cats.map((k) => `<div class="cat"><h5><span class="di">${icon(k.icone || guessIcon(k.titulo), 20)}</span>${esc(k.titulo)}</h5><ul>${k.itens.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("");
  if (!dest.length && !cats.length && (c.comodidades || []).length)
    h += `<h4 class="mh">O que tem no chalé</h4><ul class="dest-list">${c.comodidades.map((a) => li(guessIcon(a), a)).join("")}</ul>`;
  return h;
}

/** Tabela "Valores por período" (diária padrão + temporadas que ainda não terminaram) */
function periodos(c) {
  const hoje = today();
  const temps = seasonsOf(c).filter((t) => t.fim >= hoje).sort((a, b) => a.inicio.localeCompare(b.inicio));
  if (!temps.length) return "";
  return `<h4 class="mh">Valores por noite</h4><ul class="seasons">
    <li><span>Diária padrão</span><b>${brl(c.preco)}</b></li>
    ${temps.map((t) => `<li><span>${t.nome ? esc(t.nome) + " · " : ""}${dateBR(t.inicio)} a ${dateBR(t.fim)}</span><b>${brl(t.preco)}</b></li>`).join("")}
  </ul>`;
}

function openDetails(id) {
  const c = state.chales.find((x) => x.id === id);
  if (!c) return;
  const fotos = (c.fotos || [])
    .map((f) => `<img data-foto="${esc(f)}" alt="${esc(c.nome)}" />`)
    .join("");
  const video = SITE.videoChales
    ? `<div class="tour"><h4>Conheça por dentro</h4><video src="${esc(SITE.videoChales)}" ${SITE.videoPoster ? `poster="${esc(SITE.videoPoster)}"` : ""} controls playsinline preload="none"></video></div>`
    : "";
  $("#modal").innerHTML = `
    <div class="modal-head"><h3 id="mTitle">${esc(c.nome)}</h3><button class="x" data-close aria-label="Fechar">${icon("x")}</button></div>
    ${fotos ? `<div class="gallery" aria-label="Fotos do ${esc(c.nome)}">${fotos}</div>${c.fotos.length > 1 ? `<p class="hint gal-hint">Arraste para o lado para ver todas as fotos →</p>` : ""}` : ""}
    <div class="meta" style="margin-bottom:10px"><span>${icon("users", 17)} até ${c.capacidade} hóspedes${kidsLimit(c) < c.capacidade - 1 ? ` (até ${kidsLimit(c)} criança${kidsLimit(c) === 1 ? "" : "s"})` : ""}</span><span>${icon("bed", 17)} ${c.quartos} ${c.quartos > 1 ? "quartos" : "quarto"}</span></div>
    ${camasTexto(c) ? `<p class="camas">${icon("bed", 16)} ${esc(camasTexto(c))}</p>` : ""}
    ${c.descricao ? `<p style="color:var(--muted);margin-bottom:12px">${esc(c.descricao)}</p>` : ""}
    ${comodidadesHtml(c)}
    ${periodos(c)}
    <div class="card-foot"><div class="price"><small>${seasonsOf(c).length ? "a partir de" : "diária"}</small><b>${brl(minPreco(c))}</b></div><button class="btn btn-sun" data-book="${esc(c.id)}">Reservar este chalé</button></div>
    ${video}`;
  hydrateFotos($("#modal"));
  $("#modal").scrollTop = 0;
  openModal();
}
function openModal() { $("#modalBg").classList.add("open"); }
function closeModal() {
  $("#modalBg").classList.remove("open");
  $$("#modal video").forEach((v) => v.pause()); // para o vídeo ao fechar
}
$("#modalBg").addEventListener("click", (e) => {
  if (e.target.id === "modalBg" || e.target.closest("[data-close]")) closeModal();
  const book = e.target.closest("[data-book]");
  if (book) { closeModal(); chooseChale(book.dataset.book, true); }
});
document.addEventListener("keydown", (e) => e.key === "Escape" && closeModal());

// ---------- seleção de chalé / datas ----------
function renderPick() {
  $("#pick").innerHTML = state.chales
    .map(
      (c) => `<label><input type="radio" name="chale" value="${esc(c.id)}" /><span class="opt"><b>${esc(c.nome)}</b><small>${seasonsOf(c).length ? "a partir de " : ""}${brl(minPreco(c))} / noite · ${c.capacidade} pessoas</small></span></label>`
    )
    .join("");
}
$("#pick").addEventListener("change", (e) => chooseChale(e.target.value));

function chooseChale(id, scroll = false) {
  const c = state.chales.find((x) => x.id === id);
  if (!c) return;
  const changed = state.chale?.id !== id;
  state.chale = c;
  const radio = $(`#pick input[value="${CSS.escape(id)}"]`);
  if (radio) radio.checked = true;
  if (changed) {
    cal.setBusy(busyNights(state.ocup, id));
    cal.clear(false);
  }
  guests.setMax(c.capacidade, kidsLimit(c), maxAgeOf(c));
  updateSummary();
  if (scroll) $("#reservar").scrollIntoView({ behavior: "smooth" });
}

function updateSummary() {
  const { checkIn, checkOut } = cal.range;
  $("#rIn").textContent = checkIn ? dateBR(checkIn) : "—";
  $("#rOut").textContent = checkOut ? dateBR(checkOut) : "—";
  const c = state.chale;
  const n = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  const bd = c && n ? priceBreakdown(c, checkIn, checkOut) : null;
  const line = (a, b) => `<div class="ln"><span>${a}</span><span>${b}</span></div>`;
  $("#resumo").innerHTML =
    line("Chalé", c ? esc(c.nome) : "—") +
    line("Período", n ? `${dateBR(checkIn)} → ${dateBR(checkOut)}` : "—") +
    line("Noites", n || "—") +
    (bd
      ? bd.groups.map((g) => line(`${g.noites} noite${g.noites > 1 ? "s" : ""} × ${brl(g.preco)}`, brl(g.noites * g.preco))).join("")
      : line("Diária", c ? `${seasonsOf(c).length ? "a partir de " : ""}${brl(minPreco(c))}` : "—")) +
    `<div class="ln tot"><span>Total</span><b>${bd ? brl(bd.total) : "—"}</b></div>`;
}

// ---------- hóspedes (adultos, crianças com idade, pets) ----------
const guests = mountGuests($("#guests"), { max: 2, maxAge: SITE.idadeCriancaPadrao ?? 17, adults: 2, showPets: SITE.aceitaPets !== false });

// ---------- envio ----------
$("#fTel").addEventListener("input", (e) => (e.target.value = maskPhone(e.target.value)));

// proteção simples contra robôs e envios repetidos (as regras do Firestore validam o resto)
const pageOpenedAt = Date.now();
const SENT_KEY = "cpp_envios";
function recentSends() {
  try {
    const list = JSON.parse(localStorage.getItem(SENT_KEY) || "[]");
    return list.filter((t) => Date.now() - t < 3600000);
  } catch {
    return [];
  }
}
function markSent() {
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify([...recentSends(), Date.now()]));
  } catch {}
}

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = (m) => ($("#formErr").innerHTML = m ? `<div class="err" role="alert">${esc(m)}</div>` : "");
  err("");
  const { checkIn, checkOut } = cal.range;
  const c = state.chale;
  const nome = $("#fNome").value.trim();
  const tel = $("#fTel").value.trim();
  const email = $("#fEmail").value.trim();
  if ($("#fSite").value || Date.now() - pageOpenedAt < 3000) return err("Não foi possível enviar agora. Tente novamente em alguns segundos.");
  if (recentSends().length >= 3) return err("Você já enviou várias pré-reservas na última hora. Fale com a gente pelo WhatsApp!");
  if (!c) return err("Escolha um chalé.");
  if (!checkIn || !checkOut) return err("Selecione a data de entrada e de saída no calendário.");
  const noites = nightsBetween(checkIn, checkOut);
  if (noites < SITE.minNoites) return err(`Mínimo de ${SITE.minNoites} noite(s).`);
  if (noites > (SITE.maxNoites || 30)) return err(`Pelo site o máximo é ${SITE.maxNoites || 30} noites. Para estadias maiores, chame no WhatsApp.`);
  if (checkIn > addDays(today(), 729)) return err("Ainda não abrimos reservas para essa data. Chame no WhatsApp!");
  if (nome.length < 3) return err("Informe seu nome completo.");
  if (tel.replace(/\D/g, "").length < 10) return err("Informe um WhatsApp válido com DDD.");
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err("E-mail inválido (ou deixe em branco).");

  const g = guests.get();
  if (!g.completo) return err("Informe a idade de cada criança.");

  const btn = $("#submitBtn");
  btn.disabled = true;
  btn.textContent = "Enviando…";
  const dados = {
    chaleId: c.id, chaleNome: c.nome, checkIn, checkOut, noites, hospedes: g.hospedes, adultos: g.adultos, criancas: g.criancas, pets: g.pets,
    nome, telefone: tel, email, obs: $("#fObs").value.trim(), total: priceBreakdown(c, checkIn, checkOut).total,
  };
  try {
    await (await dbReady).createReserva(dados);
    markSent();
    showSuccess(dados);
    await refreshOcup();
  } catch (ex) {
    console.error(ex);
    if (ex.code === "conflict") {
      err(ex.message);
      await refreshOcup();
    } else if (ex.code === "permission-denied") {
      // normalmente: valor/nome do chalé mudou enquanto a página estava aberta
      err("Os dados do chalé foram atualizados. Confira o valor e envie de novo.");
      await reloadChales();
    } else err("Não foi possível enviar agora. Tente novamente ou chame no WhatsApp.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Enviar pré-reserva";
  }
});

function showSuccess(d) {
  const msg = `Olá! Acabei de fazer uma pré-reserva pelo site:\n\n🏠 ${d.chaleNome}\n📅 ${dateBR(d.checkIn)} a ${dateBR(d.checkOut)} (${d.noites} noite${d.noites > 1 ? "s" : ""})\n👥 ${guestSummary(d)}\n💰 Total: ${brl(d.total)}\n👤 ${d.nome}\n\nPode confirmar para mim?`;
  $("#formView").hidden = true;
  const ok = $("#okView");
  ok.hidden = false;
  ok.innerHTML = `
    <div class="ok-box">
      <div class="badge">${icon("check", 38)}</div>
      <h3>Pré-reserva enviada!</h3>
      <p>Obrigado, ${esc(d.nome.split(" ")[0])}! Para agilizar, avise a gente pelo WhatsApp e combinamos o sinal para confirmar suas datas.</p>
      <div class="resumo">
        <div class="ln"><span>Chalé</span><span>${esc(d.chaleNome)}</span></div>
        <div class="ln"><span>Período</span><span>${dateBR(d.checkIn)} → ${dateBR(d.checkOut)}</span></div>
        <div class="ln"><span>Hóspedes</span><span>${esc(guestSummary(d))}</span></div>
        <div class="ln tot"><span>Total</span><b>${brl(d.total)}</b></div>
      </div>
      <a class="btn btn-palm" style="width:100%;margin-bottom:10px" target="_blank" rel="noopener" href="${waLink(SITE.whatsapp, msg)}">${icon("chat")} Confirmar pelo WhatsApp</a>
      <button class="btn btn-ghost" style="width:100%" id="again">Fazer outra reserva</button>
    </div>`;
  $("#form").reset();
  cal.clear(false);
  updateSummary();
  $("#again").addEventListener("click", () => { ok.hidden = true; $("#formView").hidden = false; });
  $("#formPanel").scrollIntoView({ behavior: "smooth", block: "center" });
}

async function reloadChales() {
  try {
    state.chales = await (await dbReady).listChales({ onlyActive: true });
    renderChales();
    renderPick();
    // mantém as datas escolhidas, só atualiza valor/nome do chalé
    const c = state.chales.find((x) => x.id === state.chale?.id) || null;
    state.chale = c;
    if (c) $(`#pick input[value="${CSS.escape(c.id)}"]`).checked = true;
    updateSummary();
  } catch (e) {
    console.error(e);
  }
}

async function refreshOcup() {
  state.ocup = await (await dbReady).listOcupacao();
  if (state.chale) cal.setBusy(busyNights(state.ocup, state.chale.id));
}

// ---------- boot ----------
cal = new RangeCalendar($("#calendar"), { onChange: updateSummary });
(async () => {
  try {
    const m = await comTempo(dbReady, 20000);
    [state.chales, state.ocup] = await comTempo(Promise.all([m.listChales({ onlyActive: true }), m.listOcupacao()]), 20000);
  } catch (e) {
    console.error(e);
    $("#chalesGrid").innerHTML = `<div class="empty">Não conseguimos carregar os chalés agora.<br /><button class="btn btn-sun btn-sm" id="tentar" type="button" style="margin:12px 0">Tentar de novo</button><br />Ou chame a gente no WhatsApp!</div>`;
    $("#tentar").addEventListener("click", () => location.reload());
    return;
  }
  renderChales();
  renderPick();
  if (state.chales[0]) chooseChale(state.chales[0].id);
  else $("#bookArea").innerHTML = `<div class="empty">Reservas online em breve. Chame no WhatsApp!</div>`;
})();
