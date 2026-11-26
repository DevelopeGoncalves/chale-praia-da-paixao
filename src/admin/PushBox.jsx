// Quadro de notificações push deste aparelho (ativar, testar, desativar)
import { useCallback, useEffect, useState } from "react";
import Icon from "../components/Icon.jsx";
import { useToast } from "../components/Toast.jsx";
import { ativarPush, desativarPush, estadoPush, testarPush } from "./push.js";
import { sb } from "./sb.js";

export default function PushBox({ compacto = false }) {
  const toast = useToast();
  const [st, setSt] = useState("carregando");
  const [busy, setBusy] = useState(false);
  const atualizar = useCallback(() => estadoPush().then(setSt).catch(() => setSt("indisponivel")), []);
  useEffect(() => {
    atualizar();
  }, [atualizar]);

  const acao = async (fn, ok) => {
    setBusy(true);
    try {
      const r = await fn();
      if (ok) toast(typeof ok === "function" ? ok(r) : ok);
    } catch (e) {
      toast(e.message || "Não foi possível agora.", "err");
    } finally {
      setBusy(false);
      atualizar();
    }
  };

  if (st === "carregando") return null;
  if (compacto && st === "ativo") return null;
  const box = (conteudo) => <div className="box push-box">{conteudo}</div>;

  if (st === "ativo")
    return box(
      <>
        <h3><Icon name="check" size={22} /> Notificações ativas neste aparelho</h3>
        <p className="muted">Você recebe um aviso na hora a cada pré-reserva feita no site, mesmo com o app fechado.</p>
        <div className="push-acts">
          <button className="btn btn-sun btn-sm" disabled={busy} onClick={() => acao(() => testarPush(sb), (r) => (r?.enviadas ? "Notificação de teste enviada!" : "Teste enviado, mas nenhum aparelho respondeu. Tente desativar e ativar de novo."))}>Enviar notificação de teste</button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => acao(() => desativarPush(sb), "Notificações desativadas neste aparelho.")}>Desativar</button>
        </div>
      </>
    );
  if (st === "ios-instalar")
    return box(
      <>
        <h3><Icon name="mail" size={22} /> Receber aviso de cada reserva</h3>
        <p className="muted">No iPhone as notificações só funcionam com o painel <b>instalado</b>: toque em <b>Compartilhar</b> (o quadrado com a seta) → <b>Adicionar à Tela de Início</b>. Depois abra o painel pelo ícone e ative aqui.</p>
      </>
    );
  if (st === "indisponivel")
    return compacto ? null : box(<><h3>Notificações</h3><p className="muted">Este navegador não aceita notificações. No celular, use o Chrome (Android) ou instale o painel na tela inicial (iPhone).</p></>);
  if (st === "bloqueado")
    return box(
      <>
        <h3><Icon name="lock" size={22} /> Notificações bloqueadas</h3>
        <p className="muted">Você bloqueou as notificações deste site. Para receber os avisos, libere nas configurações do navegador (cadeado ao lado do endereço → Notificações → Permitir) ou do celular, e recarregue.</p>
      </>
    );
  return box(
    <>
      <h3><Icon name="mail" size={22} /> Receber aviso de cada reserva</h3>
      <p className="muted">Ative para o celular avisar na hora sempre que alguém fizer uma pré-reserva pelo site.</p>
      <div className="push-acts">
        <button className="btn btn-sun btn-sm" disabled={busy} onClick={() => acao(() => ativarPush(sb), "Pronto! Este aparelho vai receber os avisos.")}>Ativar notificações</button>
      </div>
    </>
  );
}
