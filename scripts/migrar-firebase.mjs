// =====================================================================
//  Migração Firebase -> Supabase  (npm run migrar)
//
//  Copia do Firestore para o Supabase:
//    chales   -> tabela public.chales (mesmos IDs)
//    fotos    -> Supabase Storage, bucket "fotos" (arquivo .jpg/.png/.webp + miniatura _m)
//    reservas -> tabela public.reservas (mesmos IDs; "ocupacao" é recalculada pelo banco)
//  Os usuários/senhas NÃO são migrados (crie de novo no painel, aba Usuários).
//
//  Pode rodar quantas vezes quiser: tudo é "upsert" pelo ID, nada duplica.
//  Rode de novo logo antes de apagar o Firebase para trazer reservas feitas
//  no site antigo enquanto o novo ainda não estava no ar.
//
//  Precisa de: firebase-admin.json (chave da conta de serviço) e .env com
//  SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.
// =====================================================================
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";

const require = createRequire(import.meta.url);
const admin = require("firebase-admin");

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()])
);
const credPath = new URL("../firebase-admin.json", import.meta.url);
if (!existsSync(credPath)) throw new Error("Arquivo firebase-admin.json não encontrado na pasta do projeto.");

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(readFileSync(credPath, "utf8"))) });
const fdb = admin.firestore();
const sb = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const toIso = (v) => (v && typeof v.toDate === "function" ? v.toDate().toISOString() : v || null);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const intOrNull = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Math.floor(Number(v)));
const arr = (v) => (Array.isArray(v) ? v : []);

async function lerColecao(nome) {
  const snap = await fdb.collection(nome).get();
  return snap.docs.map((d) => {
    const x = d.data();
    for (const k of Object.keys(x)) x[k] = toIso(x[k]) ?? x[k];
    return { id: d.id, ...x };
  });
}

function dataUrlParaArquivo(dataUrl) {
  const m = /^data:(image\/(jpeg|png|webp));base64,(.*)$/s.exec(dataUrl || "");
  if (!m) return null;
  return { tipo: m[1], ext: m[2] === "jpeg" ? "jpg" : m[2], buf: Buffer.from(m[3], "base64") };
}

