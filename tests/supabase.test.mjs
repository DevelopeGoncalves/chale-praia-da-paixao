// Testes automáticos do banco (regras de acesso, pré-reserva, usuários e notificações)
//   npm test
// Usa o projeto Supabase de verdade: cria um chalé, usuários e reservas de TESTE e apaga tudo no final.
// Precisa do .env com SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { addDays, priceBreakdown, today } from "../src/lib/utils.js";
import { chaleDoBanco } from "../src/lib/db.js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()])
);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, opts);
const anon = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts);
const novoCliente = () => createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts);

const TAG = "TESTE AUTOMATICO";
const sufixo = Date.now().toString(36);
const senha = "Teste" + Math.random().toString(36).slice(2, 10) + "9";
const contas = {}; // nome -> { id, email, sb }
let chale; // chalé de teste
const D0 = addDays(today(), 600); // datas longe, sem risco de bater com reservas reais

async function criarConta(nome, { admin = true, ativo = true } = {}) {
  const email = `teste.${nome}.${sufixo}@example.com`;
  const { data, error } = await svc.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) throw error;
  if (admin) await svc.from("admins").insert({ id: data.user.id, nome: `${TAG} ${nome}`, email, ativo });
  const sb = novoCliente();
  const { error: e2 } = await sb.auth.signInWithPassword({ email, password: senha });
  if (e2) throw e2;
  contas[nome] = { id: data.user.id, email, sb };
  return contas[nome];
}

const pre = (extra = {}) => ({
  chaleId: chale.id, chaleNome: chale.nome, checkIn: D0, checkOut: addDays(D0, 3), adultos: 2, criancas: [5], pets: false,
  nome: `${TAG} Hóspede`, telefone: `(27) 9${String(Date.now()).slice(-4)}-${String(Math.random()).slice(2, 6)}`, email: "", obs: "", ...extra,
});
const totalDe = (d) => priceBreakdown(chaleDoBanco(chale), d.checkIn, d.checkOut).total;
const reservar = (d, cli = anon) => cli.rpc("criar_pre_reserva", { dados: { ...d, total: d.total ?? totalDe(d) } });

before(async () => {
  const { data, error } = await svc
    .from("chales")
    .insert({
      nome: `${TAG} ${sufixo}`, capacidade: 4, max_criancas: 2, preco: 200, ativo: true, ordem: 999,
      temporadas: [{ id: "tt", nome: "Teste", inicio: addDays(D0, 1), fim: addDays(D0, 1), preco: 500 }],
    })
    .select()
    .single();
  if (error) throw error;
  chale = data;
  await criarConta("admin");
  await criarConta("comum", { admin: false });
  await criarConta("bloqueado", { ativo: false });
});

after(async () => {
  await svc.from("reservas").delete().like("nome", `${TAG}%`);
  await svc.from("reservas").delete().eq("chale_id", chale?.id ?? "-");
  if (chale) await svc.from("chales").delete().eq("id", chale.id);
  const { data } = await svc.from("admins").select("id").like("nome", `${TAG}%`);
  for (const a of data || []) await svc.auth.admin.deleteUser(a.id);
  for (const c of Object.values(contas)) await svc.auth.admin.deleteUser(c.id).catch(() => {});
  const { data: lista } = await svc.auth.admin.listUsers({ perPage: 1000 });
  for (const u of lista?.users || []) if (u.email?.endsWith(`.${sufixo}@example.com`)) await svc.auth.admin.deleteUser(u.id);
});

