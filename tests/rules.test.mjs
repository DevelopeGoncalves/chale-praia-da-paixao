import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, writeBatch, serverTimestamp } from "firebase/firestore";
import fs from "node:fs";
const env = await initializeTestEnvironment({ projectId: "demo-chales", firestore: { rules: fs.readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8089 } });
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const MASTER = "alexgoncalves_21@hotmail.com";

await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  await setDoc(doc(db, "chales/c1"), { nome: "Chalé 1", preco: 500, capacidade: 5, maxCriancas: 2, quartos: 1, ativo: true, fotos: [], comodidades: [], ordem: 1, descricao: "" });
  await setDoc(doc(db, "chales/c4"), { nome: "Chalé Temporada", preco: 250, precoMin: 250, precoMax: 500, capacidade: 5, ativo: true, temporadas: [{ id: "t1", nome: "Alta", inicio: "2030-01-01", fim: "2030-01-10", preco: 500 }] });
  await setDoc(doc(db, "chales/c2"), { nome: "Chalé Oculto", preco: 300, capacidade: 2, ativo: false });
  await setDoc(doc(db, "chales/c3"), { nome: "Chalé Quebrado", preco: 380.5, capacidade: 3, ativo: true });
  await setDoc(doc(db, "admins/adminA"), { nome: "A", email: "a@x.com", ativo: true });
  await setDoc(doc(db, "admins/adminB"), { nome: "B", email: "b@x.com", ativo: true });
  await setDoc(doc(db, "admins/blocked"), { nome: "Bloq", email: "blk@x.com", ativo: false });
  await setDoc(doc(db, "reservas/r1"), { chaleId: "c1", nome: "Hóspede", status: "pendente" });
  await setDoc(doc(db, "ocupacao/r1"), { chaleId: "c1", checkIn: day(3), checkOut: day(5), status: "pendente" });
  await setDoc(doc(db, "fotos/f1"), { data: "data:image/jpeg;base64,AAAA" });
});

const pw = { firebase: { sign_in_provider: "password" } };
const ctx = {
  visitante: env.unauthenticatedContext().firestore(),
  qualquerConta: env.authenticatedContext("rando", { email: "r@x.com", ...pw }).firestore(),
  admin: env.authenticatedContext("adminA", { email: "a@x.com", ...pw }).firestore(),
  bloqueado: env.authenticatedContext("blocked", { email: "blk@x.com", ...pw }).firestore(),
  master: env.authenticatedContext("m1", { email: MASTER, ...pw }).firestore(),
  masterFalsoGoogle: env.authenticatedContext("m2", { email: MASTER, firebase: { sign_in_provider: "google.com" } }).firestore(),
};

let ok = 0, bad = 0, n = 0;
async function T(nome, quem, esperado, fn) {
  const db = ctx[quem];
  try {
    if (esperado) await assertSucceeds(fn(db)); else await assertFails(fn(db));
    ok++; console.log(`  ✔ ${nome}`);
  } catch (e) { bad++; console.log(`  ✘ ${nome}  -> ${e.message.split("\n")[0]}`); }
}
const pre = (over = {}, ocupOver = {}, id = "t" + ++n) => (db) => {
  const r = { chaleId: "c1", chaleNome: "Chalé 1", checkIn: day(10), checkOut: day(12), noites: 2, hospedes: 2, adultos: 2, criancas: [], pets: false, nome: "Fulano de Tal", telefone: "(73) 99999-0000", email: "", obs: "", total: 1000, status: "pendente", origem: "site", ...over };
  const b = writeBatch(db);
  b.set(doc(db, "reservas", id), { ...r, criadoEm: serverTimestamp() });
  b.set(doc(db, "ocupacao", id), { chaleId: r.chaleId, checkIn: r.checkIn, checkOut: r.checkOut, status: "pendente", ...ocupOver });
  return b.commit();
};

