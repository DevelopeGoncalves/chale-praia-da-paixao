// Envia notificação (Web Push) para todos os aparelhos com o painel instalado.
//
// Duas formas de chamar:
//  1) Pelo banco, a cada pré-reserva do site (gatilho reservas_notificar):
//       POST { reserva_id }  com o cabeçalho x-webhook-secret
//  2) Pelo painel, botão "Enviar notificação de teste":
//       POST { teste: true } com o login do usuário (Authorization: Bearer <token>)
//       -> manda só para os aparelhos de quem pediu
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const MASTER = "alexgoncalves_21@hotmail.com";
const SECRET = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";
webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:encantadosolp@gmail.com",
  Deno.env.get("VAPID_PUBLIC_KEY") ?? "",
  Deno.env.get("VAPID_PRIVATE_KEY") ?? "",
);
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

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dBR = (s: string) => (s ? s.split("-").reverse().slice(0, 2).join("/") : "");

type Sub = { endpoint: string; p256dh: string; auth: string };

async function enviar(subs: Sub[], payload: Record<string, unknown>) {
  const corpo = JSON.stringify(payload);
  let enviadas = 0;
  const falhas: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, corpo, {
          TTL: 60 * 60 * 24,
          urgency: "high",
          topic: String(payload.tag ?? "reserva").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32),
        });
        enviadas++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        // aparelho desinstalou / tirou a permissão: remove da lista
        if (code === 404 || code === 410) await sb.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        falhas.push(`${code ?? "erro"}: ${(e as Error).message?.slice(0, 120)}`);
      }
    }),
  );
  return { aparelhos: subs.length, enviadas, falhas };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const body = await req.json().catch(() => ({}));

  // ---------------------------------------------------------- teste pelo painel
  if (body?.teste) {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = await sb.auth.getUser(token);
    const user = u?.user;
    if (!user) return json({ erro: "faça login" }, 401);
    const master = (user.email ?? "").toLowerCase() === MASTER;
    if (!master) {
      const { data: a } = await sb.from("admins").select("ativo").eq("id", user.id).maybeSingle();
      if (!a?.ativo) return json({ erro: "sem permissão" }, 403);
    }
    const { data: subs } = await sb.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", user.id);
    const r = await enviar(subs ?? [], {
      title: "Notificações ativadas ✅",
      body: "Este aparelho vai avisar na hora sempre que chegar uma pré-reserva pelo site.",
      tag: "teste",
      url: "/admin/",
    });
    return json(r);
  }

  // ---------------------------------------------------------- nova pré-reserva (chamada pelo banco)
  if (!SECRET || req.headers.get("x-webhook-secret") !== SECRET) return json({ erro: "proibido" }, 401);
  const id = String(body?.reserva_id ?? "");
  const { data: r } = await sb
    .from("reservas")
    .select("id, nome, chale_nome, check_in, check_out, noites, hospedes, total, status, origem")
    .eq("id", id)
    .maybeSingle();
  if (!r) return json({ erro: "reserva não encontrada" }, 404);

  const { data: subs, error } = await sb.rpc("push_destinos");
  if (error) return json({ erro: error.message }, 500);

  const res = await enviar(subs ?? [], {
    title: "Nova pré-reserva! 🏖️",
    body: `${r.nome} · ${r.chale_nome}\n${dBR(r.check_in)} → ${dBR(r.check_out)} · ${r.noites} noite${r.noites > 1 ? "s" : ""} · ${r.hospedes} hósp. · ${brl(r.total)}`,
    tag: "reserva-" + r.id,
    url: "/admin/#reserva=" + r.id,
    reservaId: r.id,
  });
  console.log(`reserva ${r.id}: ${res.enviadas}/${res.aparelhos} enviadas`, res.falhas.join(" | "));
  return json(res);
});
