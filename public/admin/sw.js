// Service worker do Painel (app instalável): recebe as notificações push e abre o painel ao tocar.
// Escopo: /admin/  (o site público não usa service worker)
// Feito para funcionar no iPhone (Safari/WebKit): a notificação é mostrada primeiro, só com opções
// que o iOS aceita; o resto (avisar o painel aberto, contador no ícone) é extra e nunca atrapalha.
const VERSAO = "painel-v2";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    try {
      d = { body: event.data ? event.data.text() : "" };
    } catch {}
  }
  const title = d.title || "Nova pré-reserva!";
  const opcoes = {
    body: d.body || "Abra o painel para ver os detalhes.",
    icon: "/admin/icons/icon-192.png",
    tag: d.tag || "reserva",
    data: { url: d.url || "/admin/", reservaId: d.reservaId || null, versao: VERSAO },
  };

  // 1) a notificação (obrigatória: o iPhone cancela o aviso de apps que recebem push sem mostrar nada)
  event.waitUntil(
    self.registration.showNotification(title, opcoes).catch(() => self.registration.showNotification(title, { body: opcoes.body }))
  );

  // 2) extras, cada um isolado
  event.waitUntil(
    (async () => {
      try {
        const cs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        cs.forEach((c) => c.postMessage({ tipo: "push", dados: d }));
      } catch {}
      try {
        if (d.reservaId && self.navigator && typeof self.navigator.setAppBadge === "function") await self.navigator.setAppBadge();
      } catch {}
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/admin/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const cs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const aberto = cs.find((c) => new URL(c.url).pathname.startsWith("/admin"));
      if (aberto) {
        try {
          aberto.postMessage({ tipo: "abrir", url });
          return await aberto.focus();
        } catch {}
      }
      return self.clients.openWindow(url);
    })()
  );
});
