import { useCallback, useEffect, useRef, useState } from "react";
import * as DB from "../lib/db.js";
import { findConflict } from "../lib/utils.js";
import Icon from "../components/Icon.jsx";
import Modal from "../components/Modal.jsx";
import { useToast } from "../components/Toast.jsx";
import { Calendario, Painel, Reservas } from "./Abas.jsx";
import Chales from "./Chales.jsx";
import { SENHA_REGRA, senhaFraca } from "./comum.js";
import Precos from "./Precos.jsx";
import { DetalheReserva, NovaReserva } from "./ReservaModais.jsx";
import Usuarios from "./Usuarios.jsx";
import { desativarPush, isIOS, isStandalone, sincronizarPush } from "./push.js";
import PushBox from "./PushBox.jsx";
import { sb } from "./sb.js";



// ======================================================================= LOGIN
function Login({ msg }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [aviso, setAviso] = useState(msg ? { t: "err", m: msg } : null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (msg) setAviso({ t: "err", m: msg });
  }, [msg]);

  async function entrar(e) {
    e.preventDefault();
    setAviso(null);
    setBusy(true);
    try {
      await DB.login(sb, email, senha);
    } catch (ex) {
      const s = String(ex.code || "") + " " + ex.message;
      setAviso({
        t: "err",
        m: /rate|too many|429/i.test(s)
          ? 'Muitas tentativas. Por segurança, espere alguns minutos ou use "Esqueci minha senha".'
          : /invalid|credential|banned|400/i.test(s)
            ? "E-mail ou senha incorretos."
            : /fetch|network/i.test(s)
              ? "Sem conexão. Verifique a internet e tente de novo."
              : "Não foi possível entrar agora. Tente de novo.",
      });
    } finally {
      setBusy(false);
    }
  }
  async function esqueci() {
    if (!email.trim()) return setAviso({ t: "err", m: 'Digite seu e-mail no campo acima e clique de novo em "Esqueci minha senha".' });
    try {
      await DB.resetPassword(sb, email);
      setAviso({ t: "ok", m: "Se esse e-mail tiver acesso, enviamos um link para criar uma nova senha. Veja também a caixa de spam." });
    } catch (ex) {
      setAviso({ t: "err", m: /rate|429/i.test(String(ex.code) + ex.message) ? "Muitos e-mails enviados. Espere um pouco e tente de novo." : "Não foi possível enviar agora. Tente de novo em instantes." });
    }
  }
  return (
    <section className="login-view">
      <form className="login-card" onSubmit={entrar}>
        <img src="/assets/logo.png?v=2" alt="Pousada Encanto do Sol" />
        <h1>Painel de reservas</h1>
        {aviso && <div className={aviso.t === "ok" ? "okmsg" : "err"}>{aviso.m}</div>}
        <div className="field"><label htmlFor="lEmail">E-mail</label><input id="lEmail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="lPass">Senha</label><input id="lPass" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} /></div>
        <button className="btn btn-sun" style={{ width: "100%" }} disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
        <p style={{ marginTop: 10, textAlign: "center" }}><button type="button" className="linkbtn" onClick={esqueci}>Esqueci minha senha</button></p>
        <p style={{ marginTop: 14, textAlign: "center" }}><a href="/" className="hint">← Voltar ao site</a></p>
      </form>
    </section>
  );
}

/** Chegou pelo link do e-mail "esqueci minha senha" */
function NovaSenha({ onPronto }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  async function salvar(e) {
    e.preventDefault();
    if (senhaFraca(a)) return setErro(SENHA_REGRA);
    if (a !== b) return setErro("As duas senhas não são iguais.");
    setBusy(true);
    const { error } = await sb.auth.updateUser({ password: a });
    setBusy(false);
    if (error) return setErro(/same|different/i.test(error.message) ? "A nova senha precisa ser diferente da anterior." : "Não foi possível salvar: " + error.message);
    history.replaceState(null, "", "/admin/");
    onPronto();
  }
  return (
    <section className="login-view">
      <form className="login-card" onSubmit={salvar}>
        <img src="/assets/logo.png?v=2" alt="Pousada Encanto do Sol" />
        <h1>Criar nova senha</h1>
        {erro && <div className="err">{erro}</div>}
        <div className="field"><label htmlFor="n1">Nova senha</label><input id="n1" type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} /><span className="hint">{SENHA_REGRA}</span></div>
        <div className="field"><label htmlFor="n2">Repita a nova senha</label><input id="n2" type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} /></div>
        <button className="btn btn-sun" style={{ width: "100%" }} disabled={busy}>Salvar nova senha</button>
      </form>
    </section>
  );
}

