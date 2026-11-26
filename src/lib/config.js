// =====================================================================
//  CONFIGURAÇÃO DO SITE
//  - SUPABASE: endereço e chave PÚBLICA do projeto (podem ficar no código;
//    quem protege os dados são as regras do banco). A chave secreta fica só no .env.
//  - SITE: dados de contato e regras de reserva.
// =====================================================================

export const SUPABASE_URL = "https://tceewbmvuguklvrofnjb.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_xjmy95G4b2YHUtd8p5sJ7Q_gjLthrUv";

// Chave pública das notificações push (a privada está no .env e nos segredos do Supabase)
export const VAPID_PUBLIC_KEY = "BCZtuxNQhPrcscBUuZ_LvGH_hb5MO0Ngciw3V1x1DEfTC6i2OEWcJSZcWnVu9j-v56JcFCsSKl4aGUS49B_Q7tU";

// Usuário MASTER: dono do sistema.
// Ele não aparece para os outros administradores e não pode ser bloqueado nem apagado pelo painel.
// (o mesmo e-mail está no banco — supabase/migrations — e nas funções do servidor)
export const MASTER_EMAIL = "alexgoncalves_21@hotmail.com";

// Lista padrão de destaques (com ícone) dos chalés. Aparece pré-preenchida ao criar um chalé novo e no botão
// "Carregar lista padrão" do painel (Chalés → Editar). Os ícones são os ids de CHALE_ICONS em src/lib/utils.js.
export const DESTAQUES_PADRAO = [
  { icone: "geladeira", texto: "1 Frigobar" },
  { icone: "ar", texto: "1 Ar-condicionado" },
  { icone: "banheiro", texto: "1 Banheiro com box" },
  { icone: "bed", texto: "Roupa de cama completa" },
  { icone: "travesseiro", texto: "Travesseiro" },
  { icone: "toalha", texto: "Toalha de banho" },
  { icone: "sabonete", texto: "Sabonete" },
  { icone: "tv", texto: "Televisão Smart" },
  { icone: "wifi", texto: "Wi-Fi" },
];

export const SITE = {
  nome: "Pousada Encanto do Sol",
  // WhatsApp com DDI + DDD + número, só dígitos. Ex.: 5573999999999
  whatsapp: "5527999081774",
  email: "encantadosolp@gmail.com",
  instagram: "", // ex.: "chalespraiadapaixao" (sem @). Deixe vazio para ocultar
  endereco: "Praia da Paixão", // acrescente rua e número quando quiser (ex.: "Rua das Palmeiras, 100 — Praia da Paixão")
  // Localização exata da pousada (o mapa e o botão "Como chegar" usam estas coordenadas)
  latitude: -17.250483,
  longitude: -39.219574,

  checkInHora: "14:00",
  checkOutHora: "12:00",
  minNoites: 1,
  sinalPercent: 50, // % de sinal solicitado para confirmar a reserva (apenas texto informativo)
  // Vídeo padrão dos chalés (aparece nos detalhes de todos eles). Deixe vazio para ocultar.
  videoChales: "/assets/chales.mp4?v=1",
  videoPoster: "/assets/chales-poster.jpg?v=1",
  idadeCriancaPadrao: 13, // criança = de 0 até esta idade; a partir da idade seguinte conta como adulto (cada chalé pode mudar no painel)
  aceitaPets: true, // mostra a opção "Viajando com pets?" na reserva (false = oculta)
  maxNoites: 30, // máximo de noites numa pré-reserva pelo site (o banco também limita a 30)
};
