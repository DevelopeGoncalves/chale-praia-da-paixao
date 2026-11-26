// =====================================================================
//  CONFIGURAÇÃO DO SITE
//  1) Cole abaixo os dados do seu projeto Firebase
//     (Console Firebase > Configurações do projeto > Seus apps > Web)
//  2) Ajuste os dados de contato em SITE
//
//  Enquanto o apiKey estiver vazio, o site roda em MODO DEMONSTRAÇÃO
//  (dados salvos só no seu navegador) para você testar tudo.
// =====================================================================

export const firebaseConfig = {
  apiKey: "AIzaSyBPjzA1v2tPjVGAbEkDRN32Up93n6RfZNc",
  authDomain: "chale-praia-da-paixao.firebaseapp.com",
  projectId: "chale-praia-da-paixao",
  storageBucket: "chale-praia-da-paixao.firebasestorage.app",
  messagingSenderId: "1035041517139",
  appId: "1:1035041517139:web:34efbf14e57898754c60a6",
};

// Usuário MASTER: dono do sistema.
// Ele não aparece para os outros administradores e não pode ser apagado pelo painel.
// (o mesmo e-mail está em firestore.rules — se trocar aqui, troque lá também)
export const MASTER_EMAIL = "alexgoncalves_21@hotmail.com";

// Lista padrão de destaques (com ícone) dos chalés. Aparece pré-preenchida ao criar um chalé novo e no botão
// "Carregar lista padrão" do painel (Chalés → Editar). Os ícones são os ids de CHALE_ICONS em js/utils.js.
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
  whatsapp: "5500000000000",
  email: "contato@seudominio.com.br",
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
  videoChales: "assets/chales.mp4?v=1",
  videoPoster: "assets/chales-poster.jpg?v=1",
  idadeCriancaPadrao: 13, // criança = de 0 até esta idade; a partir da idade seguinte conta como adulto (cada chalé pode mudar no painel)
  aceitaPets: true, // mostra a opção "Viajando com pets?" na reserva (false = oculta)
  maxNoites: 30, // máximo de noites numa pré-reserva pelo site (as regras do Firestore também limitam a 30)

  // Proteção contra robôs (Firebase App Check + reCAPTCHA v3). Opcional, mas recomendado com tráfego pago.
  // Cole aqui a "chave do site" do reCAPTCHA v3 (passo a passo no README). Vazio = desligado.
  appCheckSiteKey: "",
};
