// Service worker do Painel (app instalável): recebe as notificações push e abre o painel ao tocar.
// Escopo: /admin/  (o site público não usa service worker)
const VERSAO = "painel-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// sem cache offline de propósito: o painel sempre mostra os dados mais recentes.

self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = { title: "Pousada Encanto do Sol", body: event.data ? event.data.text() : "" };
  }
  const title = d.title || "Nova pré-reserva!";
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: d.body || "",
        icon: "/admin/icons/icon-192.png",
        badge: "/admin/icons/badge-96.png",
        tag: d.tag || "reserva",
        renotify: true,
        requireInteraction: d.tag !== "teste",
        vibrate: [200, 100, 200, 100, 300],
        data: { url: d.url || "/admin/", reservaId: d.reservaId || null, versao: VERSAO },
      }),
      // painel aberto: avisa para recarregar a lista na hora
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => cs.forEach((c) => c.postMessage({ tipo: "push", dados: d }))),
      // contador no ícone do app (onde o aparelho suporta)
      self.navigator && "setAppBadge" in self.navigator && d.reservaId ? self.navigator.setAppBadge().catch(() => {}) : null,
    ])
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/admin/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
      const aberto = cs.find((c) => new URL(c.url).pathname.startsWith("/admin"));
      if (aberto) {
        aberto.postMessage({ tipo: "abrir", url });
        return aberto.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
