import { useCallback, useEffect, useState } from "react";
import * as DB from "../lib/db.js";
import Icon from "../components/Icon.jsx";
import { useToast } from "../components/Toast.jsx";
import { SENHA_REGRA, senhaFraca } from "./comum.js";

// O master nunca aparece nesta lista (ele não fica na tabela "admins")
export default function Usuarios({ ctx }) {
  const { sb, user } = ctx;
  const toast = useToast();
  const [lista, setLista] = useState([]);
  const [f, setF] = useState({ nome: "", email: "", senha: "" });
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setLista(await DB.listUsuarios(sb));
    } catch (e) {
      console.error(e);
      toast("Erro ao carregar usuários.", "err");
    }
  }, [sb, toast]);
  useEffect(() => {
    carregar();
  }, [carregar]);

  async function criar(e) {
    e.preventDefault();
    setErro("");
    const nome = f.nome.trim();
    const email = f.email.trim();
    if (nome.length < 2) return setErro("Informe o nome.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErro("Informe um e-mail válido.");
    if (senhaFraca(f.senha)) return setErro(SENHA_REGRA);
    setBusy(true);
    try {
      await DB.createUsuario(sb, { nome, email, senha: f.senha });
      setF({ nome: "", email: "", senha: "" });
      toast(`Administrador ${nome} criado!`);
      await carregar();
    } catch (ex) {
      setErro(ex.message || "Não foi possível criar o usuário.");
    } finally {
      setBusy(false);
    }
  }

  async function acao(tipo, u) {
    const quem = u.nome || u.email;
    try {
      if (tipo === "reset") {
        await DB.resetPassword(sb, u.email);
        return toast(`Link para nova senha enviado para ${u.email}.`);
      }
      if (tipo === "off") {
        if (!confirm(`Bloquear o acesso de ${quem} ao painel?`)) return;
        await DB.setUsuarioAtivo(sb, u, false);
        toast("Acesso bloqueado.");
      }
      if (tipo === "on") {
        await DB.setUsuarioAtivo(sb, u, true);
        toast("Acesso reativado.");
      }
      if (tipo === "del") {
        if (!confirm(`Remover ${quem}? A pessoa perde o acesso ao painel e a conta de login é apagada.`)) return;
        await DB.deleteUsuario(sb, u);
        toast("Usuário removido.");
      }
      await carregar();
    } catch (e) {
      toast(e.message || "Algo deu errado.", "err");
    }
  }

  return (
    <>
      <div className="pg-head"><h2>Usuários</h2></div>
      <div className="users-grid">
        <div className="box">
          <h3>Novo administrador</h3>
          <form onSubmit={criar} noValidate>
            {erro && <div className="err">{erro}</div>}
            <div className="field"><label htmlFor="uNome">Nome</label><input id="uNome" maxLength={80} autoComplete="off" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></div>
            <div className="field"><label htmlFor="uEmail">E-mail (login)</label><input id="uEmail" type="email" maxLength={120} autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div className="field">
              <label htmlFor="uSenha">Senha inicial</label>
              <input id="uSenha" type="text" minLength={8} maxLength={60} autoComplete="new-password" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />
              <span className="hint">Mínimo 8 caracteres, com letras e números. Passe a senha para a pessoa; ela pode trocar depois em "Minha senha".</span>
            </div>
            <button className="btn btn-sun" style={{ width: "100%" }} type="submit" disabled={busy}><Icon name="plus" size={16} /> {busy ? "Criando…" : "Criar administrador"}</button>
          </form>
        </div>
        <div className="box">
          <h3>Administradores</h3>
          <p className="muted" style={{ marginBottom: 8 }}>
            Administradores gerenciam reservas, calendário e chalés e recebem os avisos de novas reservas. Qualquer administrador pode criar outros.
            {user.master ? " O seu usuário master não aparece para eles." : ""}
          </p>
          {lista.length ? (
            lista.map((u) => {
              const off = u.ativo === false;
              const eu = u.id === user.uid;
              return (
                <div key={u.id} className={"mini user-row " + (off ? "off" : "")}>
                  <div>
                    <b>{u.nome || "(sem nome)"}</b>
                    <small>{u.email}</small>
                    <span className={"st " + (off ? "st-cancelada" : "st-confirmada")} style={{ marginTop: 4 }}>{off ? "Bloqueado" : "Ativo"}</span>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {eu ? (
                      <span className="muted" style={{ fontWeight: 700 }}>Você</span>
                    ) : (
                      <>
                        <button className="ib" title="Enviar link para nova senha" aria-label="Enviar link para nova senha" onClick={() => acao("reset", u)}><Icon name="mail" size={17} /></button>
                        {off ? (
                          <button className="ib ok" title="Reativar acesso" aria-label="Reativar acesso" onClick={() => acao("on", u)}><Icon name="check" size={17} /></button>
                        ) : (
                          <button className="ib" title="Bloquear acesso" aria-label="Bloquear acesso" onClick={() => acao("off", u)}><Icon name="lock" size={17} /></button>
                        )}
                        <button className="ib no" title="Remover" aria-label="Remover" onClick={() => acao("del", u)}><Icon name="trash" size={17} /></button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <p className="muted">Nenhum administrador ainda. Crie o primeiro ao lado.</p>
          )}
        </div>
      </div>
    </>
  );
}