console.log("\nVISITANTE (sem login)");
await T("vê chalés", "visitante", true, (db) => getDocs(collection(db, "chales")));
await T("vê calendário (ocupação)", "visitante", true, (db) => getDocs(collection(db, "ocupacao")));
await T("vê fotos", "visitante", true, (db) => getDoc(doc(db, "fotos/f1")));
await T("NÃO lê reservas (dados dos hóspedes)", "visitante", false, (db) => getDocs(collection(db, "reservas")));
await T("NÃO lê uma reserva pelo ID", "visitante", false, (db) => getDoc(doc(db, "reservas/r1")));
await T("NÃO lê administradores", "visitante", false, (db) => getDocs(collection(db, "admins")));
await T("NÃO muda preço de chalé", "visitante", false, (db) => updateDoc(doc(db, "chales/c1"), { preco: 1 }));
await T("NÃO cria chalé", "visitante", false, (db) => setDoc(doc(db, "chales/hack"), { nome: "x" }));
await T("NÃO apaga chalé", "visitante", false, (db) => deleteDoc(doc(db, "chales/c1")));
await T("faz pré-reserva válida", "visitante", true, pre());
await T("NÃO bloqueia datas sem reserva (só ocupação)", "visitante", false, (db) => setDoc(doc(db, "ocupacao/fake"), { chaleId: "c1", checkIn: day(20), checkOut: day(25), status: "pendente" }));
await T("NÃO cria reserva sem a ocupação junto", "visitante", false, (db) => setDoc(doc(db, "reservas/sozinha"), { chaleId: "c1", chaleNome: "Chalé 1", checkIn: day(10), checkOut: day(12), noites: 2, hospedes: 2, adultos: 2, criancas: [], pets: false, nome: "Fulano", telefone: "73999990000", email: "", obs: "", total: 1000, status: "pendente", origem: "site", criadoEm: serverTimestamp() }));
await T("NÃO frauda valor (total R$ 0)", "visitante", false, pre({ total: 0 }));
await T("temporada: diária padrão (2 noites x 250 = 500)", "visitante", true, pre({ chaleId: "c4", chaleNome: "Chalé Temporada", total: 500 }));
await T("temporada: valor de temporada (2 noites x 500 = 1000)", "visitante", true, pre({ chaleId: "c4", chaleNome: "Chalé Temporada", total: 1000 }));
await T("temporada: período misturado (250 + 500 = 750)", "visitante", true, pre({ chaleId: "c4", chaleNome: "Chalé Temporada", total: 750 }));
await T("temporada: NÃO aceita abaixo da menor diária (400)", "visitante", false, pre({ chaleId: "c4", chaleNome: "Chalé Temporada", total: 400 }));
await T("temporada: NÃO aceita acima da maior diária (1100)", "visitante", false, pre({ chaleId: "c4", chaleNome: "Chalé Temporada", total: 1100 }));
await T("temporada: NÃO aceita total em texto", "visitante", false, pre({ chaleId: "c4", chaleNome: "Chalé Temporada", total: "750" }));
await T("NÃO frauda nome do chalé", "visitante", false, pre({ chaleNome: "Outro" }));
await T("NÃO passa da capacidade", "visitante", false, pre({ hospedes: 9 }));
await T("NÃO passa da capacidade (adultos + crianças)", "visitante", false, pre({ hospedes: 6, adultos: 4, criancas: [3, 5] }));
await T("família com crianças (2 adultos + 2 crianças de 3 e 10 anos + pet)", "visitante", true, pre({ hospedes: 4, adultos: 2, criancas: [3, 10], pets: true }));
await T("NÃO passa do limite de crianças do chalé (máx. 2)", "visitante", false, pre({ hospedes: 4, adultos: 1, criancas: [3, 5, 9] }));
await T("aceita exatamente o limite de crianças (2)", "visitante", true, pre({ hospedes: 3, adultos: 1, criancas: [3, 5] }));
await T("chalé sem limite definido: padrão = capacidade - 1 (3 pessoas: 1 adulto + 2 crianças)", "visitante", true, pre({ chaleId: "c3", chaleNome: "Chalé Quebrado", hospedes: 3, adultos: 1, criancas: [4, 6], total: 761 }));
await T("chalé sem limite definido: NÃO aceita só crianças (3 crianças, 0 adultos)", "visitante", false, pre({ chaleId: "c3", chaleNome: "Chalé Quebrado", hospedes: 3, adultos: 0, criancas: [4, 6, 8], total: 761 }));
await T("aceita criança de 0 anos (bebê)", "visitante", true, pre({ hospedes: 3, adultos: 2, criancas: [0] }));
await T("NÃO aceita criança de 18 anos (isso é adulto)", "visitante", false, pre({ hospedes: 3, adultos: 2, criancas: [18] }));
await T("NÃO aceita idade negativa", "visitante", false, pre({ hospedes: 3, adultos: 2, criancas: [-1] }));
await T("NÃO aceita idade em texto", "visitante", false, pre({ hospedes: 3, adultos: 2, criancas: ["5"] }));
await T("NÃO aceita total de hóspedes diferente da soma", "visitante", false, pre({ hospedes: 2, adultos: 2, criancas: [4] }));
await T("NÃO aceita zero adultos", "visitante", false, pre({ hospedes: 1, adultos: 0, criancas: [5] }));
await T("NÃO aceita pets que não seja sim/não", "visitante", false, pre({ pets: "sim" }));
await T("NÃO aceita reserva sem a composição dos hóspedes", "visitante", false, (db) => { const b = writeBatch(db); b.set(doc(db, "reservas/semcomp"), { chaleId: "c1", chaleNome: "Chalé 1", checkIn: day(10), checkOut: day(12), noites: 2, hospedes: 2, nome: "Fulano", telefone: "73999990000", email: "", obs: "", total: 1000, status: "pendente", origem: "site", criadoEm: serverTimestamp() }); b.set(doc(db, "ocupacao/semcomp"), { chaleId: "c1", checkIn: day(10), checkOut: day(12), status: "pendente" }); return b.commit(); });
await T("NÃO reserva no passado", "visitante", false, pre({ checkIn: day(-10), checkOut: day(-8) }));
await T("NÃO reserva a mais de 2 anos", "visitante", false, pre({ checkIn: day(900), checkOut: day(902) }));
await T("NÃO mente o nº de noites", "visitante", false, pre({ noites: 1, total: 500 }));
await T("NÃO reserva mais de 30 noites", "visitante", false, pre({ checkIn: day(10), checkOut: day(41), noites: 31, total: 15500 }));
await T("NÃO cria reserva já confirmada", "visitante", false, pre({ status: "confirmada" }, { status: "confirmada" }));
await T("NÃO reserva chalé oculto", "visitante", false, pre({ chaleId: "c2", chaleNome: "Chalé Oculto", total: 600 }));
await T("NÃO reserva chalé inexistente", "visitante", false, pre({ chaleId: "naoexiste", chaleNome: "x" }));
await T("NÃO grava campo extra", "visitante", false, pre({ admin: true }));
await T("NÃO usa data inválida", "visitante", false, pre({ checkIn: "2026-13-40" }));
await T("NÃO grava telefone com código", "visitante", false, pre({ telefone: "<script>alert(1)</script>" }));
await T("NÃO grava e-mail inválido", "visitante", false, pre({ email: "naoeemail" }));
await T("NÃO marca no calendário datas diferentes da reserva", "visitante", false, pre({}, { checkOut: day(30) }));
await T("aceita diária quebrada (R$ 380,50 × 2)", "visitante", true, pre({ chaleId: "c3", chaleNome: "Chalé Quebrado", hospedes: 1, adultos: 1, total: 761 }));
await T("NÃO altera ocupação existente", "visitante", false, (db) => updateDoc(doc(db, "ocupacao/r1"), { status: "confirmada" }));
await T("NÃO apaga ocupação", "visitante", false, (db) => deleteDoc(doc(db, "ocupacao/r1")));
await T("NÃO altera reserva", "visitante", false, (db) => updateDoc(doc(db, "reservas/r1"), { status: "confirmada" }));
await T("NÃO apaga reserva", "visitante", false, (db) => deleteDoc(doc(db, "reservas/r1")));
await T("NÃO envia foto", "visitante", false, (db) => setDoc(doc(db, "fotos/x"), { data: "data:image/jpeg;base64,AAAA" }));
await T("NÃO apaga foto", "visitante", false, (db) => deleteDoc(doc(db, "fotos/f1")));
await T("NÃO se cadastra como admin", "visitante", false, (db) => setDoc(doc(db, "admins/eu"), { nome: "x", email: "x@x.com", ativo: true }));
await T("NÃO grava em coleção desconhecida", "visitante", false, (db) => setDoc(doc(db, "lixo/1"), { a: 1 }));