describe("visitante do site (sem login)", () => {
  test("vê os chalés", async () => {
    const { data, error } = await anon.from("chales").select("id, nome");
    assert.equal(error, null);
    assert.ok(data.length >= 1);
  });
  test("NÃO lê reservas nem administradores", async () => {
    const r = await anon.from("reservas").select("*");
    assert.ok(r.error || r.data.length === 0, "reservas não podem aparecer para o público");
    const a = await anon.from("admins").select("*");
    assert.ok(a.error || a.data.length === 0);
  });
  test("NÃO altera chalés nem grava reserva direto na tabela", async () => {
    const u = await anon.from("chales").update({ preco: 1 }).eq("id", chale.id).select();
    assert.ok(u.error || u.data.length === 0);
    const i = await anon.from("reservas").insert({ chale_id: chale.id, check_in: D0, check_out: addDays(D0, 1), noites: 1, status: "confirmada" });
    assert.ok(i.error);
  });
  test("faz pré-reserva válida e o banco calcula o valor (temporada no meio)", async () => {
    const d = pre();
    const { data, error } = await reservar(d);
    assert.equal(error, null, error?.message);
    assert.equal(Number(data.total), 200 + 500 + 200);
    assert.equal(Number(data.total), totalDe(d), "valor do site = valor do banco");
  });
  test("o calendário público mostra as datas ocupadas, sem dados pessoais", async () => {
    const { data, error } = await anon.rpc("ocupacao");
    assert.equal(error, null);
    const o = data.find((x) => x.chale_id === chale.id);
    assert.ok(o);
    assert.deepEqual(Object.keys(o).sort(), ["chale_id", "check_in", "check_out", "status"]);
  });
  test("recusa período já ocupado (nem no mesmo segundo passa)", async () => {
    const d = pre({ checkIn: addDays(D0, 1), checkOut: addDays(D0, 2) });
    const { error } = await reservar(d);
    assert.match(error?.message ?? "", /conflito/);
  });
  test("recusa valor diferente da tabela", async () => {
    const { error } = await reservar(pre({ checkIn: addDays(D0, 10), checkOut: addDays(D0, 12), total: 1 }));
    assert.match(error?.message ?? "", /chale_mudou/);
  });
  test("recusa data no passado, mais de 30 noites e mais de 2 anos à frente", async () => {
    for (const [a, b] of [[addDays(today(), -5), addDays(today(), -3)], [addDays(D0, 20), addDays(D0, 52)], [addDays(today(), 800), addDays(today(), 802)]]) {
      const { error } = await reservar(pre({ checkIn: a, checkOut: b }));
      assert.match(error?.message ?? "", /periodo_invalido/, `${a} → ${b}`);
    }
  });
  test("recusa hóspedes acima da capacidade, crianças demais ou sem adulto", async () => {
    for (const x of [{ adultos: 4, criancas: [3] }, { adultos: 1, criancas: [1, 2, 3] }, { adultos: 0, criancas: [4] }, { adultos: 1, criancas: [18] }]) {
      const { error } = await reservar(pre({ checkIn: addDays(D0, 40), checkOut: addDays(D0, 41), ...x }));
      assert.match(error?.message ?? "", /hospedes_invalidos/, JSON.stringify(x));
    }
  });
  test("recusa telefone/e-mail inválidos e nome do chalé desatualizado", async () => {
    const base = { checkIn: addDays(D0, 50), checkOut: addDays(D0, 51) };
    assert.match((await reservar(pre({ ...base, telefone: "123" }))).error?.message ?? "", /dados_invalidos/);
    assert.match((await reservar(pre({ ...base, email: "sem-arroba" }))).error?.message ?? "", /dados_invalidos/);
    assert.match((await reservar(pre({ ...base, chaleNome: "Outro nome" }))).error?.message ?? "", /chale_mudou/);
  });
  test("limita 3 envios por telefone por hora", async () => {
    const tel = "(27) 98888-" + String(Math.random()).slice(2, 6);
    for (let i = 0; i < 3; i++) {
      const { error } = await reservar(pre({ telefone: tel, checkIn: addDays(D0, 60 + i * 2), checkOut: addDays(D0, 61 + i * 2) }));
      assert.equal(error, null, error?.message);
    }
    const { error } = await reservar(pre({ telefone: tel, checkIn: addDays(D0, 70), checkOut: addDays(D0, 71) }));
    assert.match(error?.message ?? "", /limite_envios/);
  });
});

describe("administrador", () => {
  test("lê as reservas com os dados do hóspede", async () => {
    const { data, error } = await contas.admin.sb.from("reservas").select("*").eq("chale_id", chale.id);
    assert.equal(error, null);
    assert.ok(data.length >= 1 && data[0].telefone);
  });
  test("confirma, cancela e reativa; reativar em cima de outra reserva é recusado", async () => {
    const sb = contas.admin.sb;
    const { data: r } = await sb.from("reservas").select("*").eq("chale_id", chale.id).eq("check_in", D0).single();
    assert.equal((await sb.from("reservas").update({ status: "confirmada" }).eq("id", r.id)).error, null);
    assert.equal((await sb.from("reservas").update({ status: "cancelada" }).eq("id", r.id)).error, null);
    // datas liberadas: bloqueio no mesmo período passa
    const b = await sb.from("reservas").insert({ chale_id: chale.id, chale_nome: chale.nome, check_in: D0, check_out: addDays(D0, 1), noites: 1, status: "bloqueio", nome: `${TAG} bloqueio` }).select().single();
    assert.equal(b.error, null, b.error?.message);
    const re = await sb.from("reservas").update({ status: "pendente" }).eq("id", r.id);
    assert.equal(re.error?.code, "23P01", "o banco impede a sobreposição");
  });
  test("registra a entrada (sinal) e o banco não deixa passar do valor total", async () => {
    const sb = contas.admin.sb;
    const { data: r } = await sb.from("reservas").select("*").eq("chale_id", chale.id).eq("check_in", D0).single();
    const ok = await sb.from("reservas").update({ entrada: Number(r.total) / 2 }).eq("id", r.id);
    assert.equal(ok.error, null, ok.error?.message);
    const ruim = await sb.from("reservas").update({ entrada: Number(r.total) + 1 }).eq("id", r.id);
    assert.ok(ruim.error, "entrada acima do total deveria ser recusada");
  });
  test("edita chalé", async () => {
    const { error } = await contas.admin.sb.from("chales").update({ descricao: "editado no teste" }).eq("id", chale.id);
    assert.equal(error, null);
  });
  test("o MASTER não aparece na lista de administradores", async () => {
    const { data } = await contas.admin.sb.from("admins").select("email");
    assert.ok(!data.some((a) => a.email.toLowerCase() === "alexgoncalves_21@hotmail.com"));
  });
  test("não consegue bloquear a si mesmo pela tabela", async () => {
    const { data } = await contas.admin.sb.from("admins").update({ ativo: false }).eq("id", contas.admin.id).select();
    assert.equal(data?.length ?? 0, 0);
  });
  test("envia foto ao Storage e apaga", async () => {
    const arq = `teste-${sufixo}.jpg`;
    const up = await contas.admin.sb.storage.from("fotos").upload(arq, new Blob([new Uint8Array([255, 216, 255, 217])], { type: "image/jpeg" }), { contentType: "image/jpeg" });
    assert.equal(up.error, null, up.error?.message);
    const rm = await contas.admin.sb.storage.from("fotos").remove([arq]);
    assert.equal(rm.error, null);
  });
  test("registra o aparelho para notificações", async () => {
    const { error } = await contas.admin.sb.rpc("registrar_push", { p_endpoint: `https://example.com/push/${sufixo}`, p_p256dh: "x", p_auth: "y", p_user_agent: "teste" });
    assert.equal(error, null, error?.message);
    const { data } = await contas.admin.sb.from("push_subscriptions").select("endpoint");
    assert.ok(data.some((s) => s.endpoint.endsWith(sufixo)));
    await contas.admin.sb.rpc("remover_push", { p_endpoint: `https://example.com/push/${sufixo}` });
  });
});

