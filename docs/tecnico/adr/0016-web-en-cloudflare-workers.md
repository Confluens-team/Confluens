# ADR 0016 — La web se despliega en Cloudflare Workers

**Fecha:** 2026-12  ·  **Estado:** aceptada

## Contexto

La web se desplegaba en Vercel con el plan Hobby (ADR 0001). Los términos de Vercel limitan ese plan
al uso personal o no comercial y permiten dar de baja un sitio sin aviso. El sitio es de una empresa
y está publicado en su dominio, `www.losabuelos.com.ar`.

La web es una SPA estática: no usa funciones ni otros servicios de Vercel. El DNS del dominio ya está
en Cloudflare, y la web llama a la API en `api.losabuelos.com.ar`.

## Decisión

La web se sirve desde Cloudflare Workers como archivos estáticos, sin código propio en el Worker. La
configuración está en `wrangler.jsonc`, en la raíz. Workers Builds compila y despliega `main`; las
demás ramas generan una preview.

- Wrangler se ejecuta con `npx` y versión fija en los comandos de Cloudflare. No es una dependencia
  del repo.
- El build de Cloudflare usa Node 22 (`NODE_VERSION`), porque Wrangler exige 22.19 o más. El
  desarrollo y el CI siguen en Node 20.
- El dominio se conecta desde el panel de Cloudflare, no desde `wrangler.jsonc`.
- La API sigue en Render y la base en Neon.

## Consecuencias

**A favor.**
- El plan gratuito de Cloudflare no restringe el uso comercial.
- Los pedidos de archivos estáticos son gratis y sin tope.
- El DNS y la web se administran en el mismo panel.
- La URL pública no cambia, así que CORS y la cookie de sesión siguen igual.

**En contra.**
- El plan gratuito no permite recolectar datos de tarjetas en el sitio. Hoy no se hace: hay que
  revisarlo antes de sumar pagos en línea.
- El plan gratuito compila de a un build por vez y tiene 3.000 minutos por mes.
- Una sola cuenta concentra el DNS y la web. Conviene que sea de la empresa y que el equipo entre como
  miembro.
- La versión de Wrangler está en el panel de Cloudflare y no en el repo: se actualiza a mano.

**Alternativas descartadas.**
- **Vercel Pro:** resuelve la licencia, pero suma un costo mensual para servir archivos estáticos.
- **Cloudflare Pages:** sirve igual, pero Cloudflare recomienda Workers para los proyectos nuevos. Su
  ventaja, aceptar dominios con el DNS afuera, no hace falta.

## Transición

`vercel.json` y `apps/web/vercel.json` se conservan hasta confirmar que la web funciona en Cloudflare:
volver atrás es restaurar el registro DNS de `www`. Después se borran, junto con el proyecto de Vercel.
