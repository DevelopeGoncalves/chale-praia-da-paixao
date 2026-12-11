import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SITE } from "../lib/config.js";
import { createReserva, listChales, listOcupacao } from "../lib/db.js";
import { guestSummary, kidsLimit, maxAgeOf } from "../lib/guests.js";
import { fotoUrl, sbPublico } from "../lib/supabase.js";
import { addDays, brl, busyNights, camasTexto, dateBR, eachNight, guessIcon, maskPhone, minPreco, nightsBetween, priceBreakdown, seasonsOf, today, waLink } from "../lib/utils.js";
import GuestPicker, { guestsInicial, guestsValor } from "../components/GuestPicker.jsx";
import Icon from "../components/Icon.jsx";
import Modal from "../components/Modal.jsx";
import RangeCalendar from "../components/RangeCalendar.jsx";

const sb = sbPublico();
const comTempo = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("tempo esgotado")), ms))]);

function fmtWa(n) {
  const d = String(n).replace(/\D/g, "");
  return d.length >= 12 ? `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, -4)}-${d.slice(-4)}` : n;
}

/** Foto do chalé; se a miniatura não existir, usa a foto grande */
function Foto({ ref_, mini = false, alt = "", ...rest }) {
  const [src, setSrc] = useState(() => fotoUrl(ref_, mini));
  useEffect(() => {
    setSrc(fotoUrl(ref_, mini));
  }, [ref_, mini]);
  return <img src={src} alt={alt} loading="lazy" onError={() => mini && setSrc(fotoUrl(ref_, false))} {...rest} />;
}

// ------------------------------------------------------------------ topo
function Header() {
  const [open, setOpen] = useState(false);
  const fechar = () => setOpen(false);
  return (
    <header className="top">
      <div className="wrap">
        <a href="#inicio" className="brand">
          <img src="/assets/logo-small.png?v=2" alt="" />
          <span>Encanto do Sol</span>
        </a>
        <nav className={"nav" + (open ? " open" : "")} id="nav">
          <a href="#chales" onClick={fechar}>Chalés</a>
          <a href="#como" onClick={fechar}>Como reservar</a>
          <a href="#reservar" onClick={fechar}>Disponibilidade</a>
          <a href="#contato" onClick={fechar}>Contato</a>
          <a href="#reservar" className="btn btn-sun btn-sm" onClick={fechar}>Reservar agora</a>
        </nav>
        <button className="menu-btn" aria-label="Abrir menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </div>
    </header>
  );
}