function TrocarSenha({ user, onClose }) {
  const toast = useToast();
  const [f, setF] = useState({ atual: "", nova: "", nova2: "" });
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  async function salvar(e) {
    e.preventDefault();
    if (!f.atual) return setErro("Digite a senha atual.");
    if (senhaFraca(f.nova)) return setErro(SENHA_REGRA);
    if (f.nova !== f.nova2) return setErro("As duas senhas novas não são iguais.");
    if (f.nova === f.atual) return setErro("A nova senha precisa ser diferente da atual.");
    setBusy(true);
    try {
      await DB.changePassword(sb, user.email, f.atual, f.nova);
      toast("Senha alterada!");
      onClose();
    } catch (ex) {
      setErro(ex.code === "wrong-password" ? "Senha atual incorreta." : /rate|429/i.test(ex.message) ? "Muitas tentativas. Espere alguns minutos." : "Não foi possível trocar a senha agora.");
    } finally {
      setBusy(false);
    }
  }
  const campo = (k, label, ac) => (
    <div className="field"><label htmlFor={"pw" + k}>{label}</label><input id={"pw" + k} type="password" autoComplete={ac} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />{k === "nova" && <span className="hint">{SENHA_REGRA}</span>}</div>
  );
  return (
    <Modal open onClose={onClose} title="Trocar minha senha">
      <form onSubmit={salvar} noValidate>
        {erro && <div className="err">{erro}</div>}
        {campo("atual", "Senha atual", "current-password")}
        {campo("nova", "Nova senha", "new-password")}
        {campo("nova2", "Repita a nova senha", "new-password")}
        <button className="btn btn-sun" style={{ width: "100%" }} type="submit" disabled={busy}>Salvar nova senha</button>
      </form>
    </Modal>
  );
}

// ======================================================================= INSTALAR
function useInstalar() {
  const [prompt, setPrompt] = useState(null);
  const [instalado, setInstalado] = useState(isStandalone());
  useEffect(() => {
    const onBip = (e) => {
      e.preventDefault();
      setPrompt(e);
    };
    const onInst = () => setInstalado(true);
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInst);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInst);
    };
  }, []);
  return { instalado, podeInstalar: !instalado && (!!prompt || isIOS()), instalar: prompt ? () => prompt.prompt().then(() => setPrompt(null)) : null };
}

// ======================================================================= PAINEL (logado)
const ABAS = [
  ["painel", "grid", "Painel"],
  ["reservas", "list", "Reservas"],
  ["calendario", "calendar", "Calendário"],
  ["chales", "home", "Chalés"],
  ["precos", "star", "Preços"],
  ["usuarios", "lock", "Usuários"],
];
const IDLE_MS = 2 * 60 * 60 * 1000;

