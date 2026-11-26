// Camada de dados: Firebase (Firestore + Auth) ou MODO DEMO (localStorage)
//
// Coleções no Firestore:
//   chales/{id}      -> cadastro dos chalés (leitura pública)
//   reservas/{id}    -> dados completos do hóspede (SÓ o admin lê)
//   ocupacao/{id}    -> só datas + status (leitura pública, usada no calendário do site)
//                       (mesmo id da reserva)
//   fotos/{id}       -> fotos enviadas pelo painel (imagem comprimida em texto, leitura pública)
//                       no chalé aparecem como "foto:<id>"; links https:// também funcionam
//   admins/{uid}     -> administradores (criados na aba "Usuários" do painel)
//                       { nome, email, ativo, criadoEm }
//   O MASTER (MASTER_EMAIL em config.js) não fica nessa coleção: é reconhecido
//   pelo e-mail de login, então nenhum admin consegue vê-lo nem apagá-lo.

import { MASTER_EMAIL, SITE, firebaseConfig } from "./config.js";
import { addDays, eachNight, findConflict, iso, today } from "./utils.js";

export const isDemo = !firebaseConfig.apiKey;

let fs, au, db, auth, appModRef;
if (!isDemo) {
  const V = "10.14.1";
  const base = `https://www.gstatic.com/firebasejs/${V}`;
  const [appMod, fsMod, auMod] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-firestore.js`),
    import(`${base}/firebase-auth.js`),
  ]);
  appModRef = appMod;
  const app = appMod.initializeApp(firebaseConfig);
  if (SITE.appCheckSiteKey) {
    // só aceita acessos vindos do site de verdade (bloqueia scripts/robôs quando ativado no console)
    try {
      const ac = await import(`${base}/firebase-app-check.js`);
      ac.initializeAppCheck(app, { provider: new ac.ReCaptchaV3Provider(SITE.appCheckSiteKey), isTokenAutoRefreshEnabled: true });
    } catch (e) {
      console.warn("App Check não iniciou", e);
    }
  }
  fs = fsMod;
  au = auMod;
  // detecta sozinho redes/navegadores que bloqueiam a conexão em tempo real e usa o modo alternativo (evita ficar "carregando" para sempre)
  db = fs.initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
  auth = au.getAuth(app);
}

const ocupDoc = (r) => ({ chaleId: r.chaleId, checkIn: r.checkIn, checkOut: r.checkOut, status: r.status });

// ---------------------------------------------------------------- DEMO
const LS = {
  get: (k, d) => {
    try {
      return JSON.parse(localStorage.getItem("cpp_" + k)) ?? d;
    } catch {
      return d;
    }
  },
  set: (k, v) => localStorage.setItem("cpp_" + k, JSON.stringify(v)),
};
const uid = () => "d" + Math.random().toString(36).slice(2, 10);
const demoListeners = new Set();
const demoNotify = () => demoListeners.forEach((f) => f());
// no modo demo, reservas feitas em outra aba aparecem no painel
window.addEventListener("storage", (e) => e.key === "cpp_reservas" && demoNotify());

function demoSeed() {
  if (LS.get("seeded", false)) return;
  // Nomes de EXEMPLO — troque pelos nomes reais no painel admin (aba Chalés)
  const chales = [
    { id: "c1", nome: "Chalé Coqueiro", descricao: "Varanda com rede e vista para o mar. Ideal para casais, com cama queen, ar-condicionado e cozinha compacta.", capacidade: 2, quartos: 1, preco: 380, fotos: [], comodidades: ["Vista para o mar", "Varanda com rede", "Ar-condicionado", "Wi-Fi", "Cozinha compacta"], ativo: true, ordem: 1 },
    { id: "c2", nome: "Chalé Hibisco", descricao: "Espaçoso e aconchegante, perfeito para a família. Dois quartos, sala integrada e varanda ampla.", capacidade: 5, quartos: 2, preco: 590, fotos: [], comodidades: ["2 quartos", "Varanda ampla", "Ar-condicionado", "Wi-Fi", "Churrasqueira"], ativo: true, ordem: 2 },
    { id: "c3", nome: "Chalé Pôr do Sol", descricao: "O melhor lugar para ver o sol se pôr no mar. Loft com mezanino, deck privativo e rede.", capacidade: 4, quartos: 1, preco: 480, fotos: [], comodidades: ["Deck privativo", "Mezanino", "Ar-condicionado", "Wi-Fi"], ativo: true, ordem: 3 },
  ];
  const t = today();
  const mk = (chaleId, chaleNome, a, b, nome, tel, status, preco) => ({
    id: uid(), chaleId, chaleNome, checkIn: addDays(t, a), checkOut: addDays(t, b), noites: b - a, hospedes: 2,
    nome, telefone: tel, email: "", obs: "", total: (b - a) * preco, status, origem: "site", criadoEm: new Date().toISOString(),
  });
  LS.set("chales", chales);
  LS.set("reservas", [
    mk("c1", "Chalé Coqueiro", 3, 6, "Maria Souza (exemplo)", "(11) 98888-1111", "confirmada", 380),
    mk("c2", "Chalé Hibisco", 8, 12, "João Pereira (exemplo)", "(21) 97777-2222", "pendente", 590),
    mk("c3", "Chalé Pôr do Sol", 0, 2, "Ana Lima (exemplo)", "(31) 96666-3333", "confirmada", 480),
  ]);
  LS.set("seeded", true);
}
if (isDemo) demoSeed();

// ---------------------------------------------------------------- CHALÉS
export async function listChales({ onlyActive = false } = {}) {
  let list;
  if (isDemo) list = LS.get("chales", []);
  else {
    const snap = await fs.getDocs(fs.collection(db, "chales"));
    list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  if (onlyActive) list = list.filter((c) => c.ativo !== false);
  return list.sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99) || a.nome.localeCompare(b.nome));
}

export async function saveChale(c) {
  const temporadas = (Array.isArray(c.temporadas) ? c.temporadas : [])
    .filter((t) => t && t.inicio && t.fim && Number(t.preco) > 0)
    .map((t) => ({ id: String(t.id), nome: String(t.nome || ""), inicio: t.inicio, fim: t.fim, preco: Number(t.preco) }));
  const faixa = [Number(c.preco) || 0, ...temporadas.map((t) => t.preco)];
  const txt = (v, n) => String(v ?? "").trim().slice(0, n);
  const destaques = (Array.isArray(c.destaques) ? c.destaques : []).map((d) => ({ icone: txt(d?.icone, 20), texto: txt(d?.texto, 80) })).filter((d) => d.texto).slice(0, 30);
  const categorias = (Array.isArray(c.categorias) ? c.categorias : [])
    .map((k) => ({ icone: txt(k?.icone, 20), titulo: txt(k?.titulo, 60), itens: (Array.isArray(k?.itens) ? k.itens : []).map((i) => txt(i, 80)).filter(Boolean).slice(0, 40) }))
    .filter((k) => k.titulo)
    .slice(0, 12);
  const data = {
    destaques, categorias,
    camasCasal: Math.max(0, Math.min(10, Math.floor(Number(c.camasCasal)) || 0)), camasSolteiro: Math.max(0, Math.min(20, Math.floor(Number(c.camasSolteiro)) || 0)),
    idadeCrianca: c.idadeCrianca == null || c.idadeCrianca === "" || !Number.isFinite(Number(c.idadeCrianca)) ? null : Math.max(0, Math.min(17, Math.floor(Number(c.idadeCrianca)))),
    temporadas, precoMin: Math.min(...faixa), precoMax: Math.max(...faixa), // as regras do Firestore usam a faixa para conferir o total
    nome: c.nome, descricao: c.descricao || "", capacidade: Number(c.capacidade) || 2, quartos: Number(c.quartos) || 1,
    maxCriancas: Math.max(0, Math.min(Number.isFinite(Number(c.maxCriancas)) && String(c.maxCriancas) !== "" ? Math.floor(Number(c.maxCriancas)) : (Number(c.capacidade) || 2) - 1, (Number(c.capacidade) || 2) - 1)),
    preco: Number(c.preco) || 0, fotos: c.fotos || [], comodidades: c.comodidades || [], ativo: c.ativo !== false, ordem: Number(c.ordem) || 99,
  };
  if (isDemo) {
    const list = LS.get("chales", []);
    const id = c.id || uid();
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list[i] = { id, ...data };
    else list.push({ id, ...data });
    LS.set("chales", list);
    return id;
  }
  const ref = c.id ? fs.doc(db, "chales", c.id) : fs.doc(fs.collection(db, "chales"));
  await fs.setDoc(ref, data);
  return ref.id;
}

// ---------------------------------------------------------------- FOTOS
export const isFotoRef = (s) => typeof s === "string" && s.startsWith("foto:");
const fotoCache = new Map();

/** "foto:<id>" -> imagem guardada; link https -> o próprio link. mini=true usa a versão pequena (cards) */
export function fotoSrc(ref, mini = false) {
  if (!isFotoRef(ref)) return Promise.resolve(ref || "");
  if (mini) return fotoSrc(ref + "_m").then((s) => s || fotoSrc(ref));
  const id = ref.slice(5);
  if (!fotoCache.has(id)) {
    const p = (async () => {
      if (isDemo) return LS.get("fotos", {})[id] || "";
      const snap = await fs.getDoc(fs.doc(db, "fotos", id));
      return snap.exists() ? snap.data().data || "" : "";
    })().catch((e) => {
      console.warn(e);
      fotoCache.delete(id);
      return "";
    });
    fotoCache.set(id, p);
  }
  return fotoCache.get(id);
}

/** Preenche <img data-foto> (src) e outros elementos com data-foto (imagem de fundo) */
export function hydrateFotos(root = document) {
  root.querySelectorAll("[data-foto]").forEach(async (el) => {
    const ref = el.dataset.foto;
    el.removeAttribute("data-foto");
    const src = await fotoSrc(ref, el.hasAttribute("data-mini"));
    if (!src) return;
    if (el.tagName === "IMG") el.src = src;
    else el.style.backgroundImage = `url(${JSON.stringify(src)})`;
  });
}

/** Guarda uma imagem (data URL já comprimida) + miniatura e devolve a referência "foto:<id>" */
export async function uploadFoto(dataUrl, mini = "") {
  if (isDemo) {
    const all = LS.get("fotos", {});
    const id = uid();
    all[id] = dataUrl;
    if (mini) all[id + "_m"] = mini;
    try {
      LS.set("fotos", all);
    } catch {
      throw new Error("Sem espaço no navegador para mais fotos (modo demonstração).");
    }
    fotoCache.set(id, Promise.resolve(dataUrl));
    return "foto:" + id;
  }
  const ref = fs.doc(fs.collection(db, "fotos"));
  const b = fs.writeBatch(db);
  b.set(ref, { data: dataUrl, criadoEm: fs.serverTimestamp() });
  if (mini) b.set(fs.doc(db, "fotos", ref.id + "_m"), { data: mini, criadoEm: fs.serverTimestamp() });
  await b.commit();
  fotoCache.set(ref.id, Promise.resolve(dataUrl));
  if (mini) fotoCache.set(ref.id + "_m", Promise.resolve(mini));
  return "foto:" + ref.id;
}

export async function deleteFotos(refs = []) {
  const ids = refs.filter(isFotoRef).flatMap((r) => [r.slice(5), r.slice(5) + "_m"]);
  if (!ids.length) return;
  ids.forEach((i) => fotoCache.delete(i));
  if (isDemo) {
    const all = LS.get("fotos", {});
    ids.forEach((i) => delete all[i]);
    return LS.set("fotos", all);
  }
  await Promise.all(ids.map((i) => fs.deleteDoc(fs.doc(db, "fotos", i)).catch(console.warn)));
}

export async function deleteChale(id) {
  if (isDemo) return LS.set("chales", LS.get("chales", []).filter((c) => c.id !== id));
  await fs.deleteDoc(fs.doc(db, "chales", id));
}

// ---------------------------------------------------------------- OCUPAÇÃO / RESERVAS
/** Datas ocupadas a partir de hoje (público). Retorna [{id, chaleId, checkIn, checkOut, status}] */
export async function listOcupacao() {
  const t = today();
  if (isDemo) return LS.get("reservas", []).filter((r) => r.status !== "cancelada" && r.checkOut >= t).map((r) => ({ id: r.id, ...ocupDoc(r) }));
  // só o que ainda não terminou: economiza leituras (cota grátis do Firebase) conforme o histórico cresce
  const snap = await fs.getDocs(fs.query(fs.collection(db, "ocupacao"), fs.where("checkOut", ">=", t)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Pré-reserva feita pelo hóspede no site (status = pendente) */
export async function createReserva(r) {
  const ocup = await listOcupacao();
  if (findConflict(ocup, r.chaleId, r.checkIn, r.checkOut)) {
    const e = new Error("Essas datas acabaram de ser reservadas. Escolha outro período.");
    e.code = "conflict";
    throw e;
  }
  const data = {
    chaleId: r.chaleId, chaleNome: r.chaleNome, checkIn: r.checkIn, checkOut: r.checkOut, noites: r.noites, hospedes: r.hospedes,
    adultos: r.adultos ?? r.hospedes, criancas: r.criancas || [], pets: !!r.pets,
    nome: r.nome, telefone: r.telefone, email: r.email || "", obs: r.obs || "", total: r.total, status: "pendente", origem: "site",
  };
  if (isDemo) {
    const list = LS.get("reservas", []);
    const id = uid();
    list.push({ id, ...data, criadoEm: new Date().toISOString() });
    LS.set("reservas", list);
    demoNotify();
    return id;
  }
  const rRef = fs.doc(fs.collection(db, "reservas"));
  const oRef = fs.doc(db, "ocupacao", rRef.id);
  const b = fs.writeBatch(db);
  b.set(rRef, { ...data, criadoEm: fs.serverTimestamp() });
  b.set(oRef, ocupDoc(data));
  await b.commit();
  return rRef.id;
}

// ------------------------------------------------ ADMIN
/** Tempo real: chama cb(lista) a cada mudança nas reservas */
export function subscribeReservas(cb, onError = console.error) {
  if (isDemo) {
    const push = () => cb(LS.get("reservas", []).slice().sort((a, b) => (b.criadoEm || "").localeCompare(a.criadoEm || "")));
    demoListeners.add(push);
    push();
    return () => demoListeners.delete(push);
  }
  const q = fs.query(fs.collection(db, "reservas"), fs.orderBy("criadoEm", "desc"));
  return fs.onSnapshot(
    q,
    (snap) =>
      cb(
        snap.docs.map((d) => {
          const x = d.data();
          const ts = x.criadoEm?.toDate ? x.criadoEm.toDate().toISOString() : x.criadoEm || "";
          return { id: d.id, ...x, criadoEm: ts };
        })
      ),
    onError
  );
}

/** Reserva/bloqueio criado pelo admin (status: confirmada | pendente | bloqueio) */
export async function adminCreateReserva(r) {
  const data = {
    chaleId: r.chaleId, chaleNome: r.chaleNome, checkIn: r.checkIn, checkOut: r.checkOut, noites: r.noites, hospedes: r.hospedes || 0,
    adultos: r.adultos ?? r.hospedes ?? 0, criancas: r.criancas || [], pets: !!r.pets,
    nome: r.nome || "", telefone: r.telefone || "", email: r.email || "", obs: r.obs || "", total: r.total || 0, status: r.status, origem: "admin",
  };
  if (isDemo) {
    const list = LS.get("reservas", []);
    const id = uid();
    list.push({ id, ...data, criadoEm: new Date().toISOString() });
    LS.set("reservas", list);
    demoNotify();
    return id;
  }
  const rRef = fs.doc(fs.collection(db, "reservas"));
  const b = fs.writeBatch(db);
  b.set(rRef, { ...data, criadoEm: fs.serverTimestamp() });
  b.set(fs.doc(db, "ocupacao", rRef.id), ocupDoc(data));
  await b.commit();
  return rRef.id;
}

/** Muda o status e mantém a coleção pública "ocupacao" em sincronia */
export async function setReservaStatus(r, status) {
  if (isDemo) {
    const list = LS.get("reservas", []);
    const x = list.find((i) => i.id === r.id);
    if (x) x.status = status;
    LS.set("reservas", list);
    return demoNotify();
  }
  const b = fs.writeBatch(db);
  b.update(fs.doc(db, "reservas", r.id), { status });
  const oRef = fs.doc(db, "ocupacao", r.id);
  if (status === "cancelada") b.delete(oRef);
  else b.set(oRef, ocupDoc({ ...r, status }));
  await b.commit();
}

export async function deleteReserva(r) {
  if (isDemo) {
    LS.set("reservas", LS.get("reservas", []).filter((i) => i.id !== r.id));
    return demoNotify();
  }
  const b = fs.writeBatch(db);
  b.delete(fs.doc(db, "reservas", r.id));
  b.delete(fs.doc(db, "ocupacao", r.id));
  await b.commit();
}

// ------------------------------------------------ AUTH
export const isMasterEmail = (email) => String(email || "").trim().toLowerCase() === MASTER_EMAIL.toLowerCase();

export function onAuth(cb) {
  if (isDemo) {
    const a = LS.get("auth", null);
    if (a && !isMasterEmail(a.email)) {
      const u = LS.get("usuarios", []).find((x) => x.email === a.email.toLowerCase());
      if (u && u.ativo === false) {
        localStorage.removeItem("cpp_auth");
        return cb(null, "Seu acesso ao painel foi bloqueado.");
      }
    }
    cb(a ? { ...a, master: isMasterEmail(a.email) } : null);
    return;
  }
  au.onAuthStateChanged(auth, async (user) => {
    if (!user) return cb(null);
    if (isMasterEmail(user.email)) return cb({ email: user.email, uid: user.uid, master: true });
    try {
      const snap = await fs.getDoc(fs.doc(db, "admins", user.uid));
      if (snap.exists() && snap.data().ativo !== false) return cb({ email: user.email, uid: user.uid, master: false });
    } catch (e) {
      console.warn(e);
    }
    await au.signOut(auth);
    cb(null, "Este usuário não tem permissão de administrador.");
  });
}

/** Troca a senha de quem está logado (pede a senha atual) */
export async function changePassword(atual, nova) {
  if (isDemo) {
    if (atual !== "demo123") throw Object.assign(new Error("Senha atual incorreta."), { code: "auth/wrong-password" });
    return;
  }
  const u = auth.currentUser;
  await au.reauthenticateWithCredential(u, au.EmailAuthProvider.credential(u.email, atual));
  await au.updatePassword(u, nova);
}

export async function resetPassword(email) {
  if (isDemo) return;
  await au.sendPasswordResetEmail(auth, email);
}

// ------------------------------------------------ USUÁRIOS (master e admins; o master nunca aparece)
export async function listUsuarios() {
  let list;
  if (isDemo) list = LS.get("usuarios", []);
  else {
    const snap = await fs.getDocs(fs.collection(db, "admins"));
    list = snap.docs.map((d) => {
      const x = d.data();
      return { id: d.id, ...x, criadoEm: x.criadoEm?.toDate ? x.criadoEm.toDate().toISOString() : x.criadoEm || "" };
    });
  }
  // o master nunca aparece na lista
  return list.filter((u) => !isMasterEmail(u.email)).sort((a, b) => (a.nome || a.email || "").localeCompare(b.nome || b.email || ""));
}

let creatorAuth;
/** Cria a conta (e-mail/senha) e dá acesso ao painel, sem deslogar quem está criando */
export async function createUsuario({ nome, email, senha }) {
  email = email.trim().toLowerCase();
  if (isMasterEmail(email)) throw new Error("Esse e-mail é o do usuário master.");
  if (isDemo) {
    const list = LS.get("usuarios", []);
    if (list.some((u) => u.email === email)) throw new Error("Já existe um usuário com esse e-mail.");
    list.push({ id: uid(), nome, email, ativo: true, criadoEm: new Date().toISOString() });
    return LS.set("usuarios", list);
  }
  if (!creatorAuth) {
    // segunda instância do Firebase só para criar contas (a sessão atual continua)
    const app2 = appModRef.initializeApp(firebaseConfig, "criador-usuarios");
    creatorAuth = au.initializeAuth(app2, { persistence: au.inMemoryPersistence });
  }
  let cred;
  try {
    cred = await au.createUserWithEmailAndPassword(creatorAuth, email, senha);
  } catch (e) {
    const msgs = {
      "auth/email-already-in-use": "Esse e-mail já tem conta. Se for um usuário removido, crie com outro e-mail ou apague a conta antiga no Firebase (Authentication → Users).",
      "auth/invalid-email": "E-mail inválido.",
      "auth/weak-password": "Senha fraca: use pelo menos 8 caracteres, com letras e números.",
      "auth/password-does-not-meet-requirements": "A senha não atende às regras de senha do Firebase (use 8+ caracteres com letras e números).",
      "auth/operation-not-allowed": "Criação de contas desativada no Firebase (Authentication → Settings → User actions).",
    };
    throw new Error(msgs[e.code] || e.message);
  } finally {
    au.signOut(creatorAuth).catch(() => {});
  }
  await fs.setDoc(fs.doc(db, "admins", cred.user.uid), { nome, email, ativo: true, criadoEm: fs.serverTimestamp() });
}

export async function setUsuarioAtivo(u, ativo) {
  if (isDemo) {
    const list = LS.get("usuarios", []);
    const x = list.find((i) => i.id === u.id);
    if (x) x.ativo = ativo;
    return LS.set("usuarios", list);
  }
  await fs.updateDoc(fs.doc(db, "admins", u.id), { ativo });
}

/** Tira o acesso ao painel. A conta de login continua existindo no Firebase Authentication. */
export async function deleteUsuario(u) {
  if (isDemo) return LS.set("usuarios", LS.get("usuarios", []).filter((i) => i.id !== u.id));
  await fs.deleteDoc(fs.doc(db, "admins", u.id));
}

export async function login(email, pass) {
  if (isDemo) {
    if (pass !== "demo123") throw new Error("Modo demonstração: use a senha demo123");
    LS.set("auth", { email: email.toLowerCase() });
    return;
  }
  await au.signInWithEmailAndPassword(auth, email, pass);
}

export async function logout() {
  if (isDemo) {
    localStorage.removeItem("cpp_auth");
    return location.reload();
  }
  await au.signOut(auth);
}

export function resetDemo() {
  Object.keys(localStorage).filter((k) => k.startsWith("cpp_")).forEach((k) => localStorage.removeItem(k));
  location.reload();
}

export { eachNight, iso };
