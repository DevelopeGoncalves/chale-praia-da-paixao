// Camada de dados (Supabase). O resto do app trabalha com objetos em camelCase,
// iguais aos do sistema antigo; aqui eles são convertidos para as colunas do banco.
//
// Tabelas: chales · reservas · admins · push_subscriptions   (ver supabase/migrations)
// Fotos:   Storage, bucket "fotos". No chalé aparecem como "foto:<arquivo>"; links https:// também funcionam.

import { FunctionsHttpError } from "@supabase/supabase-js";
import { MASTER_EMAIL } from "./config.js";

// ---------------------------------------------------------------- conversões
export const chaleDoBanco = (r) => ({
  id: r.id, nome: r.nome, descricao: r.descricao, capacidade: r.capacidade, quartos: r.quartos, preco: Number(r.preco),
  maxCriancas: r.max_criancas, idadeCrianca: r.idade_crianca, camasCasal: r.camas_casal, camasSolteiro: r.camas_solteiro,
  fotos: r.fotos || [], comodidades: r.comodidades || [], destaques: r.destaques || [], categorias: r.categorias || [],
  temporadas: r.temporadas || [], ativo: r.ativo, ordem: r.ordem,
});

export const reservaDoBanco = (r) => ({
  id: r.id, chaleId: r.chale_id, chaleNome: r.chale_nome, checkIn: r.check_in, checkOut: r.check_out, noites: r.noites,
  hospedes: r.hospedes, adultos: r.adultos, criancas: r.criancas || [], pets: r.pets, nome: r.nome, telefone: r.telefone,
  email: r.email, obs: r.obs, total: Number(r.total), entrada: Number(r.entrada || 0), status: r.status, origem: r.origem, criadoEm: r.criado_em,
});

const ordenarChales = (list) => list.sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99) || a.nome.localeCompare(b.nome));

/** Mesma limpeza do sistema antigo antes de gravar */
export function chaleParaBanco(c) {
  const txt = (v, n) => String(v ?? "").trim().slice(0, n);
  const temporadas = (Array.isArray(c.temporadas) ? c.temporadas : [])
    .filter((t) => t && t.inicio && t.fim && Number(t.preco) > 0)
    .map((t) => ({ id: String(t.id), nome: String(t.nome || ""), inicio: t.inicio, fim: t.fim, preco: Number(t.preco) }));
  const destaques = (Array.isArray(c.destaques) ? c.destaques : [])
    .map((d) => ({ icone: txt(d?.icone, 20), texto: txt(d?.texto, 80) }))
    .filter((d) => d.texto)
    .slice(0, 30);
  const categorias = (Array.isArray(c.categorias) ? c.categorias : [])
    .map((k) => ({ icone: txt(k?.icone, 20), titulo: txt(k?.titulo, 60), itens: (Array.isArray(k?.itens) ? k.itens : []).map((i) => txt(i, 80)).filter(Boolean).slice(0, 40) }))
    .filter((k) => k.titulo)
    .slice(0, 12);
  const cap = Math.max(1, Math.min(50, Math.floor(Number(c.capacidade)) || 2));
  const maxKidsRaw = Number.isFinite(Number(c.maxCriancas)) && String(c.maxCriancas ?? "") !== "" ? Math.floor(Number(c.maxCriancas)) : cap - 1;
  const idade = c.idadeCrianca == null || c.idadeCrianca === "" || !Number.isFinite(Number(c.idadeCrianca)) ? null : Math.max(0, Math.min(17, Math.floor(Number(c.idadeCrianca))));
  return {
    nome: txt(c.nome, 80), descricao: String(c.descricao || "").slice(0, 1000), capacidade: cap,
    quartos: Math.max(0, Math.min(50, Math.floor(Number(c.quartos)) || 1)), preco: Math.max(0, Number(c.preco) || 0),
    max_criancas: Math.max(0, Math.min(maxKidsRaw, cap - 1)), idade_crianca: idade,
    camas_casal: Math.max(0, Math.min(10, Math.floor(Number(c.camasCasal)) || 0)),
    camas_solteiro: Math.max(0, Math.min(20, Math.floor(Number(c.camasSolteiro)) || 0)),
    fotos: c.fotos || [], comodidades: c.comodidades || [], destaques, categorias, temporadas,
    ativo: c.ativo !== false, ordem: Number(c.ordem) || 99,
  };
}

const falha = (error) => {
  if (error) throw Object.assign(new Error(error.message), { code: error.code, details: error.details });
};

// ================================================================ SITE PÚBLICO
export async function listChales(sb, { onlyActive = false } = {}) {
  let q = sb.from("chales").select("*");
  if (onlyActive) q = q.eq("ativo", true);
  const { data, error } = await q;
  falha(error);
  return ordenarChales((data || []).map(chaleDoBanco));
}

