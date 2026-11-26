import { useEffect, useRef, useState } from "react";
import * as DB from "../lib/db.js";
import { brl, dateBR, seasonsOf, today } from "../lib/utils.js";
import Icon from "../components/Icon.jsx";
import { useToast } from "../components/Toast.jsx";

const novaId = () => "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Temporadas de todos os chalés, juntando a mesma temporada (mesmo id) */
function temporadasAgrupadas(chales) {
  const m = new Map();
  chales.forEach((c) =>
    seasonsOf(c).forEach((t) => {
      const g = m.get(t.id) || { ...t, chales: [] };
      g.chales.push(c.id);
      m.set(t.id, g);
    })
  );
  return [...m.values()].sort((a, b) => a.inicio.localeCompare(b.inicio));
}

export default function Precos({ ctx }) {
  const { sb, chales, loadChales } = ctx;
  const toast = useToast();
  const vazio = () => ({ nome: "", inicio: "", fim: "", preco: "", ids: chales.map((c) => c.id) });
  const [padrao, setPadrao] = useState(() => (chales[0] ? String(chales[0].preco) : ""));
  const [edit, setEdit] = useState(null); // id da temporada em edição
  const [f, setF] = useState(vazio);
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);
  useEffect(() => {
    if (!padrao && chales[0]) setPadrao(String(chales[0].preco));
    setF((x) => (x.ids.length || edit ? x : { ...x, ids: chales.map((c) => c.id) }));
  }, [chales]); // eslint-disable-line react-hooks/exhaustive-deps

  const lista = temporadasAgrupadas(chales);
  const hoje = today();
  const reset = () => {
    setEdit(null);
    setF(vazio());
    setErro("");
  };

  async function salvar(e) {
    e.preventDefault();
    setErro("");
    const { inicio, fim, ids } = f;
    const preco = Number(f.preco);
    if (!inicio || !fim) return setErro("Informe a data de início e a data final.");
    if (fim < inicio) return setErro("A data final precisa ser igual ou depois da data inicial.");
    if (!(preco > 0)) return setErro("Informe o valor da noite na temporada.");
    if (!ids.length) return setErro("Escolha pelo menos um chalé.");
    const id = edit || novaId();
    const nova = { id, nome: f.nome.trim(), inicio, fim, preco };
    for (const cid of ids) {
      const c = chales.find((x) => x.id === cid);
      const bate = seasonsOf(c).find((t) => t.id !== id && inicio <= t.fim && t.inicio <= fim);
      if (bate) return setErro(`${c.nome} já tem a temporada "${bate.nome || "sem nome"}" (${dateBR(bate.inicio)} a ${dateBR(bate.fim)}) nesse período. Ajuste as datas ou edite a outra.`);
    }
    setBusy(true);
    try {
      for (const c of chales) {
        if (!ids.includes(c.id) && !seasonsOf(c).some((t) => t.id === id)) continue;
        const resto = seasonsOf(c).filter((t) => t.id !== id);
        await DB.saveChale(sb, { ...c, temporadas: ids.includes(c.id) ? [...resto, nova] : resto });
      }
      await loadChales();
      reset();
      toast("Temporada salva!");
    } catch (ex) {
      setErro("Não foi possível salvar: " + ex.message);
    } finally {
      setBusy(false);
    }
  }

  const editar = (t) => {
    setEdit(t.id);
    setF({ nome: t.nome || "", inicio: t.inicio, fim: t.fim, preco: String(t.preco), ids: t.chales.slice() });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  async function excluir(t) {
    if (!confirm(`Excluir a temporada "${t.nome || "sem nome"}" (${dateBR(t.inicio)} a ${dateBR(t.fim)})? Essas noites voltam à diária padrão.`)) return;
    try {
      for (const c of chales) if (seasonsOf(c).some((x) => x.id === t.id)) await DB.saveChale(sb, { ...c, temporadas: seasonsOf(c).filter((x) => x.id !== t.id) });
      await loadChales();
      if (edit === t.id) reset();
      toast("Temporada excluída.");
    } catch (ex) {
      toast(ex.message, "err");
    }
  }
  async function aplicarPadrao() {
    if (!chales.length) return toast("Cadastre ou aguarde carregar os chalés antes de mexer nos preços.", "warn");
    const v = Number(padrao);
    if (!(v > 0)) return toast("Informe o valor da diária padrão.", "err");
    if (!confirm(`Mudar a diária padrão de TODOS os chalés para ${brl(v)}?`)) return;
    try {
      for (const c of chales) await DB.saveChale(sb, { ...c, preco: v });
      await loadChales();
      toast("Diária padrão atualizada em todos os chalés.");
    } catch (ex) {
      toast(ex.message, "err");
    }
  }

  return (
    <>
      <div className="pg-head"><h2>Preços e temporadas</h2></div>
      <div className="users-grid">
        <div>
          <div className="box" style={{ marginBottom: 18 }}>
            <h3>Diária padrão</h3>
            <p className="muted" style={{ marginBottom: 10 }}>Valor da noite fora de temporada.</p>
            <div className="field"><label htmlFor="pPadrao">Valor por noite (R$)</label><input id="pPadrao" type="number" min="0" step="0.01" value={padrao} onChange={(e) => setPadrao(e.target.value)} /></div>
            <button className="btn btn-sun btn-sm" type="button" onClick={aplicarPadrao}>Aplicar a todos os chalés</button>
          </div>
          <div className="box" ref={formRef}>
            <h3>{edit ? "Editar temporada" : "Nova temporada"}</h3>
            <p className="muted" style={{ marginBottom: 10 }}>Nas datas da temporada, a noite usa o valor da temporada em vez da diária padrão.</p>
            <form onSubmit={salvar} noValidate>
              {erro && <div className="err">{erro}</div>}
              <div className="field"><label htmlFor="pNome">Nome <span className="hint">(opcional)</span></label><input id="pNome" maxLength={60} placeholder="Ex.: Réveillon, Alta temporada" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></div>
              <div className="mod-grid">
                <div className="field"><label htmlFor="pDe">A partir de</label><input id="pDe" type="date" value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} /></div>
                <div className="field"><label htmlFor="pAte">Até <span className="hint">(inclusive)</span></label><input id="pAte" type="date" value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })} /></div>
              </div>
              <div className="field"><label htmlFor="pValor">Valor por noite na temporada (R$)</label><input id="pValor" type="number" min="1" step="0.01" value={f.preco} onChange={(e) => setF({ ...f, preco: e.target.value })} /></div>
              <div className="field">
                <label>Vale para</label>
                <div className="checks">
                  {chales.map((c) => (
                    <label key={c.id}>
                      <input type="checkbox" checked={f.ids.includes(c.id)} onChange={(e) => setF({ ...f, ids: e.target.checked ? [...f.ids, c.id] : f.ids.filter((x) => x !== c.id) })} /> {c.nome}
                    </label>
                  ))}
                </div>
              </div>
              <button className="btn btn-sun" style={{ width: "100%" }} type="submit" disabled={busy}>Salvar temporada</button>
              {edit && <button className="btn btn-ghost" style={{ width: "100%", marginTop: 8 }} type="button" onClick={reset}>Cancelar edição</button>}
            </form>
          </div>
        </div>
        <div className="box">
          <h3>Temporadas cadastradas</h3>
          {lista.length ? (
            lista.map((t) => {
              const fim = t.fim < hoje;
              const nomes = t.chales.length === chales.length ? "Todos os chalés" : t.chales.map((id) => chales.find((c) => c.id === id)?.nome).filter(Boolean).join(", ");
              return (
                <div key={t.id} className={"mini " + (fim ? "off" : "")}>
                  <div>
                    <b>{t.nome || "Temporada"}</b>
                    <small>{dateBR(t.inicio)} a {dateBR(t.fim)} · <b>{brl(t.preco)}</b> por noite</small>
                    <small>{nomes}</small>
                    {fim && <span className="st st-cancelada" style={{ marginTop: 4 }}>Encerrada</span>}
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button className="ib" title="Editar" aria-label="Editar" onClick={() => editar(t)}><Icon name="edit" size={17} /></button>
                    <button className="ib no" title="Excluir" aria-label="Excluir" onClick={() => excluir(t)}><Icon name="trash" size={17} /></button>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="muted">Nenhuma temporada ainda. Todas as noites usam a diária padrão.</p>
          )}
        </div>
      </div>
    </>
  );
}
