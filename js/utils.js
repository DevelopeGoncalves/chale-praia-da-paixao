// Utilidades compartilhadas (datas, formatação, segurança, ícones)

export const pad = (n) => String(n).padStart(2, "0");

/** Date -> "YYYY-MM-DD" (data local, sem fuso) */
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "YYYY-MM-DD" -> Date local (meio-dia, evita problemas de horário de verão) */
export const parse = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};

export const today = () => iso(new Date());
export const addDays = (s, n) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const nightsBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);

/** Lista as noites ocupadas de [checkIn, checkOut) */
export function eachNight(checkIn, checkOut) {
  const out = [];
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) out.push(d);
  return out;
}

export const dateBR = (s) => (s ? s.split("-").reverse().join("/") : "");
export const dateShort = (s) => (s ? s.split("-").reverse().slice(0, 2).join("/") : "");
export const brl = (n) =>
  Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];

/** Escapa HTML — SEMPRE usar ao inserir texto vindo de usuário em innerHTML */
export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Só dígitos; adiciona 55 se parecer número brasileiro sem DDI */
export function waNumber(phone) {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length <= 11 ? "55" + d : d;
}
export const waLink = (phone, text = "") =>
  `https://wa.me/${waNumber(phone)}${text ? "?text=" + encodeURIComponent(text) : ""}`;

export function maskPhone(v) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Existe alguma reserva/ocupação que colide com [checkIn, checkOut) neste chalé? */
export function findConflict(list, chaleId, checkIn, checkOut, ignoreId = null) {
  return list.find(
    (o) =>
      o.id !== ignoreId &&
      o.chaleId === chaleId &&
      o.status !== "cancelada" &&
      checkIn < o.checkOut &&
      o.checkIn < checkOut
  );
}

/** Conjunto de noites ocupadas de um chalé */
export function busyNights(list, chaleId) {
  const set = new Set();
  list.forEach((o) => {
    if (o.chaleId === chaleId && o.status !== "cancelada") eachNight(o.checkIn, o.checkOut).forEach((d) => set.add(d));
  });
  return set;
}

export function toast(msg, type = "ok") {
  let box = document.getElementById("toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    document.body.appendChild(box);
  }
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.textContent = msg;
  box.appendChild(t);
  requestAnimationFrame(() => t.classList.add("show"));
  setTimeout(() => {
    t.classList.remove("show");
    setTimeout(() => t.remove(), 300);
  }, 3800);
}

// Ícones (stroke, 24x24)
const P = {
  wave: '<path d="M2 12c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><path d="M2 18c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><path d="M2 6c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  bed: '<path d="M2 18v-9a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v9M2 14h20M2 20v-2M22 20v-2"/><path d="M6 11h4v3H6z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2-5.4A8.4 8.4 0 1 1 21 11.5z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.6 5-7"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  instagram: '<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
  wifi: '<path d="M5 13a10 10 0 0 1 14 0"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.8a15 15 0 0 1 20 0"/><path d="M12 20h.01"/>',
  ar: '<path d="M2 12h20M12 2v20"/><path d="m20 16-4-4 4-4M4 8l4 4-4 4M16 4l-4 4-4-4M8 20l4-4 4 4"/>',
  tv: '<rect x="2" y="7" width="20" height="15" rx="2"/><path d="m17 2-5 5-5-5"/>',
  cafe: '<path d="M10 2v2M14 2v2M6 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
  estacionamento: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>',
  jardim: '<path d="M12 22v-8"/><path d="M7 14a4 4 0 0 1-.9-7.9 5 5 0 0 1 9.8 0A4 4 0 0 1 17 14z"/>',
  area: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  porta: '<path d="M13 4h3a2 2 0 0 1 2 2v14M2 20h3M13 20h9M10 12v.01"/><path d="M13 4.56v16.16a1 1 0 0 1-1.24.97L5 20V5.56a2 2 0 0 1 1.5-1.94l4-1A2 2 0 0 1 13 4.56z"/>',
  banheiro: '<path d="M10 4 8 6M17 19v2M7 19v2M2 12h20"/><path d="M9 5 7.6 3.6A2.1 2.1 0 0 0 4 5v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  cozinha: '<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3zm0 0v7"/>',
  geladeira: '<path d="M5 6a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM5 10h14M15 7v6"/>',
  ventilador: '<path d="M10.8 16.4a6.1 6.1 0 0 1-8.6-7l5.4 1.4a6.1 6.1 0 0 1 7-8.6l-1.4 5.4a6.1 6.1 0 0 1 8.6 7l-5.4-1.4a6.1 6.1 0 0 1-7 8.6l1.4-5.4z"/><path d="M12 12h.01"/>',
  pet: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.8 1C6.5 17.5 4.5 16.8 4.5 16.8A3.5 3.5 0 0 1 5.5 10z"/>',
  travesseiro: '<path d="M4 8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M4 8c2 1 3 1 3 3s-1 3-3 5M20 8c-2 1-3 1-3 3s1 3 3 5"/>',
  toalha: '<path d="M3 4h18"/><path d="M6 4v13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V4"/><path d="M6 13h12M6 16h12"/>',
  sabonete: '<rect x="3" y="10" width="14" height="10" rx="3"/><circle cx="19" cy="6" r="2"/><circle cx="14" cy="4" r="1.3"/><circle cx="9" cy="6" r="1"/>',
  acessivel: '<circle cx="16" cy="4" r="1"/><path d="m18 19 1-7-6 1M5 8l3-3 5.5 3-2.4 3.5M4.2 14.5a5 5 0 0 0 6.9 6M13.8 17.5a5 5 0 0 0-6.9-6"/>',
};