/** Datas ocupadas a partir de hoje (sem dados pessoais). [{chaleId, checkIn, checkOut, status}] */
export async function listOcupacao(sb) {
  const { data, error } = await sb.rpc("ocupacao");
  falha(error);
  return (data || []).map((o) => ({ chaleId: o.chale_id, checkIn: o.check_in, checkOut: o.check_out, status: o.status }));
}

const ERROS_RESERVA = {
  conflito: "Essas datas acabaram de ser reservadas. Escolha outro período.",
  chale_mudou: "Os dados do chalé foram atualizados. Confira o valor e envie de novo.",
  chale_indisponivel: "Este chalé não está disponível para reserva no momento.",
  periodo_invalido: "Período inválido. Confira as datas (máximo de 30 noites, até 2 anos à frente).",
  hospedes_invalidos: "Confira a quantidade de hóspedes e a idade das crianças.",
  dados_invalidos: "Confira seu nome, WhatsApp e e-mail.",
  limite_envios: "Você já enviou várias pré-reservas na última hora. Fale com a gente pelo WhatsApp!",
};

/** Pré-reserva do hóspede. O banco confere tudo e calcula o valor. Retorna { id, total } */
export async function createReserva(sb, r) {
  const { data, error } = await sb.rpc("criar_pre_reserva", {
    dados: {
      chaleId: r.chaleId, chaleNome: r.chaleNome, checkIn: r.checkIn, checkOut: r.checkOut, adultos: r.adultos,
      criancas: r.criancas || [], pets: !!r.pets, nome: r.nome, telefone: r.telefone, email: r.email || "", obs: r.obs || "", total: r.total,
    },
  });
  if (error) {
    const code = Object.keys(ERROS_RESERVA).find((k) => String(error.message).includes(k)) || "erro";
    throw Object.assign(new Error(ERROS_RESERVA[code] || "Não foi possível enviar agora. Tente novamente ou chame no WhatsApp."), { code });
  }
  return data;
}

// ================================================================ PAINEL
export async function saveChale(sb, c) {
  const row = chaleParaBanco(c);
  const q = c.id ? sb.from("chales").update(row).eq("id", c.id).select("id").single() : sb.from("chales").insert(row).select("id").single();
  const { data, error } = await q;
  falha(error);
  return data.id;
}

export async function deleteChale(sb, id) {
  const { error } = await sb.from("chales").delete().eq("id", id);
  falha(error);
}