describe("usuários do painel (função admin-usuarios)", () => {
  const chamar = (cli, body) => cli.functions.invoke("admin-usuarios", { body });
  let criadoId;
  test("admin cria outro administrador", async () => {
    const { data, error } = await chamar(contas.admin.sb, { acao: "criar", nome: `${TAG} novo`, email: `teste.novo.${sufixo}@example.com`, senha: "Senha1234" });
    assert.equal(error, null, error?.message);
    criadoId = data.id;
    const cli = novoCliente();
    const { error: e2 } = await cli.auth.signInWithPassword({ email: `teste.novo.${sufixo}@example.com`, password: "Senha1234" });
    assert.equal(e2, null, "o novo admin consegue entrar");
    const { data: rs } = await cli.from("reservas").select("id").limit(1);
    assert.ok(Array.isArray(rs));
  });
  test("recusa senha fraca e o e-mail do master", async () => {
    let r = await chamar(contas.admin.sb, { acao: "criar", nome: "x y", email: `teste.fraca.${sufixo}@example.com`, senha: "123" });
    assert.ok(r.error);
    r = await chamar(contas.admin.sb, { acao: "criar", nome: "x y", email: "alexgoncalves_21@hotmail.com", senha: "Senha1234" });
    assert.ok(r.error);
  });
  test("bloqueia, reativa e remove; ninguém remove a si mesmo", async () => {
    assert.equal((await chamar(contas.admin.sb, { acao: "ativo", id: criadoId, ativo: false })).error, null);
    assert.equal((await chamar(contas.admin.sb, { acao: "ativo", id: criadoId, ativo: true })).error, null);
    assert.ok((await chamar(contas.admin.sb, { acao: "remover", id: contas.admin.id })).error, "remover a si mesmo é recusado");
    assert.equal((await chamar(contas.admin.sb, { acao: "remover", id: criadoId })).error, null);
    const { data } = await svc.auth.admin.getUserById(criadoId);
    assert.equal(data?.user ?? null, null, "a conta de login foi apagada");
  });
  test("usuário sem acesso de admin não usa a função", async () => {
    const r = await chamar(contas.comum.sb, { acao: "criar", nome: "x y", email: `teste.x.${sufixo}@example.com`, senha: "Senha1234" });
    assert.ok(r.error);
  });
});

describe("login sem permissão", () => {
  test("conta que não é admin não lê reservas nem altera chalés", async () => {
    const { data } = await contas.comum.sb.from("reservas").select("*");
    assert.equal(data?.length ?? 0, 0);
    const u = await contas.comum.sb.from("chales").update({ preco: 1 }).eq("id", chale.id).select();
    assert.equal(u.data?.length ?? 0, 0);
  });
  test("admin bloqueado perde o acesso na hora", async () => {
    const { data } = await contas.bloqueado.sb.from("reservas").select("*");
    assert.equal(data?.length ?? 0, 0);
    const p = await contas.bloqueado.sb.rpc("registrar_push", { p_endpoint: "https://example.com/x", p_p256dh: "x", p_auth: "y" });
    assert.ok(p.error);
  });
  test("ninguém se cadastra sozinho (cadastro público desligado)", async () => {
    const { error } = await novoCliente().auth.signUp({ email: `teste.signup.${sufixo}@example.com`, password: "Senha1234" });
    assert.ok(error);
  });
});