console.log("\nCONTA QUALQUER (criou login, mas não é admin)");
await T("NÃO lê reservas", "qualquerConta", false, (db) => getDocs(collection(db, "reservas")));
await T("NÃO lê administradores", "qualquerConta", false, (db) => getDocs(collection(db, "admins")));
await T("NÃO se transforma em admin", "qualquerConta", false, (db) => setDoc(doc(db, "admins/rando"), { nome: "x", email: "r@x.com", ativo: true }));
await T("NÃO altera chalé", "qualquerConta", false, (db) => updateDoc(doc(db, "chales/c1"), { preco: 1 }));
await T("NÃO envia foto", "qualquerConta", false, (db) => setDoc(doc(db, "fotos/x"), { data: "data:image/jpeg;base64,AAAA" }));

console.log("\nFALSO MASTER (mesmo e-mail, mas login pelo Google)");
await T("NÃO lê reservas", "masterFalsoGoogle", false, (db) => getDocs(collection(db, "reservas")));
await T("NÃO cria admin", "masterFalsoGoogle", false, (db) => setDoc(doc(db, "admins/novo"), { nome: "x", email: "y@x.com", ativo: true }));

console.log("\nADMIN BLOQUEADO");
await T("NÃO lê reservas", "bloqueado", false, (db) => getDocs(collection(db, "reservas")));
await T("NÃO altera chalé", "bloqueado", false, (db) => updateDoc(doc(db, "chales/c1"), { preco: 1 }));
await T("NÃO se desbloqueia", "bloqueado", false, (db) => updateDoc(doc(db, "admins/blocked"), { ativo: true }));