/** Envia a foto (já comprimida, Blob) + miniatura e devolve "foto:<arquivo>" */
export async function uploadFoto(sb, blob, mini) {
  const nome = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const up = async (arq, b) => {
    const { error } = await sb.storage.from("fotos").upload(arq, b, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
    falha(error);
  };
  await up(`${nome}.jpg`, blob);
  if (mini) await up(`${nome}_m.jpg`, mini);
  return `foto:${nome}.jpg`;
}

export async function deleteFotos(sb, refs = []) {
  const arqs = refs
    .filter((r) => typeof r === "string" && r.startsWith("foto:"))
    .flatMap((r) => {
      const a = r.slice(5);
      return [a, a.replace(/(\.[a-z0-9]+)$/i, "_m$1")];
    });
  if (!arqs.length) return;
  const { error } = await sb.storage.from("fotos").remove(arqs);
  if (error) console.warn("Não foi possível apagar fotos antigas:", error.message);
}

export async function listReservas(sb) {
  const { data, error } = await sb.from("reservas").select("*").order("criado_em", { ascending: false });
  falha(error);
  return (data || []).map(reservaDoBanco);
}

/** Tempo real: chama onChange() a cada inserção/alteração/exclusão em reservas
 *  (e também quando a conexão fica pronta, para pegar o que chegou enquanto conectava) */
export function subscribeReservas(sb, onChange) {
  const ch = sb
    .channel("reservas-painel-" + Math.random().toString(36).slice(2, 8)) // nome único: o modo dev do React monta duas vezes
    .on("postgres_changes", { event: "*", schema: "public", table: "reservas" }, (p) => onChange(p))
    .subscribe((status) => status === "SUBSCRIBED" && onChange({ eventType: "SUBSCRIBED" }));
  return () => sb.removeChannel(ch);
}

const traduzConflito = (error) => {
  if (error?.code === "23P01") throw new Error("Essas datas já estão ocupadas neste chalé (outra reserva ou bloqueio).");
  falha(error);
};

/** Reserva/bloqueio lançado no painel (status: confirmada | pendente | bloqueio) */
export async function adminCreateReserva(sb, r) {
  const { data, error } = await sb
    .from("reservas")
    .insert({
      chale_id: r.chaleId, chale_nome: r.chaleNome, check_in: r.checkIn, check_out: r.checkOut, noites: r.noites,
      hospedes: r.hospedes || 0, adultos: r.adultos ?? r.hospedes ?? 0, criancas: r.criancas || [], pets: !!r.pets,
      nome: r.nome || "", telefone: r.telefone || "", email: r.email || "", obs: r.obs || "", total: r.total || 0, status: r.status, origem: "admin",
      // só envia quando há entrada: assim o painel continua salvando mesmo antes de rodar a migração do banco
      ...(Number(r.entrada) > 0 ? { entrada: Number(r.entrada) } : {}),
    })
    .select("id")
    .single();
  traduzConflito(error);
  return data.id;
}

/** Edita uma reserva/bloqueio já lançado (datas, chalé, hóspedes, valores, observações) */
export async function updateReserva(sb, r, d) {
  const patch = {
    chale_id: d.chaleId, chale_nome: d.chaleNome, check_in: d.checkIn, check_out: d.checkOut, noites: d.noites,
    hospedes: d.hospedes || 0, adultos: d.adultos ?? d.hospedes ?? 0, criancas: d.criancas || [], pets: !!d.pets,
    nome: d.nome || "", telefone: d.telefone || "", obs: d.obs || "", total: d.total || 0,
  };
  // só envia a entrada quando mudou: assim a edição funciona mesmo antes de rodar a migração da entrada
  if (Math.round(Number(d.entrada || 0) * 100) !== Math.round(Number(r.entrada || 0) * 100)) patch.entrada = Number(d.entrada || 0);
  const { error } = await sb.from("reservas").update(patch).eq("id", r.id);
  if (error && /entrada/i.test(error.message || "") && /column|schema cache/i.test(error.message || ""))
    throw new Error("O banco ainda não tem o campo de entrada. Rode a migração 20261215000001_entrada.sql no Supabase.");
  traduzConflito(error);
}

/** Registra o valor da entrada (sinal) já recebido. O restante é total - entrada. */
export async function setReservaEntrada(sb, r, valor) {
  const v = Math.round(Number(valor) * 100) / 100;
  if (!(v >= 0)) throw new Error("Informe um valor válido para a entrada.");
  if (v > Number(r.total || 0) + 0.001) throw new Error("A entrada não pode ser maior que o valor total.");
  const { error } = await sb.from("reservas").update({ entrada: v }).eq("id", r.id);
  if (error && /entrada/i.test(error.message || "") && /column|schema cache/i.test(error.message || ""))
    throw new Error("O banco ainda não tem o campo de entrada. Rode a migração 20261215000001_entrada.sql no Supabase.");
  falha(error);
}

export async function setReservaStatus(sb, r, status) {
  const { error } = await sb.from("reservas").update({ status }).eq("id", r.id);
  traduzConflito(error);
}

export async function deleteReserva(sb, r) {
  const { error } = await sb.from("reservas").delete().eq("id", r.id);
  falha(error);
}

// ================================================================ LOGIN
export const isMasterEmail = (email) => String(email || "").trim().toLowerCase() === MASTER_EMAIL.toLowerCase();

/** Quem está logado tem acesso ao painel? -> { email, uid, master } ou null */
export async function perfil(sb, user) {
  if (!user) return null;
  if (isMasterEmail(user.email)) return { email: user.email, uid: user.id, master: true };
  const { data } = await sb.from("admins").select("ativo, nome").eq("id", user.id).maybeSingle();
  if (data?.ativo) return { email: user.email, uid: user.id, master: false, nome: data.nome };
  return null;
}

export async function login(sb, email, senha) {
  const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha });
  if (error) throw Object.assign(new Error(error.message), { code: error.code || error.status });
}

export async function logout(sb) {
  await sb.auth.signOut();
}

/** Troca a senha de quem está logado (confere a senha atual antes) */
export async function changePassword(sb, email, atual, nova) {
  const { error: e1 } = await sb.auth.signInWithPassword({ email, password: atual });
  if (e1) throw Object.assign(new Error("Senha atual incorreta."), { code: "wrong-password" });
  const { error } = await sb.auth.updateUser({ password: nova });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}

// ================================================================ USUÁRIOS (o master nunca aparece)
export async function listUsuarios(sb) {
  const { data, error } = await sb.from("admins").select("*");
  falha(error);
  return (data || [])
    .filter((u) => !isMasterEmail(u.email))
    .map((u) => ({ id: u.id, nome: u.nome, email: u.email, ativo: u.ativo, criadoEm: u.criado_em }))
    .sort((a, b) => (a.nome || a.email || "").localeCompare(b.nome || b.email || ""));
}

async function chamarUsuarios(sb, corpo) {
  const { data, error } = await sb.functions.invoke("admin-usuarios", { body: corpo });
  if (error) {
    let msg = error.message;
    if (error instanceof FunctionsHttpError) {
      try {
        msg = (await error.context.json()).erro || msg;
      } catch {}
    }
    throw new Error(msg);
  }
  return data;
}
export const createUsuario = (sb, { nome, email, senha }) => chamarUsuarios(sb, { acao: "criar", nome, email, senha });
export const setUsuarioAtivo = (sb, u, ativo) => chamarUsuarios(sb, { acao: "ativo", id: u.id, ativo });
export const deleteUsuario = (sb, u) => chamarUsuarios(sb, { acao: "remover", id: u.id });
