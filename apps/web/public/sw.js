/* global self */
// Service worker de Confluens (app instalable, 13/12/2026). Hace solo dos cosas: que el navegador
// ofrezca instalar la web como app y mostrar los avisos de consultas nuevas que arma el panel
// (paginas/panel/AvisoConsultasNuevas.tsx).
//
// A propósito NO guarda nada en caché ni intercepta pedidos: así, después de cada despliegue nadie
// se queda con una versión vieja del panel y todo sigue yendo a la red como hasta ahora.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(self.clients.claim());
});

// Tocar un aviso lleva a la pestaña Consultas: usa una ventana del panel que ya esté abierta y, si
// no hay ninguna, abre una.
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const destino = evento.notification.data?.url ?? '/admin/consultas';
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((ventana) =>
        new URL(ventana.url).pathname.startsWith('/admin'),
      );
      if (abierta) {
        return abierta.focus().then((ventana) => ventana.navigate?.(destino) ?? ventana);
      }
      return self.clients.openWindow(destino);
    }),
  );
});