(async () => {
  console.log("Lendo o Firestore…");
  const [chales, fotos, reservas] = await Promise.all([lerColecao("chales"), lerColecao("fotos"), lerColecao("reservas")]);
  console.log(`  chales: ${chales.length} · fotos: ${fotos.length} · reservas: ${reservas.length}`);

  // cópia de segurança completa (inclui as imagens em texto)
  mkdirSync(new URL("../backup-firebase/", import.meta.url), { recursive: true });
  const carimbo = new Date().toISOString().replace(/[:.]/g, "-");
  writeFileSync(new URL(`../backup-firebase/firestore-${carimbo}.json`, import.meta.url), JSON.stringify({ chales, fotos, reservas }, null, 1));
  console.log(`  cópia de segurança salva em backup-firebase/firestore-${carimbo}.json`);

  // npm run migrar -- --so-reservas  -> não mexe em chalés/fotos (não desfaz o que você já editou no painel novo)
  const soReservas = process.argv.includes("--so-reservas");
  const linhas = [];
  if (!soReservas) {
  // ---------------------------------------------------------- FOTOS -> Storage
  console.log("Enviando fotos para o Storage…");
  const novoNome = new Map(); // id antigo (sem _m) -> "arquivo.ext"
  let enviadas = 0;
  for (const f of fotos) {
    const arq = dataUrlParaArquivo(f.data);
    if (!arq) {
      console.warn(`  ! foto ${f.id} ignorada (formato desconhecido)`);
      continue;
    }
    const caminho = `${f.id}.${arq.ext}`; // "<id>.jpg" e a miniatura "<id>_m.jpg"
    const { error } = await sb.storage.from("fotos").upload(caminho, arq.buf, { contentType: arq.tipo, upsert: true, cacheControl: "31536000" });
    if (error) throw new Error(`Falha ao enviar ${caminho}: ${error.message}`);
    if (!f.id.endsWith("_m")) novoNome.set(f.id, caminho);
    enviadas++;
  }
  console.log(`  ${enviadas} arquivos enviados`);

  // "foto:<id>" -> "foto:<id>.jpg" (links https:// continuam iguais)
  const refNova = (r) => {
    if (typeof r !== "string" || !r.startsWith("foto:")) return r;
    const id = r.slice(5);
    if (novoNome.has(id)) return "foto:" + novoNome.get(id);
    if (/\.(jpg|png|webp)$/.test(id)) return r; // já migrada
    console.warn(`  ! referência ${r} sem foto correspondente (mantida)`);
    return r;
  };

  // ---------------------------------------------------------- CHALÉS
  console.log("Gravando chalés…");
  linhas.push(...chales.map((c) => ({
    id: c.id,
    nome: String(c.nome || "Chalé").slice(0, 80),
    descricao: String(c.descricao || ""),
    capacidade: Math.max(1, Math.floor(num(c.capacidade, 2))),
    quartos: Math.max(0, Math.floor(num(c.quartos, 1))),
    preco: num(c.preco),
    max_criancas: intOrNull(c.maxCriancas),
    idade_crianca: intOrNull(c.idadeCrianca),
    camas_casal: Math.floor(num(c.camasCasal)),
    camas_solteiro: Math.floor(num(c.camasSolteiro)),
    fotos: arr(c.fotos).map(refNova),
    comodidades: arr(c.comodidades),
    destaques: arr(c.destaques),
    categorias: arr(c.categorias),
    temporadas: arr(c.temporadas).map((t) => ({ id: String(t.id), nome: String(t.nome || ""), inicio: t.inicio, fim: t.fim, preco: num(t.preco) })),
    ativo: c.ativo !== false,
    ordem: Math.floor(num(c.ordem, 99)),
  })));
  if (linhas.length) {
    const { error } = await sb.from("chales").upsert(linhas, { onConflict: "id" });
    if (error) throw new Error("Falha ao gravar chalés: " + error.message);
  }
  console.log(`  ${linhas.length} chalés gravados`);
  } // fim de !soReservas

  // ---------------------------------------------------------- RESERVAS
  console.log("Gravando reservas…");
  const { data: chalesSb } = await sb.from("chales").select("id");
  const idsChales = new Set((chalesSb || []).map((c) => c.id));
  const rs = reservas.map((r) => ({
    id: r.id,
    chale_id: idsChales.has(r.chaleId) ? r.chaleId : null,
    chale_nome: String(r.chaleNome || ""),
    check_in: r.checkIn,
    check_out: r.checkOut,
    noites: Math.max(1, Math.floor(num(r.noites, 1))),
    hospedes: Math.floor(num(r.hospedes)),
    adultos: Math.floor(num(r.adultos ?? r.hospedes)),
    criancas: arr(r.criancas).map((a) => Math.floor(num(a))),
    pets: !!r.pets,
    nome: String(r.nome || ""),
    telefone: String(r.telefone || ""),
    email: String(r.email || ""),
    obs: String(r.obs || ""),
    total: num(r.total),
    status: ["pendente", "confirmada", "cancelada", "bloqueio"].includes(r.status) ? r.status : "pendente",
    origem: r.origem === "site" ? "site" : "admin",
    criado_em: r.criadoEm || new Date().toISOString(),
  }));
  let ok = 0;
  for (const r of rs) {
    // uma por vez: se duas reservas antigas se sobrepõem, o banco recusa só a repetida (e avisamos)
    const { error } = await sb.from("reservas").upsert(r, { onConflict: "id", ignoreDuplicates: true }); // não sobrescreve o que já foi alterado no painel novo
    if (error) console.warn(`  ! reserva ${r.id} (${r.nome}, ${r.check_in} a ${r.check_out}) não gravada: ${error.message}`);
    else ok++;
  }
  console.log(`  ${ok} de ${rs.length} reservas gravadas`);

  // ---------------------------------------------------------- CONFERÊNCIA
  const conta = async (t) => (await sb.from(t).select("*", { count: "exact", head: true })).count;
  const { data: arquivos } = await sb.storage.from("fotos").list("", { limit: 1000 });
  console.log("\nConferência no Supabase:");
  console.log(`  chales:   ${await conta("chales")} (Firebase: ${chales.length})`);
  console.log(`  reservas: ${await conta("reservas")} (Firebase: ${reservas.length})`);
  console.log(`  fotos:    ${arquivos?.length ?? "?"} arquivos (Firebase: ${fotos.length})`);
  console.log("\nMigração concluída.");
  process.exit(0);
})().catch((e) => {
  console.error("\nERRO:", e.message);
  process.exit(1);
});