function Shell({ user }) {
  const toast = useToast();
  const [tab, setTab] = useState(() => (ABAS.some(([k]) => location.hash === "#" + k) ? location.hash.slice(1) : "painel"));
  const [chales, setChales] = useState([]);
  const [reservas, setReservas] = useState([]);
  const [modal, setModal] = useState(null); // { tipo: "detalhe"|"nova"|"senha"|"push"|"ios", ... }
  const [filtro, setFiltro] = useState({ status: "todas", chale: "", q: "" });
  const vistas = useRef(null);
  const abrirId = useRef(null);
  const inst = useInstalar();

  const loadChales = useCallback(async () => {
    try {
      setChales(await DB.listChales(sb));
    } catch (e) {
      console.error(e);
      toast("Erro ao carregar chalés.", "err");
    }
  }, [toast]);

  const loadReservas = useCallback(async () => {
    try {
      const list = await DB.listReservas(sb);
      if (vistas.current) {
        const novas = list.filter((r) => r.status === "pendente" && r.origem === "site" && !vistas.current.has(r.id));
        if (novas.length) toast(`Nova pré-reserva de ${novas[0].nome}!`, "warn");
      }
      vistas.current = new Set(list.map((r) => r.id));
      setReservas(list);
      if (abrirId.current && list.some((r) => r.id === abrirId.current)) {
        setModal({ tipo: "detalhe", id: abrirId.current });
        abrirId.current = null;
      }
    } catch (e) {
      console.error(e);
      toast("Sem permissão para ler reservas.", "err");
    }
  }, [toast]);

  // dados + tempo real
  useEffect(() => {
    loadChales();
    loadReservas();
    let t;
    const unsub = DB.subscribeReservas(sb, () => {
      clearTimeout(t);
      t = setTimeout(loadReservas, 250);
    });
    // voltou para o app (celular): atualiza
    const onVis = () => document.visibilityState === "visible" && loadReservas();
    document.addEventListener("visibilitychange", onVis);
    // segurança extra: se a conexão em tempo real cair sem avisar, atualiza a cada 1 min com a tela aberta
    const poll = setInterval(() => document.visibilityState === "visible" && loadReservas(), 60000);
    return () => {
      unsub();
      clearTimeout(t);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loadChales, loadReservas]);

  // abrir reserva vinda da notificação (#reserva=<id>) e mensagens do service worker
  useEffect(() => {
    const lerHash = () => {
      const m = /#reserva=([\w-]+)/.exec(location.hash);
      if (m) {
        abrirId.current = m[1];
        setTab("reservas");
        history.replaceState(null, "", "/admin/#reservas");
        loadReservas();
      }
    };
    lerHash();
    window.addEventListener("hashchange", lerHash);
    const onMsg = (e) => {
      if (e.data?.tipo === "push") loadReservas();
      if (e.data?.tipo === "abrir") {
        const m = /#reserva=([\w-]+)/.exec(e.data.url || "");
        if (m) {
          abrirId.current = m[1];
          setTab("reservas");
          loadReservas();
        }
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    if ("clearAppBadge" in navigator) navigator.clearAppBadge().catch(() => {});
    return () => {
      window.removeEventListener("hashchange", lerHash);
      navigator.serviceWorker?.removeEventListener("message", onMsg);
    };
  }, [loadReservas]);

  // sai sozinho depois de 2 h sem uso — só no navegador; no app instalado o login fica (para continuar recebendo os avisos)
  useEffect(() => {
    if (isStandalone()) return;
    let t;
    const arm = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        toast("Sessão encerrada por inatividade.", "warn");
        await DB.logout(sb);
      }, IDLE_MS);
    };
    const evs = ["click", "keydown", "touchstart"];
    evs.forEach((ev) => document.addEventListener(ev, arm, { passive: true }));
    arm();
    return () => {
      clearTimeout(t);
      evs.forEach((ev) => document.removeEventListener(ev, arm));
    };
  }, [toast]);

  const irPara = (t) => {
    setTab(t);
    history.replaceState(null, "", "/admin/#" + t);
    window.scrollTo({ top: 0 });
  };

  const sair = async () => {
    try {
      await desativarPush(sb, { cancelarNoNavegador: false }); // este aparelho para de receber avisos de quem saiu
    } catch {}
    await DB.logout(sb);
  };

  const pend = reservas.filter((r) => r.status === "pendente").length;
  useEffect(() => {
    document.title = (pend ? `(${pend}) ` : "") + "Painel · Pousada Encanto do Sol";
  }, [pend]);

  // ações sobre reservas (usadas nas abas e nos modais)
  const acoes = {
    detalhe: (r) => setModal({ tipo: "detalhe", id: r.id }),
    nova: (pre = {}) => (chales.length ? setModal({ tipo: "nova", ...pre }) : toast("Cadastre um chalé primeiro.", "warn")),
    status: async (r, status) => {
      if (status !== "cancelada" && r.status === "cancelada") {
        const c = findConflict(reservas, r.chaleId, r.checkIn, r.checkOut, r.id);
        if (c) return toast(`Conflito: as datas já estão ocupadas (${c.nome || "Bloqueio"}).`, "err");
      }
      try {
        await DB.setReservaStatus(sb, r, status);
        toast(status === "confirmada" ? "Reserva confirmada! Avise o hóspede pelo WhatsApp." : status === "cancelada" ? "Reserva cancelada e datas liberadas." : "Reserva reativada.");
        setModal(null);
        loadReservas();
      } catch (e) {
        toast(e.message, "err");
      }
    },
    cancelar: (r) => confirm(`Cancelar a reserva de ${r.nome}? As datas serão liberadas no site.`) && acoes.status(r, "cancelada"),
    excluir: async (r) => {
      if (!confirm(`Excluir DEFINITIVAMENTE ${r.status === "bloqueio" ? "este bloqueio" : "a reserva de " + r.nome}?`)) return;
      try {
        await DB.deleteReserva(sb, r);
        toast("Excluída.");
        setModal(null);
        loadReservas();
      } catch (e) {
        toast(e.message, "err");
      }
    },
  };

  const ctx = { sb, user, chales, reservas, loadChales, loadReservas, acoes, filtro, setFiltro, irPara };
  const detalhe = modal?.tipo === "detalhe" ? reservas.find((r) => r.id === modal.id) : null;

  return (
    <div>
      <header className="adm-top">
        <div className="adm-bar">
          <a className="adm-brand" href="/" title="Ver site"><img src="/assets/logo-small.png?v=2" alt="" /><span>Painel</span></a>
          <nav className="tabs">
            {ABAS.map(([k, ic, label]) => (
              <button key={k} className={tab === k ? "on" : ""} onClick={() => irPara(k)}>
                <Icon name={ic} size={18} /> {label} {k === "reservas" && pend > 0 && <span className="cnt">{pend}</span>}
              </button>
            ))}
          </nav>
          <div className="adm-user">
            <span>{user.email}</span>
            {inst.podeInstalar && (
              <button className="btn btn-sun btn-sm" onClick={() => (inst.instalar ? inst.instalar() : setModal({ tipo: "ios" }))} title="Instalar o painel como app">
                <Icon name="plus" size={16} /> Instalar app
              </button>
            )}
            <button className="btn btn-ghost btn-sm" onClick={() => setModal({ tipo: "push" })} title="Notificações"><Icon name="mail" size={16} /> Avisos</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setModal({ tipo: "senha" })}><Icon name="lock" size={16} /> Minha senha</button>
            <button className="btn btn-ghost btn-sm" onClick={sair}><Icon name="logout" size={16} /> Sair</button>
          </div>
        </div>
      </header>

      <main className="adm-main">
        {tab === "painel" && <Painel ctx={ctx} />}
        {tab === "reservas" && <Reservas ctx={ctx} />}
        {tab === "calendario" && <Calendario ctx={ctx} />}
        {tab === "chales" && <Chales ctx={ctx} />}
        {tab === "precos" && <Precos ctx={ctx} />}
        {tab === "usuarios" && <Usuarios ctx={ctx} />}
      </main>

      {detalhe && <DetalheReserva r={detalhe} ctx={ctx} onClose={() => setModal(null)} />}
      {modal?.tipo === "nova" && <NovaReserva pre={modal} ctx={ctx} onClose={() => setModal(null)} />}
      {modal?.tipo === "senha" && <TrocarSenha user={user} onClose={() => setModal(null)} />}
      {modal?.tipo === "push" && (
        <Modal open onClose={() => setModal(null)} title="Notificações">
          <PushBox />
        </Modal>
      )}
      {modal?.tipo === "ios" && (
        <Modal open onClose={() => setModal(null)} title="Instalar o painel no iPhone">
          <ol className="passos">
            <li>Abra este painel no <b>Safari</b>.</li>
            <li>Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li>
            <li>Escolha <b>Adicionar à Tela de Início</b> e confirme.</li>
            <li>Abra o painel pelo novo ícone, entre e toque em <b>Avisos → Ativar notificações</b>.</li>
          </ol>
        </Modal>
      )}
    </div>
  );
}

