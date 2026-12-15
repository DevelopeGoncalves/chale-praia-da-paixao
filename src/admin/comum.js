import { SITE } from "../lib/config.js";
import { brl, dateBR, priceBreakdown } from "../lib/utils.js";

export const STATUS = { pendente: "Pendente", confirmada: "Confirmada", cancelada: "Cancelada", bloqueio: "Bloqueio" };

// senha forte: 8+ caracteres, com letras e números
export const senhaFraca = (s) => s.length < 8 || !/[a-zA-Z]/.test(s) || !/[0-9]/.test(s);
export const SENHA_REGRA = "A senha precisa ter pelo menos 8 caracteres, com letras e números.";

/** Quanto ainda falta pagar (total - entrada) */
export const restanteDe = (r) => Math.max(0, Math.round((Number(r.total || 0) - Number(r.entrada || 0)) * 100) / 100);

/** Linha curta para a lista: "Entrada R$ 250,00 · Restante R$ 250,00" (vazio para bloqueio/cancelada/sem valor) */
export function pagamentoTexto(r) {
  if (r.status === "bloqueio" || r.status === "cancelada" || !(Number(r.total) > 0)) return null;
  const rest = restanteDe(r);
  return rest === 0 ? "✔ Pago por completo" : `Entrada ${brl(r.entrada || 0)} · Restante ${brl(rest)}`;
}

/** Mensagem pronta de WhatsApp para o hóspede, conforme o status */
export function waMsg(r) {
  const nome = (r.nome || "").split(" ")[0];
  const base = `Olá, ${nome}! Aqui é da ${SITE.nome}.`;
  const dados = `${r.chaleNome}, de ${dateBR(r.checkIn)} a ${dateBR(r.checkOut)} (${r.noites} noite${r.noites > 1 ? "s" : ""}), total ${brl(r.total)}`;
  if (r.status === "confirmada") return `${base} Sua reserva está *confirmada*! 🌴\n${dados}.\nCheck-in a partir das ${SITE.checkInHora} e check-out até as ${SITE.checkOutHora}. ${Number(r.entrada) > 0 ? `\nEntrada recebida: ${brl(r.entrada)}. ${restanteDe(r) > 0 ? `Restante: ${brl(restanteDe(r))}.` : "Pagamento completo!"}` : ""}\nMal podemos esperar por você!`;
  if (r.status === "cancelada") return `${base} Sua reserva (${dados}) foi cancelada. Qualquer dúvida, estamos à disposição.`;
  const sinal = brl((r.total * SITE.sinalPercent) / 100);
  return `${base} Recebemos sua pré-reserva:\n${dados}.\nPara confirmar, solicitamos um sinal de ${SITE.sinalPercent}% (${sinal}). Posso te passar os dados para o pagamento?`;
}

/** Valor pelas tabelas de preço atuais; só para pré-reservas do site ainda pendentes */
export function valorDivergente(r, chales) {
  const c = chales.find((x) => x.id === r.chaleId);
  if (!c || r.status !== "pendente" || r.origem !== "site") return null;
  const calc = priceBreakdown(c, r.checkIn, r.checkOut).total;
  return Math.abs(calc - Number(r.total || 0)) > 0.5 ? calc : null;
}

/** Reduz a foto (máx. 1600px, JPEG) antes de enviar. Retorna { blob, url } */
export async function compressImage(file, max = 1600, limit = 900000) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error("imagem inválida"));
      i.src = url;
    });
    let scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    let q = 0.82;
    const cv = document.createElement("canvas");
    for (let k = 0; k < 12; k++) {
      cv.width = Math.max(1, Math.round(img.naturalWidth * scale));
      cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", q));
      if (blob && blob.size <= limit) return { blob, url: URL.createObjectURL(blob) };
      if (q > 0.6) q -= 0.1;
      else scale *= 0.8;
    }
    throw new Error("imagem grande demais");
  } finally {
    URL.revokeObjectURL(url);
  }
}