// ------------------------------------------------------------------ capa com fotos em rodízio
const CAPAS = [
  { src: "/assets/capa-pousada-1.jpg", pos: "50% 40%", alt: "Fachada dos chalés coloridos da Pousada Encanto do Sol" },
  { src: "/assets/capa-pousada-2.jpg", pos: "50% 25%", alt: "Chalés da pousada com calçada e área ao redor" },
  { src: "/assets/capa-pousada-3.jpg", pos: "50% 40%", alt: "Fileira de chalés coloridos vista de lado" },
];
function HeroSlides() {
  const [cur, setCur] = useState(0);
  const [tick, setTick] = useState(0); // reinicia a contagem quando a pessoa troca a foto
  const start = useRef(null);
  useEffect(() => {
    const t = setInterval(() => !document.hidden && setCur((c) => (c + 1) % CAPAS.length), 5500);
    return () => clearInterval(t);
  }, [tick]);
  const go = (i) => {
    setCur((i + CAPAS.length) % CAPAS.length);
    setTick((t) => t + 1);
  };
  return (
    <div
      className="hero-slides"
      role="region"
      aria-label="Fotos da pousada"
      onPointerDown={(e) => !e.target.closest("button") && (start.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        if (!start.current) return;
        const dx = e.clientX - start.current.x;
        const dy = e.clientY - start.current.y;
        start.current = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(cur + (dx < 0 ? 1 : -1));
      }}
      onPointerCancel={() => (start.current = null)}
    >
      {CAPAS.map((c, k) => (
        <img key={c.src} className={k === cur ? "on" : ""} src={c.src} alt={c.alt} style={{ objectPosition: c.pos }} fetchPriority={k ? "auto" : "high"} loading={k ? "lazy" : "eager"} />
      ))}
      <div className="dots">
        {CAPAS.map((_, k) => (
          <button key={k} type="button" aria-label={`Ver foto ${k + 1}`} className={k === cur ? "on" : ""} onClick={() => go(k)} />
        ))}
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="hero" style={{ padding: 0 }}>
      <div className="wrap">
        <div>
          <span className="eyebrow">Pé na areia · Praia da Paixão</span>
          <h1>
            Seu refúgio<em>de tranquilidade</em>
          </h1>
          <p className="lead">
            Desconecte-se da rotina e aproveite dias de tranquilidade, conforto e momentos especiais. Um espaço pensado para você relaxar, aproveitar a companhia de quem ama e criar boas lembranças. Escolha seu chalé, confira as datas disponíveis e faça sua reserva!
          </p>
          <div className="hero-cta">
            <a href="#reservar" className="btn btn-sun">Ver disponibilidade</a>
            <a href="#chales" className="btn btn-ghost">Conhecer os chalés</a>
          </div>
          <div className="hero-badges">
            <span className="chip"><Icon name="clock" size={16} /> Check-in {SITE.checkInHora}</span>
            <span className="chip"><Icon name="clock" size={16} /> Check-out {SITE.checkOutHora}</span>
            <span className="chip"><Icon name="shield" size={16} /> Reserva segura</span>
          </div>
        </div>
        <HeroSlides />
      </div>
      <div className="waves" aria-hidden="true">
        <svg className="w1" viewBox="0 0 2880 100" preserveAspectRatio="none">
          <path fill="#2b6ca3" fillOpacity=".55" d="M0 45C180 5 360 85 540 45s360-40 540 0 360 40 540 0 360-40 540 0 360 40 540 0 180-20 180-20V100H0Z" />
        </svg>
        <svg className="w2" viewBox="0 0 2880 100" preserveAspectRatio="none">
          <path fill="#fffaf0" d="M0 65C240 25 480 105 720 65s480-40 720 0 480 40 720 0 480-40 720 0V100H0Z" />
        </svg>
      </div>
    </section>
  );
}

function Destaques() {
  const d = [
    ["wave", "Pertinho do mar", "Areia e ondas a poucos passos da sua porta."],
    ["leaf", "Natureza por perto", "Coqueiros, verde e muito silêncio."],
    ["sun", "Pôr do sol", "Rede na varanda e o céu em chamas."],
  ];
  return (
    <>
      <section className="destaques" aria-label="Destaques">
        <div className="wrap dest-grid">
          {d.map(([ic, t, p]) => (
            <div className="dest" key={t}>
              <div className="bubble"><Icon name={ic} size={30} /></div>
              <h3>{t}</h3>
              <p>{p}</p>
            </div>
          ))}
        </div>
      </section>
      <div className="tabua" />
    </>
  );
}

// ------------------------------------------------------------------ chalés
const chipsDoCard = (c) => ((c.comodidades || []).length ? c.comodidades : (c.destaques || []).map((d) => d.texto));

function ChaleCard({ c, onDet, onBook }) {
  return (
    <article className="card">
      <div className="card-img">
        {c.fotos?.[0] ? (
          <Foto ref_={c.fotos[0]} mini alt={c.nome} />
        ) : (
          <div className="ph"><Icon name="home" size={44} />{c.nome}</div>
        )}
        <span className="tag">até {c.capacidade} pessoas</span>
      </div>
      <div className="card-body">
        <h3>{c.nome}</h3>
        <div className="meta">
          <span><Icon name="users" size={17} /> {c.capacidade} hóspedes</span>
          <span><Icon name="bed" size={17} /> {c.quartos} {c.quartos > 1 ? "quartos" : "quarto"}</span>
        </div>
        {camasTexto(c) && <p className="camas"><Icon name="bed" size={16} /> {camasTexto(c)}</p>}
        <p>{c.descricao}</p>
        <div className="amen">{chipsDoCard(c).map((a, i) => <span key={i}>{a}</span>)}</div>
        <div className="card-foot">
          <div className="price"><small>a partir de</small><b>{brl(minPreco(c))} <span>/ noite</span></b></div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-ghost btn-sm" onClick={onDet}>Detalhes</button>
            <button className="btn btn-sun btn-sm" onClick={onBook}>Reservar</button>
          </div>
        </div>
      </div>
    </article>
  );
}

