import { useState } from "react";
import { DESTAQUES_PADRAO } from "../lib/config.js";
import * as DB from "../lib/db.js";
import { kidsLimit, maxAgeOf } from "../lib/guests.js";
import { fotoUrl } from "../lib/supabase.js";
import { CHALE_ICONS, brl, seasonsOf } from "../lib/utils.js";
import Icon from "../components/Icon.jsx";
import Modal from "../components/Modal.jsx";
import { useToast } from "../components/Toast.jsx";
import { compressImage } from "./comum.js";

export default function Chales({ ctx }) {
  const { sb, chales, loadChales } = ctx;
  const toast = useToast();
  const [edit, setEdit] = useState(null); // null | {} (novo) | chalé

  async function excluir(c) {
    if (!confirm("Excluir este chalé? As reservas existentes continuam no histórico.")) return;
    try {
      await DB.deleteChale(sb, c.id);
      await DB.deleteFotos(sb, c.fotos || []);
      await loadChales();
      toast("Chalé excluído.");
    } catch (e) {
      toast(e.message, "err");
    }
  }

  return (
    <>
      <div className="pg-head">
        <h2>Chalés</h2>
        <div className="tools"><button className="btn btn-sun btn-sm" onClick={() => setEdit({})}><Icon name="plus" size={16} /> Novo chalé</button></div>
      </div>
      <div className="ch-list">
        {chales.length ? (
          chales.map((c) => (
            <div key={c.id} className={"ch " + (c.ativo === false ? "off" : "")}>
              <div className="pic" style={c.fotos?.[0] ? { backgroundImage: `url(${JSON.stringify(fotoUrl(c.fotos[0], true))})` } : undefined} />
              <div className="in">
                <h3>{c.nome}</h3>
                <p className="muted">
                  {c.capacidade} hóspedes (até {kidsLimit(c)} criança{kidsLimit(c) === 1 ? "" : "s"}) · {c.quartos} quarto(s) · <b>{brl(c.preco)}</b>/noite
                  {seasonsOf(c).length ? ` · ${seasonsOf(c).length} temporada(s)` : ""}
                </p>
                {c.ativo === false ? <span className="st st-cancelada">Oculto no site</span> : <span className="st st-confirmada">Visível no site</span>}
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => setEdit(c)}><Icon name="edit" size={15} /> Editar</button>
                  <button className="btn btn-sm" style={{ background: "#ffd2cf", color: "var(--hibisco)" }} title="Excluir" aria-label="Excluir" onClick={() => excluir(c)}><Icon name="trash" size={15} /></button>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="empty">Nenhum chalé cadastrado ainda. Clique em "Novo chalé".</div>
        )}
      </div>
      {edit && <ChaleForm c={edit} ctx={ctx} onClose={() => setEdit(null)} />}
    </>
  );
}

function IconSel({ value, onChange }) {
  return (
    <select aria-label="Ícone" value={value || ""} onChange={(e) => onChange(e.target.value)}>
      <option value="">Ícone automático</option>
      {CHALE_ICONS.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
    </select>
  );
}

function ChaleForm({ c, ctx, onClose }) {
  const { sb, chales, loadChales } = ctx;
  const toast = useToast();
  const novo = !c.id;
  const [f, setF] = useState(() => ({
    nome: c.nome || "", descricao: c.descricao || "", camasCasal: c.camasCasal || 0, camasSolteiro: c.camasSolteiro || 0,
    capacidade: c.capacidade || 2, maxCriancas: novo ? 1 : kidsLimit(c), idadeCrianca: maxAgeOf(c), quartos: c.quartos || 1,
    preco: c.preco ?? "", ordem: c.ordem || chales.length + 1, comodidades: (c.comodidades || []).join("\n"), ativo: c.ativo !== false, aplicarTodos: false,
  }));
  const [dest, setDest] = useState(() => (novo ? DESTAQUES_PADRAO : c.destaques || []).map((d) => ({ ...d })));
  const [cats, setCats] = useState(() => (c.categorias || []).map((k) => ({ icone: k.icone || "", titulo: k.titulo || "", itens: (k.itens || []).join("\n") })));
  // cada foto: { ref } (já salva) ou { blob, mini, url } (nova, ainda não enviada)
  const [fotos, setFotos] = useState(() => (c.fotos || []).map((ref) => ({ ref })));
  const [link, setLink] = useState("");
  const [msgFoto, setMsgFoto] = useState("");
  const [erro, setErro] = useState("");
  const [btn, setBtn] = useState("");
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  // camas -> máximo de pessoas (casal = 2, solteiro = 1)
  const camas = (patch) => {
    const nf = { ...f, ...patch };
    const n = (Number(nf.camasCasal) || 0) * 2 + (Number(nf.camasSolteiro) || 0);
    setF(n > 0 ? { ...nf, capacidade: n } : nf);
  };

  async function escolherFotos(e) {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    setMsgFoto("Preparando fotos…");
    for (const file of files) {
      try {
        const g = await compressImage(file);
        const m = await compressImage(file, 640, 150000);
        setFotos((l) => [...l, { blob: g.blob, url: g.url, mini: m.blob }]);
      } catch (ex) {
        console.error(ex);
        toast(`Não foi possível usar "${file.name}". Tente outra imagem (JPG ou PNG).`, "err");
      }
    }
    setMsgFoto("");
  }
  const moverFoto = (i, acao) =>
    setFotos((l) => {
      const n = l.slice();
      if (acao === "del") n.splice(i, 1);
      if (acao === "left") [n[i - 1], n[i]] = [n[i], n[i - 1]];
      if (acao === "cover") n.unshift(...n.splice(i, 1));
      return n;
    });

  async function salvar(e) {
    e.preventDefault();
    if (f.nome.trim().length < 2) return setErro("Informe o nome.");
    setErro("");
    const lines = (v) => v.split("\n").map((s) => s.trim()).filter(Boolean);
    try {
      const novas = fotos.filter((p) => p.blob).length;
      let feitas = 0;
      const refs = [];
      for (const p of fotos) {
        if (p.blob) {
          setBtn(`Enviando fotos… ${++feitas}/${novas}`);
          refs.push(await DB.uploadFoto(sb, p.blob, p.mini));
        } else refs.push(p.ref);
      }
      setBtn("Salvando…");
      const destOk = dest.filter((d) => (d.texto || "").trim());
      const catsOk = cats.map((k) => ({ icone: k.icone, titulo: k.titulo, itens: lines(k.itens) }));
      const salvoId = await DB.saveChale(sb, {
        id: c.id, destaques: destOk, categorias: catsOk, nome: f.nome.trim(), descricao: f.descricao.trim(), capacidade: f.capacidade, maxCriancas: f.maxCriancas,
        idadeCrianca: f.idadeCrianca, camasCasal: f.camasCasal, camasSolteiro: f.camasSolteiro, quartos: f.quartos, preco: f.preco, temporadas: c.temporadas,
        ordem: f.ordem, comodidades: lines(f.comodidades), fotos: refs, ativo: f.ativo,
      });
      await DB.deleteFotos(sb, (c.fotos || []).filter((r) => !refs.includes(r)));
      if (f.aplicarTodos) {
        setBtn("Aplicando aos outros chalés…");
        for (const o of chales) if (o.id !== salvoId) await DB.saveChale(sb, { ...o, destaques: destOk, categorias: catsOk });
      }
      await loadChales();
      toast("Chalé salvo!");
      onClose();
    } catch (ex) {
      console.error(ex);
      setErro("Erro ao salvar: " + ex.message);
    } finally {
      setBtn("");
    }
  }

  const num = (k, props) => <input type="number" value={f[k]} onChange={(e) => (k === "camasCasal" || k === "camasSolteiro" ? camas({ [k]: e.target.value }) : set({ [k]: e.target.value }))} {...props} />;

  return (
    <Modal open onClose={onClose} title={novo ? "Novo chalé" : "Editar chalé"} wide>
      <form onSubmit={salvar} noValidate>
        {erro && <div className="err">{erro}</div>}
        <div className="field"><label>Nome do chalé</label><input value={f.nome} maxLength={80} required onChange={(e) => set({ nome: e.target.value })} /></div>
        <div className="field"><label>Descrição</label><textarea maxLength={600} value={f.descricao} onChange={(e) => set({ descricao: e.target.value })} /></div>
        <div className="mod-grid">
          <div className="field"><label>Camas de casal</label>{num("camasCasal", { min: 0, max: 10 })}</div>
          <div className="field"><label>Camas de solteiro</label>{num("camasSolteiro", { min: 0, max: 20 })}<span className="hint">Ao mudar as camas, o máximo de pessoas é recalculado (casal = 2, solteiro = 1). Você pode ajustar depois.</span></div>
          <div className="field"><label>Máximo de pessoas</label>{num("capacidade", { min: 1, max: 50 })}<span className="hint">Adultos + crianças</span></div>
          <div className="field"><label>Máximo de crianças</label>{num("maxCriancas", { min: 0, max: 49 })}<span className="hint">Dentro do máximo de pessoas. Use 0 para não aceitar crianças.</span></div>
          <div className="field"><label>Criança vai até (anos)</label>{num("idadeCrianca", { min: 0, max: 17 })}<span className="hint">Até essa idade conta como criança; a partir da seguinte conta como adulto.</span></div>
          <div className="field"><label>Quartos</label>{num("quartos", { min: 1 })}</div>
          <div className="field"><label>Diária padrão (R$)</label>{num("preco", { min: 0, step: "0.01" })}</div>
          <div className="field"><label>Ordem na lista</label>{num("ordem", { min: 1 })}</div>
        </div>
        <div className="field">
          <label>Descrição curta das comodidades <span className="hint">(uma por linha — aparece nos chips do card do site)</span></label>
          <textarea value={f.comodidades} onChange={(e) => set({ comodidades: e.target.value })} />
        </div>

        <div className="field">
          <label>Destaques com ícone <span className="hint">(aparecem no topo dos detalhes: ex. Wi-Fi grátis, 30 m², Café da manhã)</span></label>
          <div className="ed-list">
            {dest.length ? (
              dest.map((d, i) => (
                <div className="ed-row" key={i}>
                  <IconSel value={d.icone} onChange={(v) => setDest(dest.map((x, k) => (k === i ? { ...x, icone: v } : x)))} />
                  <input value={d.texto || ""} maxLength={80} placeholder="Ex.: Wi-Fi grátis" onChange={(e) => setDest(dest.map((x, k) => (k === i ? { ...x, texto: e.target.value } : x)))} />
                  <button type="button" className="ib no" title="Remover" aria-label="Remover" onClick={() => setDest(dest.filter((_, k) => k !== i))}><Icon name="x" size={15} /></button>
                </div>
              ))
            ) : (
              <p className="hint">Nenhum destaque ainda.</p>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => dest.length < 30 && setDest([...dest, { icone: "", texto: "" }])}><Icon name="plus" size={15} /> Adicionar destaque</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => (!dest.length || confirm("Substituir os destaques atuais pela lista padrão?")) && setDest(DESTAQUES_PADRAO.map((d) => ({ ...d })))}>Carregar lista padrão</button>
          </div>
        </div>

        <div className="field">
          <label>Comodidades por categoria <span className="hint">(ex.: Banheiro, Entretenimento, Cozinha)</span></label>
          <div className="ed-list">
            {cats.length ? (
              cats.map((k, i) => (
                <div className="ed-cat" key={i}>
                  <div className="ed-row">
                    <IconSel value={k.icone} onChange={(v) => setCats(cats.map((x, j) => (j === i ? { ...x, icone: v } : x)))} />
                    <input value={k.titulo} maxLength={60} placeholder="Nome da categoria (ex.: Banheiro)" onChange={(e) => setCats(cats.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)))} />
                    <button type="button" className="ib no" title="Remover categoria" aria-label="Remover categoria" onClick={() => setCats(cats.filter((_, j) => j !== i))}><Icon name="x" size={15} /></button>
                  </div>
                  <textarea placeholder={"Um item por linha\nChuveiro\nToalhas\nPapel higiênico"} value={k.itens} onChange={(e) => setCats(cats.map((x, j) => (j === i ? { ...x, itens: e.target.value } : x)))} />
                </div>
              ))
            ) : (
              <p className="hint">Nenhuma categoria ainda.</p>
            )}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => cats.length < 12 && setCats([...cats, { icone: "", titulo: "", itens: "" }])}><Icon name="plus" size={15} /> Adicionar categoria</button>
        </div>
        <label className="check-line"><input type="checkbox" checked={f.aplicarTodos} onChange={(e) => set({ aplicarTodos: e.target.checked })} /> Aplicar estes destaques e categorias também aos outros chalés</label>

        <div className="field">
          <label>Fotos <span className="hint">(a primeira é a capa)</span></label>
          <div className="fotos-ed">
            {fotos.length ? (
              fotos.map((p, i) => (
                <div className="ft" key={(p.ref || p.url) + i}>
                  <img src={p.url || fotoUrl(p.ref, true)} alt={`Foto ${i + 1}`} onError={(e) => p.ref && (e.currentTarget.src = fotoUrl(p.ref))} />
                  {i === 0 && <span className="cap">Capa</span>}
                  <div className="fb">
                    {i > 0 && (
                      <>
                        <button type="button" title="Usar como capa" onClick={() => moverFoto(i, "cover")}><Icon name="star" size={14} /></button>
                        <button type="button" title="Mover para a esquerda" onClick={() => moverFoto(i, "left")}><Icon name="left" size={14} /></button>
                      </>
                    )}
                    <button type="button" title="Remover foto" onClick={() => moverFoto(i, "del")}><Icon name="x" size={14} /></button>
                  </div>
                </div>
              ))
            ) : (
              <p className="muted" style={{ fontSize: ".85rem" }}>Nenhuma foto ainda.</p>
            )}
          </div>
          <div className="fotos-add">
            <label className="btn btn-sun btn-sm"><Icon name="plus" size={15} /> Escolher fotos<input type="file" accept="image/*" multiple hidden onChange={escolherFotos} /></label>
            <input type="url" placeholder="ou cole um link https://" value={link} onChange={(e) => setLink(e.target.value)} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (!/^https:\/\//i.test(link.trim())) return toast("O link precisa começar com https://", "err"); setFotos([...fotos, { ref: link.trim() }]); setLink(""); }}>Adicionar link</button>
          </div>
          <span className="hint">{msgFoto}</span>
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 800, marginBottom: 14 }}><input type="checkbox" checked={f.ativo} onChange={(e) => set({ ativo: e.target.checked })} /> Visível no site</label>
        <button className="btn btn-sun" style={{ width: "100%" }} type="submit" disabled={!!btn}>{btn || "Salvar chalé"}</button>
      </form>
    </Modal>
  );
}
