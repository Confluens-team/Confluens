# ADR 0015 — Verificación del celular del cliente con Bird Verify

**Fecha:** 2026-11  ·  **Estado:** aceptada

## Contexto

El celular del cliente es el canal de contacto principal: el Responsable de Eventos le escribe por
WhatsApp con `wa.me`. Desde HU-48 el registro valida que el número sea un celular y lo guarda en
E.164, pero no comprueba que exista ni que sea de quien se registra (`pendientes.md`, `S-13`). El
equipo había decidido verificarlo con un proveedor, con un código enviado al celular, y dejó
pendientes el proveedor, el canal, qué pasa con la cuenta sin verificar y esta ADR.

El PO lo resolvió el 29/11/2026 (Sprint 6, A3):

- Proveedor **Bird Verify** (bird.com, antes MessageBird). El código llega por **WhatsApp** y, si
  no se puede, por **SMS**.
- Se pide en el **inicio de sesión del cliente** y **una sola vez por número**: verificado, no se
  vuelve a pedir, salvo que el número cambie.
- Mientras no verifique, el cliente **no puede hacer nada** en la web.

Bird no tiene modo de prueba y cobra cada código enviado, también los reenvíos.

## Decisión

- `Cliente.celularVerificadoEn` (fecha y hora, nullable) guarda cuándo se verificó el celular. Vuelve
  a `null` cada vez que cambia `Cliente.telefono`, lo cambie el cliente o el personal. Los clientes
  que ya existen quedan sin verificar y se les pide el código en el próximo inicio de sesión.
- La sesión de un cliente informa `celularVerificado`. El middleware `autenticar` rechaza con `403`
  cualquier pedido de un cliente sin verificar. Solo se salvan las rutas de la propia verificación,
  `GET /auth/yo` y el cierre de sesión, que usan `autenticarSinCelular`. El personal no se verifica.
- Rutas nuevas, solo para el cliente:
  - `POST /auth/celular/codigo` manda el código al celular de la ficha.
  - `POST /auth/celular/verificar` lo chequea y, si es correcto, marca el celular como verificado.
  - `PATCH /auth/celular` cambia el número mientras no está verificado, para quien se equivocó al
    registrarse. Aplica las mismas reglas que el registro: celular válido y sin otra cuenta con ese
    número.
- Bird se llama por su API HTTP con `fetch` (`lib/verificacion-celular.ts`), sin SDK, igual que
  Resend (ADR 0006). Usa `POST /v1/verify/verifications` y `POST /v1/verify/verifications/check`
  con los canales `whatsapp` y `sms`, en español y con 6 dígitos. El código lo genera y lo guarda
  Bird: la API nunca lo ve. La duración del código, los intentos y la espera entre reenvíos se
  configuran en el panel de Bird (por defecto 10 minutos, 5 intentos y 60 segundos).
- Variables: `BIRD_API_KEY` (clave del workspace, `bk_us1_…`) y `BIRD_REGION` (`us1` por defecto).
  Se leen de `process.env`, como `RESEND_API_KEY`. En desarrollo y en los tests, sin clave, la API
  genera el código ella misma y lo muestra en la consola. En producción, la falta de clave es un
  error.

## Consecuencias

**A favor.**
- El equipo sabe que el número al que le escribe por WhatsApp existe y es del cliente.
- Sin dependencias nuevas. Bird se encarga del código, del vencimiento, de los intentos y del paso de
  WhatsApp a SMS.
- El cambio de modelo es una sola columna nullable.

**En contra.**
- Cada código cuesta, también los reenvíos y el paso a SMS. Hay que cargar saldo en Bird; sin saldo,
  Bird responde `402` y el cliente no puede entrar.
- Si Bird no responde, los clientes sin verificar no pueden usar la web. Los ya verificados no se
  ven afectados.
- Bird limita a 5 envíos por número por hora. Pasado ese tope, la API responde `429` y el cliente
  tiene que esperar.
- Los clientes que ya existen tienen que verificar en su próximo ingreso.

**Alternativas descartadas.**
- **Verificar en cada inicio de sesión (segundo factor):** multiplica el costo y el PO no lo pidió.
- **Dejar navegar sin verificar y bloquear solo el envío de consultas:** el PO prefirió no dejar
  hacer nada hasta verificar.
- **Twilio Verify:** equivalente en funciones. El PO eligió Bird.
- **Saltear la verificación sin clave en desarrollo:** la pantalla del código nunca se probaría en
  local.