/** Ícones que você pode escolher no painel para destaques e categorias */
export const CHALE_ICONS = [
  ["wifi", "Wi-Fi"], ["ar", "Ar-condicionado"], ["tv", "TV"], ["cafe", "Café da manhã"], ["estacionamento", "Estacionamento"],
  ["jardim", "Jardim / vista"], ["wave", "Mar / praia"], ["sun", "Sol / varanda"], ["leaf", "Natureza"], ["area", "Tamanho (m²)"],
  ["porta", "Quarto"], ["users", "Pessoas"], ["bed", "Cama"], ["banheiro", "Banheiro"], ["cozinha", "Cozinha"],
  ["geladeira", "Frigobar / geladeira"], ["travesseiro", "Travesseiro"], ["toalha", "Toalha"], ["sabonete", "Sabonete"], ["ventilador", "Ventilador"], ["pet", "Pets"], ["acessivel", "Acessibilidade"],
  ["shield", "Segurança"], ["star", "Destaque"], ["home", "Casa"], ["check", "Outros (✔)"],
];

/** Escolhe um ícone pelo texto (ex.: "Televisão Smart" -> tv). Usado quando nenhum ícone foi escolhido. */
export function guessIcon(texto = "") {
  const t = String(texto).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const regras = [
    [/travesseiro|fronha/, "travesseiro"], [/toalha/, "toalha"], [/sabonete|shampoo|sabao/, "sabonete"], [/roupa de cama|len[cç]ol|edredom|cobertor/, "bed"],
    [/wi-?fi|internet/, "wifi"], [/ar.?cond|climatiz|split/, "ar"], [/\btv\b|televis|smart/, "tv"], [/cafe|desjejum|breakfast/, "cafe"],
    [/estacion|garagem|vaga/, "estacionamento"], [/frigobar|geladeira|refrigerador/, "geladeira"], [/ventilador/, "ventilador"],
    [/banheiro|chuveiro|toalha|sabonete|papel higi|box/, "banheiro"], [/cozinha|fogao|micro-?ondas|utensil|panela|churrasq/, "cozinha"],
    [/jardim|quintal|varanda|vista/, "jardim"], [/\bm2\b|m²|metro/, "area"], [/pet|animal|cachorro|gato/, "pet"],
    [/acessib|cadeira de rodas|barra de apoio/, "acessivel"], [/mar\b|praia|oceano/, "wave"], [/por do sol|\bsol\b/, "sun"],
    [/cama|colchao|solteiro|casal|beliche|rede/, "bed"], [/quarto/, "porta"], [/pessoa|hospede|acomoda/, "users"], [/seguranc|camera|cofre/, "shield"],
  ];
  return (regras.find(([re]) => re.test(t)) || [0, "check"])[1];
}
export const icon = (name, size = 20) =>
  `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`;

// ---------------------------------------------------------------- preços e temporadas
// chale.preco = diária padrão; chale.temporadas = [{ id, nome, inicio, fim, preco }] (fim = último dia, inclusive)
export const seasonsOf = (c) => (Array.isArray(c?.temporadas) ? c.temporadas : []);

/** Valor da noite que começa em "dia" (AAAA-MM-DD): o da temporada que cobre o dia ou a diária padrão */
export function precoNoite(c, dia) {
  const t = seasonsOf(c).find((x) => dia >= x.inicio && dia <= x.fim);
  return Number(t ? t.preco : c?.preco) || 0;
}
export const minPreco = (c) => Math.min(Number(c?.preco) || 0, ...seasonsOf(c).map((t) => Number(t.preco) || 0));
export const maxPreco = (c) => Math.max(Number(c?.preco) || 0, ...seasonsOf(c).map((t) => Number(t.preco) || 0));

/** Soma noite a noite. Retorna { total, noites, groups: [{ preco, noites }] } (agrupado por valor) */
export function priceBreakdown(c, checkIn, checkOut) {
  const groups = [];
  let total = 0;
  let noites = 0;
  for (const d of eachNight(checkIn, checkOut)) {
    const p = precoNoite(c, d);
    total += p;
    noites++;
    const g = groups.find((x) => x.preco === p);
    if (g) g.noites++;
    else groups.push({ preco: p, noites: 1 });
  }
  return { total: Math.round(total * 100) / 100, noites, groups };
}

/** "1 cama de casal + 2 de solteiro" (vazio se o chalé não tem as camas cadastradas) */
export function camasTexto(c) {
  const a = Number(c?.camasCasal) || 0;
  const b = Number(c?.camasSolteiro) || 0;
  const p = [];
  if (a) p.push(`${a} cama${a > 1 ? "s" : ""} de casal`);
  if (b) p.push(`${b} ${a ? "" : b > 1 ? "camas " : "cama "}de solteiro`.replace("  ", " "));
  return p.join(" + ");
}