function Comodidades({ c }) {
  const dest = (c.destaques || []).filter((d) => d.texto);
  const cats = (c.categorias || []).filter((k) => k.titulo && (k.itens || []).length);
  const li = (ic, t, k) => (
    <li key={k}><span className="di"><Icon name={ic} size={20} /></span><span>{t}</span></li>
  );
  return (
    <>
      {dest.length > 0 && <ul className="dest-list">{dest.map((d, i) => li(d.icone || guessIcon(d.texto), d.texto, i))}</ul>}
      {cats.length > 0 && (
        <>
          <h4 className="mh">Comodidades do chalé</h4>
          {cats.map((k, i) => (
            <div className="cat" key={i}>
              <h5><span className="di"><Icon name={k.icone || guessIcon(k.titulo)} size={20} /></span>{k.titulo}</h5>
              <ul>{k.itens.map((it, j) => <li key={j}>{it}</li>)}</ul>
            </div>
          ))}
        </>
      )}
      {!dest.length && !cats.length && (c.comodidades || []).length > 0 && (
        <>
          <h4 className="mh">O que tem no chalé</h4>
          <ul className="dest-list">{c.comodidades.map((a, i) => li(guessIcon(a), a, i))}</ul>
        </>
      )}
    </>
  );
}

function Periodos({ c }) {
  const hoje = today();
  const temps = seasonsOf(c).filter((t) => t.fim >= hoje).sort((a, b) => a.inicio.localeCompare(b.inicio));
  if (!temps.length) return null;
  return (
    <>
      <h4 className="mh">Valores por noite</h4>
      <ul className="seasons">
        <li><span>Diária padrão</span><b>{brl(c.preco)}</b></li>
        {temps.map((t) => (
          <li key={t.id}><span>{t.nome ? t.nome + " · " : ""}{dateBR(t.inicio)} a {dateBR(t.fim)}</span><b>{brl(t.preco)}</b></li>
        ))}
      </ul>
    </>
  );
}

function Detalhes({ c, onClose, onBook }) {
  const video = useRef(null);
  const fechar = () => {
    video.current?.pause(); // para o vídeo ao fechar
    onClose();
  };
  if (!c) return null;
  const kl = kidsLimit(c);
  return (
    <Modal open onClose={fechar} title={c.nome}>
      {(c.fotos || []).length > 0 && (
        <>
          <div className="gallery" aria-label={`Fotos do ${c.nome}`}>
            {c.fotos.map((f, i) => <Foto key={i} ref_={f} alt={c.nome} loading="eager" />)}
          </div>
          {c.fotos.length > 1 && <p className="hint gal-hint">Arraste para o lado para ver todas as fotos →</p>}
        </>
      )}
      <div className="meta" style={{ marginBottom: 10 }}>
        <span><Icon name="users" size={17} /> até {c.capacidade} hóspedes{kl < c.capacidade - 1 ? ` (até ${kl} criança${kl === 1 ? "" : "s"})` : ""}</span>
        <span><Icon name="bed" size={17} /> {c.quartos} {c.quartos > 1 ? "quartos" : "quarto"}</span>
      </div>
      {camasTexto(c) && <p className="camas"><Icon name="bed" size={16} /> {camasTexto(c)}</p>}
      {c.descricao && <p style={{ color: "var(--muted)", marginBottom: 12 }}>{c.descricao}</p>}
      <Comodidades c={c} />
      <Periodos c={c} />
      <div className="card-foot">
        <div className="price"><small>{seasonsOf(c).length ? "a partir de" : "diária"}</small><b>{brl(minPreco(c))}</b></div>
        <button className="btn btn-sun" onClick={() => { fechar(); onBook(c.id); }}>Reservar este chalé</button>
      </div>
      {SITE.videoChales && (
        <div className="tour">
          <h4>Conheça por dentro</h4>
          <video ref={video} src={SITE.videoChales} poster={SITE.videoPoster || undefined} controls playsInline preload="none" />
        </div>
      )}
    </Modal>
  );
}

function Como() {
  return (
    <>
      <section className="steps-sec" id="como">
        <div className="wrap">
          <div className="sec-head">
            <span className="eyebrow">Simples e rápido</span>
            <h2>Como reservar</h2>
            <p className="lead">Sem burocracia: você faz a pré-reserva aqui e a gente confirma direto com você.</p>
          </div>
          <div className="steps">
            <div className="step"><h3>Escolha chalé e datas</h3><p>Veja no calendário os dias livres e selecione entrada e saída.</p></div>
            <div className="step"><h3>Envie seus dados</h3><p>Preencha nome e WhatsApp. Sua pré-reserva fica guardada para você.</p></div>
            <div className="step"><h3>Confirme com a gente</h3><p>Combinamos o sinal pelo WhatsApp e sua reserva é confirmada. Só chegar!</p></div>
          </div>
        </div>
      </section>
      <div className="tabua" />
    </>
  );
}

