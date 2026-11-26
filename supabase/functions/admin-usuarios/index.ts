// Administradores do painel: criar, bloquear/desbloquear e remover.
// Precisa rodar no servidor porque cria/apaga a CONTA DE LOGIN (Supabase Auth).
//
// POST { acao: "criar", nome, email, senha }
// POST { acao: "ativo", id, ativo: true|false }
// POST { acao: "remover", id }
//
// Regras: só o master ou um admin ativo pode chamar; ninguém mexe em si mesmo;
// o master nunca pode ser criado, bloqueado ou removido por aqui.
import { createClient } from "npm:@supabase/supabase-js@2";

const MASTER = "alexgoncalves_21@hotmail.com";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (msg: string, status = 400) => json({ erro: msg }, status);
const senhaFraca = (s: string) => s.length < 8 || !/[a-zA-Z]/.test(s) || !/[0-9]/.test(s);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return erro("método não permitido", 405);

  // quem está chamando?
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = await sb.auth.getUser(token);
  const eu = u?.user;
  if (!eu) return erro("Faça login novamente.", 401);
  const souMaster = (eu.email ?? "").toLowerCase() === MASTER;
  if (!souMaster) {
    const { data: a } = await sb.from("admins").select("ativo").eq("id", eu.id).maybeSingle();
    if (!a?.ativo) return erro("Sem permissão de administrador.", 403);
  }

  const b = await req.json().catch(() => ({}));

  // ---------------------------------------------------------- criar
  if (b.acao === "criar") {
    const nome = String(b.nome ?? "").trim().slice(0, 80);
    const email = String(b.email ?? "").trim().toLowerCase();
    const senha = String(b.senha ?? "");
    if (nome.length < 2) return erro("Informe o nome.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return erro("Informe um e-mail válido.");
    if (email === MASTER) return erro("Esse e-mail é o do usuário master.");
    if (senhaFraca(senha)) return erro("A senha precisa ter pelo menos 8 caracteres, com letras e números.");

    const { data: criado, error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { nome } });
    if (error) {
      const m = /already|registered|exists/i.test(error.message) ? "Esse e-mail já tem conta." : /password/i.test(error.message) ? "Senha fraca: use pelo menos 8 caracteres, com letras e números." : error.message;
      return erro(m);
    }
    const { error: e2 } = await sb.from("admins").insert({ id: criado.user.id, nome, email, ativo: true });
    if (e2) {
      await sb.auth.admin.deleteUser(criado.user.id); // não deixa conta solta
      return erro("Não foi possível dar acesso ao painel: " + e2.message, 500);
    }
    return json({ ok: true, id: criado.user.id });
  }

  // ---------------------------------------------------------- bloquear / remover
  const id = String(b.id ?? "");
  if (!id) return erro("Usuário não informado.");
  if (id === eu.id) return erro("Você não pode bloquear ou remover a si mesmo.");
  const { data: alvo } = await sb.from("admins").select("id, email").eq("id", id).maybeSingle();
  if (!alvo) return erro("Usuário não encontrado.", 404);
  const { data: conta } = await sb.auth.admin.getUserById(id);
  if ((conta?.user?.email ?? "").toLowerCase() === MASTER) return erro("Operação não permitida.", 403);

  if (b.acao === "ativo") {
    const ativo = b.ativo === true;
    const { error } = await sb.from("admins").update({ ativo }).eq("id", id);
    if (error) return erro(error.message, 500);
    // bloqueado: derruba as sessões abertas (o acesso aos dados já é cortado na hora pelo banco)
    await sb.auth.admin.updateUserById(id, { ban_duration: ativo ? "none" : "876000h" });
    return json({ ok: true });
  }

  if (b.acao === "remover") {
    await sb.from("push_subscriptions").delete().eq("user_id", id);
    await sb.from("admins").delete().eq("id", id);
    const { error } = await sb.auth.admin.deleteUser(id);
    if (error) return erro("Acesso removido, mas a conta de login não pôde ser apagada: " + error.message, 500);
    return json({ ok: true });
  }

  return erro("Ação desconhecida.");
});