// ======================================================================= RAIZ
export default function App() {
  const [st, setSt] = useState({ carregando: true, user: null, msg: "", recuperar: false });

  useEffect(() => {
    let vivo = true;
    const verificar = async (session) => {
      const u = session?.user;
      if (!u) return vivo && setSt((s) => ({ ...s, carregando: false, user: null }));
      const p = await DB.perfil(sb, u);
      if (!vivo) return;
      if (!p) {
        await sb.auth.signOut();
        return setSt({ carregando: false, user: null, msg: "Este usuário não tem permissão de administrador (ou o acesso foi bloqueado).", recuperar: false });
      }
      setSt((s) => ({ ...s, carregando: false, user: p, msg: "" }));
      sincronizarPush(sb);
    };
    const { data } = sb.auth.onAuthStateChange((evento, session) => {
      // o Supabase recomenda não chamar o banco dentro deste callback: agenda para logo depois
      setTimeout(() => {
        if (evento === "PASSWORD_RECOVERY") return setSt({ carregando: false, user: null, msg: "", recuperar: true });
        if (evento === "SIGNED_OUT") return setSt((s) => ({ ...s, carregando: false, user: null, recuperar: false }));
        if (evento === "INITIAL_SESSION" || evento === "SIGNED_IN" || evento === "USER_UPDATED") verificar(session);
      }, 0);
    });
    return () => {
      vivo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  if (st.recuperar) return <NovaSenha onPronto={() => setSt((s) => ({ ...s, recuperar: false }))} />;
  if (st.carregando) return <section className="login-view"><div className="login-card" style={{ textAlign: "center" }}><img src="/assets/logo.png?v=2" alt="" /><p className="muted">Carregando…</p></div></section>;
  if (!st.user) return <Login msg={st.msg} />;
  return <Shell user={st.user} />;
}