console.log("\nADMIN");
await T("lê reservas", "admin", true, (db) => getDocs(collection(db, "reservas")));
await T("confirma reserva", "admin", true, (db) => updateDoc(doc(db, "reservas/r1"), { status: "confirmada" }));
await T("atualiza ocupação", "admin", true, (db) => setDoc(doc(db, "ocupacao/r1"), { chaleId: "c1", checkIn: day(3), checkOut: day(5), status: "confirmada" }));
await T("altera chalé", "admin", true, (db) => updateDoc(doc(db, "chales/c1"), { descricao: "nova" }));
await T("lança reserva/bloqueio pelo painel", "admin", true, (db) => { const b = writeBatch(db); b.set(doc(db, "reservas/adm1"), { chaleId: "c1", status: "bloqueio", origem: "admin", checkIn: day(40), checkOut: day(42) }); b.set(doc(db, "ocupacao/adm1"), { chaleId: "c1", checkIn: day(40), checkOut: day(42), status: "bloqueio" }); return b.commit(); });
await T("envia foto", "admin", true, (db) => setDoc(doc(db, "fotos/nova"), { data: "data:image/jpeg;base64," + "A".repeat(700000), criadoEm: serverTimestamp() }));
await T("NÃO envia arquivo que não é imagem", "admin", false, (db) => setDoc(doc(db, "fotos/html"), { data: "<script>alert(1)</script>" }));
await T("NÃO envia foto acima de 1 MB", "admin", false, (db) => setDoc(doc(db, "fotos/grande"), { data: "data:image/jpeg;base64," + "A".repeat(1000001) }));
await T("vê lista de admins", "admin", true, (db) => getDocs(collection(db, "admins")));
await T("cria outro admin", "admin", true, (db) => setDoc(doc(db, "admins/novoC"), { nome: "C", email: "c@x.com", ativo: true, criadoEm: serverTimestamp() }));
await T("NÃO cria admin com o e-mail do master", "admin", false, (db) => setDoc(doc(db, "admins/fake"), { nome: "x", email: MASTER, ativo: true }));
await T("NÃO cria admin com e-mail do master em MAIÚSCULAS", "admin", false, (db) => setDoc(doc(db, "admins/fake2"), { nome: "x", email: MASTER.toUpperCase(), ativo: true }));
await T("bloqueia outro admin", "admin", true, (db) => updateDoc(doc(db, "admins/adminB"), { ativo: false }));
await T("NÃO bloqueia a si mesmo", "admin", false, (db) => updateDoc(doc(db, "admins/adminA"), { ativo: false }));
await T("NÃO remove a si mesmo", "admin", false, (db) => deleteDoc(doc(db, "admins/adminA")));
await T("NÃO troca o e-mail de outro admin", "admin", false, (db) => updateDoc(doc(db, "admins/adminB"), { email: MASTER }));
await T("remove outro admin", "admin", true, (db) => deleteDoc(doc(db, "admins/novoC")));

console.log("\nMASTER");
await T("lê reservas", "master", true, (db) => getDocs(collection(db, "reservas")));
await T("vê lista de admins", "master", true, (db) => getDocs(collection(db, "admins")));
await T("cria admin", "master", true, (db) => setDoc(doc(db, "admins/novoD"), { nome: "D", email: "d@x.com", ativo: true }));
await T("reativa admin", "master", true, (db) => updateDoc(doc(db, "admins/adminB"), { ativo: true }));
await T("apaga reserva", "master", true, (db) => deleteDoc(doc(db, "reservas/adm1")));

console.log(`\nRESULTADO: ${ok} passaram, ${bad} falharam`);
await env.cleanup();
process.exit(bad ? 1 : 0);