// ------------------------------------------------------------------ reserva
const SENT_KEY = "cpp_envios";
function recentSends() {
  try {
    return JSON.parse(localStorage.getItem(SENT_KEY) || "[]").filter((t) => Date.now() - t < 3600000);
  } catch {
    return [];
  }
}
function markSent() {
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify([...recentSends(), Date.now()]));
  } catch {}
}

function Sucesso({ d, onAgain }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);
  const msg = `Olá! Acabei de fazer uma pré-reserva pelo site:\n\n🏠 ${d.chaleNome}\n📅 ${dateBR(d.checkIn)} a ${dateBR(d.checkOut)} (${d.noites} noite${d.noites > 1 ? "s" : ""})\n👥 ${guestSummary(d)}\n💰 Total: ${brl(d.total)}\n👤 ${d.nome}\n\nPode confirmar para mim?`;
  return (
    <div className="ok-box" ref={ref}>
      <div className="badge"><Icon name="check" size={38} /></div>
      <h3>Pré-reserva enviada!</h3>
      <p>Obrigado, {d.nome.split(" ")[0]}! Para agilizar, avise a gente pelo WhatsApp e combinamos o sinal para confirmar suas datas.</p>
      <div className="resumo">
        <div className="ln"><span>Chalé</span><span>{d.chaleNome}</span></div>
        <div className="ln"><span>Período</span><span>{dateBR(d.checkIn)} → {dateBR(d.checkOut)}</span></div>
        <div className="ln"><span>Hóspedes</span><span>{guestSummary(d)}</span></div>
        <div className="ln tot"><span>Total</span><b>{brl(d.total)}</b></div>
      </div>
      <a className="btn btn-palm" style={{ width: "100%", marginBottom: 10 }} target="_blank" rel="noopener" href={waLink(SITE.whatsapp, msg)}>
        <Icon name="chat" /> Confirmar pelo WhatsApp
      </a>
      <button className="btn btn-ghost" style={{ width: "100%" }} onClick={onAgain}>Fazer outra reserva</button>
    </div>
  );
}

function Reserva({ chales, ocup, chaleId, setChaleId, reloadChales, refreshOcup }) {
  const c = chales.find((x) => x.id === chaleId) || null;
  const [range, setRange] = useState({ checkIn: null, checkOut: null });
  const [guests, setGuests] = useState(() => guestsInicial(2));
  const [form, setForm] = useState({ nome: "", tel: "", email: "", obs: "", site: "" });
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [ok, setOk] = useState(null);
  const abertoEm = useRef(Date.now());
  const showPets = SITE.aceitaPets !== false;

  const busy = useMemo(() => (c ? busyNights(ocup, c.id) : new Set()), [ocup, c]);
  // troca de chalé: limpa as datas
  useEffect(() => {
    setRange({ checkIn: null, checkOut: null });
  }, [chaleId]);
  // datas ficaram ocupadas (outra pessoa reservou): limpa a seleção
  useEffect(() => {
    if (range.checkIn && range.checkOut && eachNight(range.checkIn, range.checkOut).some((d) => busy.has(d))) setRange({ checkIn: null, checkOut: null });
  }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const { checkIn, checkOut } = range;
  const n = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  const bd = c && n ? priceBreakdown(c, checkIn, checkOut) : null;
  const campo = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: k === "tel" ? maskPhone(e.target.value) : e.target.value }) });

  async function enviar(e) {
    e.preventDefault();
    setErro("");
    const nome = form.nome.trim();
    const tel = form.tel.trim();
    const email = form.email.trim();
    if (form.site || Date.now() - abertoEm.current < 3000) return setErro("Não foi possível enviar agora. Tente novamente em alguns segundos.");
    if (recentSends().length >= 3) return setErro("Você já enviou várias pré-reservas na última hora. Fale com a gente pelo WhatsApp!");
    if (!c) return setErro("Escolha um chalé.");
    if (!checkIn || !checkOut) return setErro("Selecione a data de entrada e de saída no calendário.");
    if (n < SITE.minNoites) return setErro(`Mínimo de ${SITE.minNoites} noite(s).`);
    if (n > (SITE.maxNoites || 30)) return setErro(`Pelo site o máximo é ${SITE.maxNoites || 30} noites. Para estadias maiores, chame no WhatsApp.`);
    if (checkIn > addDays(today(), 729)) return setErro("Ainda não abrimos reservas para essa data. Chame no WhatsApp!");
    if (nome.length < 3) return setErro("Informe seu nome completo.");
    if (tel.replace(/\D/g, "").length < 10) return setErro("Informe um WhatsApp válido com DDD.");
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErro("E-mail inválido (ou deixe em branco).");
    const g = guestsValor(guests, showPets);
    if (!g.completo) return setErro("Informe a idade de cada criança.");

    setEnviando(true);
    const dados = {
      chaleId: c.id, chaleNome: c.nome, checkIn, checkOut, noites: n, hospedes: g.hospedes, adultos: g.adultos, criancas: g.criancas, pets: g.pets,
      nome, telefone: tel, email, obs: form.obs.trim(), total: bd.total,
    };
    try {
      const r = await createReserva(sb, dados);
      markSent();
      setOk({ ...dados, total: r?.total ?? dados.total });
      setForm({ nome: "", tel: "", email: "", obs: "", site: "" });
      setGuests(guestsInicial(2));
      setRange({ checkIn: null, checkOut: null });
      refreshOcup();
    } catch (ex) {
      console.error(ex);
      setErro(ex.message);
      if (ex.code === "conflito") refreshOcup();
      if (ex.code === "chale_mudou") reloadChales();
    } finally {
      setEnviando(false);
    }
  }

  const line = (a, b, k) => (
    <div className="ln" key={k}><span>{a}</span><span>{b}</span></div>
  );

  return (
    <div className="book" id="bookArea">
      <div>
        <div className="panel">
          <h3><span className="n">1</span> Escolha o chalé</h3>
          <div className="pick">
            {chales.map((x) => (
              <label key={x.id}>
                <input type="radio" name="chale" value={x.id} checked={x.id === chaleId} onChange={() => setChaleId(x.id)} />
                <span className="opt">
                  <b>{x.nome}</b>
                  <small>{seasonsOf(x).length ? "a partir de " : ""}{brl(minPreco(x))} / noite · {x.capacidade} pessoas</small>
                </span>
              </label>
            ))}
          </div>
        </div>
        <div className="panel">
          <h3><span className="n">2</span> Escolha as datas</h3>
          <RangeCalendar value={range} busy={busy} onChange={setRange} />
          <div className="range-box">
            <div><small>Entrada</small><b>{checkIn ? dateBR(checkIn) : "—"}</b></div>
            <div><small>Saída</small><b>{checkOut ? dateBR(checkOut) : "—"}</b></div>
          </div>
          <p className="note"><Icon name="clock" size={16} /> <span>Entrada a partir das {SITE.checkInHora} · saída até as {SITE.checkOutHora}.</span></p>
        </div>
      </div>

      <div className="panel" id="formPanel" style={{ position: "sticky", top: 84 }}>
        {ok ? (
          <Sucesso d={ok} onAgain={() => setOk(null)} />
        ) : (
          <div>
            <h3><span className="n">3</span> Seus dados</h3>
            <div className="resumo">
              {line("Chalé", c ? c.nome : "—", "c")}
              {line("Período", n ? `${dateBR(checkIn)} → ${dateBR(checkOut)}` : "—", "p")}
              {line("Noites", n || "—", "n")}
              {bd
                ? bd.groups.map((g, i) => line(`${g.noites} noite${g.noites > 1 ? "s" : ""} × ${brl(g.preco)}`, brl(g.noites * g.preco), "g" + i))
                : line("Diária", c ? `${seasonsOf(c).length ? "a partir de " : ""}${brl(minPreco(c))}` : "—", "d")}
              <div className="ln tot"><span>Total</span><b>{bd ? brl(bd.total) : "—"}</b></div>
            </div>
            {erro && <div className="err" role="alert">{erro}</div>}
            <form onSubmit={enviar} noValidate>
              {/* campo isca para robôs: pessoas não veem nem preenchem */}
              <div aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1, overflow: "hidden" }}>
                <label htmlFor="fSite">Não preencha</label>
                <input id="fSite" name="site" tabIndex={-1} autoComplete="off" {...campo("site")} />
              </div>
              <div className="field"><label htmlFor="fNome">Nome completo</label><input id="fNome" name="nome" autoComplete="name" required maxLength={100} {...campo("nome")} /></div>
              <div className="field"><label htmlFor="fTel">WhatsApp</label><input id="fTel" name="tel" inputMode="tel" autoComplete="tel" placeholder="(00) 00000-0000" required {...campo("tel")} /></div>
              <div className="field">
                <label>Hóspedes</label>
                <GuestPicker value={guests} onChange={setGuests} max={c?.capacidade || 2} maxKids={c ? kidsLimit(c) : null} maxAge={c ? maxAgeOf(c) : SITE.idadeCriancaPadrao ?? 17} showPets={showPets} />
              </div>
              <div className="field"><label htmlFor="fEmail">E-mail <span className="hint">(opcional)</span></label><input id="fEmail" name="email" type="email" autoComplete="email" maxLength={120} {...campo("email")} /></div>
              <div className="field"><label htmlFor="fObs">Observações <span className="hint">(opcional)</span></label><textarea id="fObs" name="obs" maxLength={500} placeholder="Horário previsto de chegada, pet, pedidos especiais…" {...campo("obs")} /></div>
              <button className="btn btn-sun" style={{ width: "100%" }} type="submit" disabled={enviando}>{enviando ? "Enviando…" : "Enviar pré-reserva"}</button>
              <p className="note"><Icon name="shield" size={16} /> <span>Isto é uma <b>pré-reserva</b>: nenhum pagamento é feito agora. Entraremos em contato pelo WhatsApp para combinar o sinal de {SITE.sinalPercent}% e confirmar.</span></p>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ contato
function Contato() {
  const temMapa = Number.isFinite(SITE.latitude) && Number.isFinite(SITE.longitude);
  const coord = `${SITE.latitude},${SITE.longitude}`;
  return (
    <section className="contato" id="contato">
      <div className="wrap contato-grid">
        <div>
          <span className="eyebrow">Fale com a gente</span>
          <h2 style={{ margin: "10px 0 12px" }}>Contato e localização</h2>
          <p className="lead">Dúvidas sobre datas, grupos grandes ou pacotes? Chama no WhatsApp.</p>
          <div className="info-list">
            {temMapa ? (
              <a href={`https://www.google.com/maps/search/?api=1&query=${coord}`} target="_blank" rel="noopener">
                <span className="ic"><Icon name="pin" /></span><span><small>Endereço · abrir no mapa</small><b>{SITE.endereco}</b></span>
              </a>
            ) : (
              <div><span className="ic"><Icon name="pin" /></span><span><small>Endereço</small><b>{SITE.endereco}</b></span></div>
            )}
            <a href={waLink(SITE.whatsapp)} target="_blank" rel="noopener">
              <span className="ic"><Icon name="chat" /></span><span><small>WhatsApp</small><b>{fmtWa(SITE.whatsapp)}</b></span>
            </a>
            {SITE.email && (
              <a href={`mailto:${SITE.email}`}><span className="ic"><Icon name="mail" /></span><span><small>E-mail</small><b>{SITE.email}</b></span></a>
            )}
            {SITE.instagram && (
              <a href={`https://instagram.com/${SITE.instagram}`} target="_blank" rel="noopener">
                <span className="ic"><Icon name="instagram" /></span><span><small>Instagram</small><b>@{SITE.instagram}</b></span>
              </a>
            )}
          </div>
        </div>
        <div className="map">
          {temMapa ? (
            <>
              <iframe src={`https://www.google.com/maps?q=${coord}&z=16&hl=pt-BR&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" title={`Localização da ${SITE.nome} no mapa`} />
              <a className="map-go btn btn-sun btn-sm" href={`https://www.google.com/maps/dir/?api=1&destination=${coord}`} target="_blank" rel="noopener">
                <Icon name="pin" size={16} /> Como chegar
              </a>
            </>
          ) : (
            <div className="ph"><Icon name="pin" size={40} /><br />Pé na areia da Praia da Paixão</div>
          )}
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ página
export default function App() {
  const [chales, setChales] = useState([]);
  const [ocup, setOcup] = useState([]);
  const [estado, setEstado] = useState("carregando"); // carregando | ok | erro
  const [chaleId, setChaleId] = useState(null);
  const [det, setDet] = useState(null);

  const carregar = useCallback(async () => {
    setEstado("carregando");
    try {
      const [cs, oc] = await comTempo(Promise.all([listChales(sb, { onlyActive: true }), listOcupacao(sb)]), 20000);
      setChales(cs);
      setOcup(oc);
      setChaleId((id) => (cs.some((c) => c.id === id) ? id : cs[0]?.id ?? null));
      setEstado("ok");
    } catch (e) {
      console.error(e);
      setEstado("erro");
    }
  }, []);
  useEffect(() => {
    carregar();
  }, [carregar]);

  const reloadChales = async () => {
    try {
      const cs = await listChales(sb, { onlyActive: true });
      setChales(cs);
      setChaleId((id) => (cs.some((c) => c.id === id) ? id : cs[0]?.id ?? null));
    } catch (e) {
      console.error(e);
    }
  };
  const refreshOcup = async () => {
    try {
      setOcup(await listOcupacao(sb));
    } catch (e) {
      console.error(e);
    }
  };
  const reservar = (id) => {
    setChaleId(id);
    document.getElementById("reservar")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      <Header />
      <main id="inicio">
        <Hero />
        <Destaques />
        <section id="chales">
          <div className="wrap">
            <div className="sec-head center">
              <span className="eyebrow">Nossas hospedagens</span>
              <h2>Escolha o seu chalé</h2>
              <p className="lead" style={{ marginInline: "auto" }}>Cada chalé tem seu charme. Veja capacidade, comodidades e valor da diária.</p>
            </div>
            <div className="chales-grid">
              {estado === "carregando" && <div className="empty">Carregando chalés…</div>}
              {estado === "erro" && (
                <div className="empty">
                  Não conseguimos carregar os chalés agora.
                  <br />
                  <button className="btn btn-sun btn-sm" type="button" style={{ margin: "12px 0" }} onClick={carregar}>Tentar de novo</button>
                  <br />
                  Ou chame a gente no WhatsApp!
                </div>
              )}
              {estado === "ok" && !chales.length && <div className="empty">Em breve novos chalés por aqui. Fale com a gente pelo WhatsApp!</div>}
              {estado === "ok" && chales.map((c) => <ChaleCard key={c.id} c={c} onDet={() => setDet(c.id)} onBook={() => reservar(c.id)} />)}
            </div>
          </div>
        </section>
        <Como />
        <section className="reserva" id="reservar">
          <div className="wrap">
            <div className="sec-head center">
              <span className="eyebrow">Reserva online</span>
              <h2>Garanta suas datas</h2>
              <p className="lead" style={{ marginInline: "auto" }}>Datas riscadas já estão ocupadas. Selecione a entrada e depois a saída.</p>
            </div>
            {estado === "ok" && chales.length > 0 && (
              <Reserva chales={chales} ocup={ocup} chaleId={chaleId} setChaleId={setChaleId} reloadChales={reloadChales} refreshOcup={refreshOcup} />
            )}
            {estado === "ok" && !chales.length && <div className="empty">Reservas online em breve. Chame no WhatsApp!</div>}
            {estado !== "ok" && <div className="empty">{estado === "erro" ? "Não foi possível carregar a disponibilidade. Chame no WhatsApp!" : "Carregando disponibilidade…"}</div>}
          </div>
        </section>
        <Contato />
      </main>
      <footer>
        <img src="/assets/logo-small.png?v=2" alt="" />
        <p>© {new Date().getFullYear()} Pousada Encanto do Sol · Todos os direitos reservados</p>
        <p style={{ marginTop: 6, opacity: 0.7 }}>Feito com carinho, pé na areia.</p>
        <p className="credito">Site desenvolvido por <a href="https://victorinoeng.com.br/" target="_blank" rel="noopener">Victorino Eng</a></p>
      </footer>
      <a className="fab" href={waLink(SITE.whatsapp, "Olá! Vim pelo site da Pousada Encanto do Sol e gostaria de informações.")} target="_blank" rel="noopener" aria-label="Falar no WhatsApp">
        <Icon name="chat" size={28} />
      </a>
      <Detalhes c={chales.find((x) => x.id === det)} onClose={() => setDet(null)} onBook={reservar} />
    </>
  );
}
