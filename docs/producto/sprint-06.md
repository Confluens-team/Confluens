# Sprint 6 — Confluens

Del 20/11/2026 al 04/12/2026 · Scrum Master: Martín Soria Fernández · Último sprint del proyecto

> **Numeración.** Este archivo usa el código del backlog (`backlog.md`). El `Seguimiento del Proyecto` y la
> Definición del Producto numeran estas historias de otra forma; la correspondencia está en `backlog.md`,
> «Correspondencia con el Seguimiento y la Definición del Producto».

> **Sprint cerrado el 04/12/2026.** Se construyeron 7 de las 8 historias: lo que no entró es HU-23
> (`S-05`) y HU-52. Está integrado en `develop` (PR #170, 01/12/2026) y **falta el pase a `main`**.
> Ver «Cierre del sprint» al final. Los servicios que se pagan (dominio de Resend y Bird Verify) se dan
> por contratados y verificados (PO, 08/12/2026). Según el Seguimiento, el sprint incluyó la estabilización y
> un testing completo del sistema al cierre.

> **Propuesta para la Planning, armada el 29/11/2026** a pedido del PO, a cinco días del cierre. Junta
> dos cosas: las historias que la tabla del `Seguimiento del Proyecto` (sección 2.8) le asigna al
> Sprint 6 y **todo lo que quedó sin hacer de los sprints anteriores**. El PO pidió priorizar la
> validación del celular y el correo de confirmación de la consulta. Cada punto se revisó contra el
> código de `develop` (`cfd0cfb`, con el PR #157) y contra las ramas locales.
>
> **Avance al 29/11/2026 (tarde), revisado contra `develop` con el PR #163:** construidas HU-35
> (PR #160), HU-39 (PR #161) y HU-21 (PR #162), y la verificación del celular (A3, PR #163), que
> además valida el celular en la solicitud y en la cotización del personal (parte de A2). HU-18 y
> HU-43 se revisaron contra el código: ver la sección C. A HU-43 le faltaba el encabezado del PDF de
> un presupuesto confirmado, que se corrige en el PR #165.
>
> Este archivo usa los **códigos de `backlog.md`** («HU-35 del backlog» es la baja de un servicio,
> no la HU-35 del Sprint 4). Los criterios marcados **(propuesta)** no salen de `dominio.md` ni de la
> Definición del Producto: los confirma el PO en la Planning antes de construirlos.

Objetivo: cerrar el proyecto con el sistema completo para el cliente. Eso es terminar lo que quedó a
medio camino (la consulta manual del personal, la validación del celular en todos los formularios y
el correo de confirmación, que hoy solo llega al dueño de la cuenta de Resend) y sumar las bajas del
catálogo, el reporte de ingresos y el incremento por tramos.

## Rama del sprint

Cada historia sale de `develop` y vuelve a `develop` por pull request, con la plantilla, el CI en
verde y la revisión de otro integrante (`AGENTS.md` §3). Al cierre, `develop` pasa a `main` como en
el Sprint 5 (PR #155): primero se trae `main` a `develop` si le faltan merge commits, y las
migraciones nuevas se prueban antes en una rama de Neon creada desde producción.

## Alcance propuesto

### A. Arrastre de los sprints anteriores (prioridad del PO)

| # | Qué | Origen | Situación hoy (29/11/2026) |
|---|---|---|---|
| A1 | **Consulta manual del personal** («Nueva consulta», con alta de cliente) | Pedido del PO, 09/11/2026 | **Construida** sobre el cotizador por días (PR #168): `POST /presupuestos/manual`, con un cliente existente o uno nuevo sin cuenta (correo repetido → `409`). No genera `Solicitud` ni manda el correo de «consulta recibida» (Franco, 30/11/2026). La rama vieja `chore/consulta-manual` queda reemplazada |
| A2 | **Validar el celular en todos los formularios** | `dominio.md`, «Celular del cliente»; HU-48 | **En la API, hecho** (PR #163). **En la web, construida** con A1: el selector de país está en el registro, la verificación, la ficha del cliente (abre con el celular separado en país y número, `separarCelular`) y el alta de la consulta manual. La solicitud y la cotización del cliente no tienen campo de celular: toman el de su cuenta |
| A3 | **Verificar que el celular exista** (código por SMS o WhatsApp) | `S-13` | **Construida** (PR #163, ADR 0015): Bird Verify, código por WhatsApp con SMS de respaldo, una vez por número; sin verificar, el cliente no puede hacer nada en la web. `Cliente.celularVerificadoEn` (migración `20261129120000_cliente_celular_verificado`). Reglas en `dominio.md`, «Verificación del celular» |
| A4 | **Correo de confirmación de la consulta** que llegue a cualquier cliente | `S-11`; HU-49; Sprint 5 | **Resuelta (PO, 08/12/2026).** El envío estaba construido (PR #121 y #124) y cubierto con tests; el único faltante era pagar y verificar un dominio propio en Resend y cargar `CORREO_REMITENTE` en Render, y eso se da por hecho. La consulta manual (A1) no manda el correo (Franco, 30/11/2026) |
| A5 | Aviso de choques con un salón agregado y no guardado | Revisión del PR #152 | **Construida** (PR #167): el editor de la consulta pide `GET /presupuestos/:id/choques?dia=AAAA-MM-DD:5,6` con los salones de pantalla, así un salón recién agregado avisa sin guardar. Sin `dia`, la API usa los guardados, como antes |
| A6 | Revisar en la app el restablecimiento de contraseña por correo | Pedido del PO, 06/11/2026 | **Desbloqueada con A4** (dominio verificado). Falta que alguien lo pruebe en la app con un correo ajeno y lo anote en la Definición |

### B. Historias del Sprint 6 (tabla del Seguimiento)

| Backlog | Título | Actor | SP | Situación hoy |
|---|---|---|---|---|
| HU-35 | Dar de baja un servicio | RE | 2 | **Construida** (PR #160): `PATCH /servicios/:id/estado` y `GET /servicios?incluirInactivos=true` (solo el personal); en Servicios y precios, baja con confirmación y reactivación. Ver los criterios abajo |
| HU-39 | Dar de baja un medio de pago | RF | 2 | **Construida** (PR #161): `PATCH /medios-pago/:id/estado` (RF, GG y ADM); en Medios de pago, baja con confirmación y reactivación. No deja dar de baja el único medio activo (`422`) |
| HU-21 | Generar el reporte de ingresos | GG | 8 | **Construida** (PR #162): `GET /reportes/ingresos` y `/exportar` (CSV; desde el PR #174, Excel `.xlsx`), solo el GG y el ADM; sección «Reporte de ingresos» de Configuración, grupo Gerencia. Ver las decisiones abajo |
| HU-34 | Configurar el incremento de precios (tramos y porcentaje por servicio) | RE | 13 | **Construida** (PR #170): tabla `TramoIncremento` y `Servicio.porcentajeIncremento` (migración `20261130204611_incremento_por_tramos`, pendiente en Neon). Con ella, el precio de lista de un servicio o de un salón también alcanza a las consultas en curso (se recalculaban solas; **desde el PR #176 se marcan y el Responsable de Eventos decide**, ver «Recálculo» en `dominio.md`), y la consulta avisa si el PDF ya mandado quedó viejo (`Presupuesto.cambioTrasEnvioEn`, migración `20261201030718_cambio_tras_envio`, pendiente en Neon; Franco, 01/12/2026), el aumento automático del día 1 (`IncrementoAplicado`, migración `20261201160000_incremento_aplicado`, pendiente en Neon), ventana «Incremento mensual» con tramos y la elección por servicio al cambiar el general, proyección mes a mes en la API y en la web |
| HU-23 | Notificar el próximo vencimiento de un pago | RF | 8 | **No construida.** Bloqueada por `S-05`: no se definió cuándo vence el saldo de un evento |
| | **Total** | | **33** | |

### C. Sin lugar en ningún sprint

El proyecto termina el 04/12, así que el PO decide cuáles entran en lugar de otras y cuáles quedan
fuera de la tesis.

**HU-18 y HU-43 no tienen criterios escritos en ningún lado.** Ni este repo, ni la Definición del
Producto v0.7, ni el `Seguimiento del Proyecto` los tienen: aparecen solo como títulos del Story Map
(y HU-18, en el objetivo del Release 2 como «agenda con reasignación»). Se revisaron el 29/11/2026
contra el título, el RD y las reglas de `dominio.md`:

| Backlog | Título | SP | Situación hoy |
|---|---|---|---|
| HU-18 | Reasignar un evento a otro salón | 8 | **Cubierta.** Un evento confirmado (`Reservado` o `Cobrado`) cambia de salón desde su detalle, en un día o en cada día de una franja (HU-12, PR #132; HU-50). La API rechaza con `409` si el salón nuevo choca con otro evento reservado (RN-12), conserva el armado del mismo nombre en el salón nuevo, toma el precio vigente del salón y no deja un evento confirmado sin salón (`422`). La prioridad entre clientes (RN-02) la decide el Responsable de Eventos, sin regla en el sistema. Lo único que no hay es **arrastrar el evento a otro salón en la agenda**: si el PO lo quiere, es una historia nueva |
| HU-43 | Emitir el presupuesto confirmado | 3 | **Cubierta con el PR #165.** Desde el detalle de un evento confirmado se abre el presupuesto formal (`PresupuestoFormal`) y se guarda como PDF, con los precios congelados por la seña y el estado «Confirmado». Faltaba que el encabezado lo dijera: hasta el PR #165 decía «Presupuesto estimado» y «Válido hasta…» también con el presupuesto `Confirmado`. Ahora dice «Presupuesto confirmado», no muestra la vigencia, que no aplica después de la seña (RN-06, RN-08), y aclara que la seña congeló los precios. La cláusula «o) La validez del presupuesto es de 10 días» de las condiciones de contratación sigue igual: es el texto legal fijo |
| HU-48 | Registrarse como cliente en el canal público | a estimar | **Construida** (registro con celular y selector de país), con la verificación del celular (A3, PR #163) y la consulta manual (A1, PR #168). Se estiman en el Seguimiento como HU-53 y HU-54 (propuesta de 5 y 5) |
| HU-49 | Armar un presupuesto y confirmar la consulta en el canal público | a estimar | **Construida** (cotizador), con el correo de «consulta recibida» funcionando para cualquier cliente (A4) |
| ~~HU-22~~ | ~~Generar el reporte de servicios contratados~~ | ~~5~~ | **Eliminada** (PO, 30/11/2026): quedó obsoleta y no se construye |
| HU-51 | Agregar servicios propios a un evento | a estimar | **Construida** (PR #169): cada servicio propio lleva su observación (`LineaPresupuesto.observacion`, migración `20261130200955_linea_observacion`, pendiente en Neon), sale en el PDF y en la comanda y puede valer $0 («Sin cargo») |
| HU-52 | Registrar lo pagado de más como no reintegrable | a estimar | **No construida.** Cambia el modelo y no entró en el sprint |

### D. Pendientes que no son código

- **Estimación (resuelta):** el Seguimiento v0.8 (8.2) puntúa lo que se construyó sin estimar: la consulta
  manual (HU-53 del Seguimiento) 5, la verificación del celular (HU-54) 5 y los servicios propios (HU-55) 3.
- **Pasar alcance, puntos y numeración** de los Sprints 5 y 6 al `Seguimiento del Proyecto` y a la
  Definición del Producto (resuelta): están en las v0.8 y v0.9 del 09/12/2026, en Drive. La correspondencia
  de numeración con este repo está en `backlog.md`.
- **Cargar en Jira** las tres correcciones sin historia del Sprint 5 (nombre del PDF, importes y botón
  «Salir») y las historias de este sprint.
- **Definición del Producto:** criterios, prototipo, casos de prueba y resultados de las historias
  de los Sprints 5 y 6.
- **Borrar la rama de Neon** `prueba-migraciones-sprint-5`, con el OK del PO.
- **Ramas locales viejas:** `feat/hu-13-confirmar-evento` (Sprint 2) tiene 4 commits que nunca
  entraron y chocan con la ADR 0007: la confirmación ya está resuelta por otro camino. Proponer
  borrarla.

## Capacidad y orden sugerido

Velocidad de los sprints anteriores: 31, 32, 36 y 34. Quedan **cinco días hábiles** (del 30/11 al
04/12), así que no entra todo: el PO elige. Orden sugerido, de lo que más le importa al cliente a lo
que más riesgo tiene:

1. **A1 + A2**, juntas: la consulta manual trae el selector de país, y con él se cierra lo que le
   falta a A2 en la web (la API ya valida todos los formularios desde el PR #163).
2. **A4**: depende sobre todo de conseguir el dominio y cargar el DNS. Conviene arrancar el trámite
   el primer día, porque la verificación de Resend puede tardar.
3. ~~**HU-35 y HU-39**~~: construidas (PR #160 y #161).
4. ~~**HU-21**~~: construida (PR #162). HU-22 se eliminó (PO, 30/11/2026).
5. **HU-34**: la más grande y la única que cambia el modelo. Si no entra completa, queda fuera de la
   tesis antes que a medias.
6. ~~**A3**~~: construida (PR #163). **HU-23**, solo si el PO resuelve `S-05`.

## Decisiones del PO que hacen falta

| Tema | Pregunta | Bloquea |
|---|---|---|
| `S-05` | ¿Cuándo vence el saldo de un evento (por ejemplo, X días antes de la fecha)? | HU-23 |
| ~~`S-13`~~ | Resuelta (PO, 29/11/2026): Bird Verify, ver ADR 0015 | ~~A3~~ |
| HU-35, HU-39, HU-21 | ¿Confirma lo que se construyó como «(propuesta)» y las decisiones del reporte de ingresos? (ver los criterios de cada una) | El cierre de esas historias |
| HU-18 | ¿Hace falta reasignar arrastrando en la agenda, o alcanza con el cambio de salón desde el detalle? | Cerrar HU-18 |
| `S-11` | ¿Qué dominio se usa para el correo (el de Los Abuelos o uno comprado) y quién carga el DNS? | A4, A6, HU-49 |
| Consulta manual | ¿Le manda al cliente el correo de confirmación, como la consulta que carga él? | A1, A4 |
| Alcance | ¿Cuáles de C entran y cuáles quedan fuera de la tesis? | C |

## A1 — Consulta manual del personal

Como Responsable de Eventos, quiero cargar una consulta que me llega por teléfono, WhatsApp o en
persona, eligiendo un cliente existente o dando de alta uno nuevo, para tener en el sistema todas las
consultas y no solo las que el cliente carga en la web.

- Desde Consultas, «Nueva consulta» abre el mismo cotizador que usa el cliente (corporativo o
  social), con salones, servicios y presupuesto en vivo, y con las tarjetas por día de HU-50.
- Busco al cliente por nombre, correo o celular. Si no existe, lo doy de alta con nombre, apellido
  (opcional), celular y correo, sin cuenta. La regla («Alta de clientes por el personal») está escrita en la rama local y entra a
  `dominio.md` con esta historia.
- El celular usa el mismo campo que el registro: selector de país, número nacional y la misma
  validación (A2). Un correo que ya existe, sin distinguir mayúsculas, se rechaza (`409`).
- Al crearla se abre la consulta para seguir editándola. No genera `Solicitud`.

**Implementación.** Rehacer sobre `develop` lo de `chore/consulta-manual`: `POST /presupuestos/manual`,
`consulta-manual.esquema.ts` en shared, `ElegirCliente.tsx` y el `SelectorPais` como componente
compartido (ya está en `components/SelectorPais.tsx` desde el PR #163). Sin migraciones. Lo que cambió en el medio es
que el cotizador ahora trabaja por días (`dias` en `esquemaCrearPresupuesto`).

## A2 — Validar el celular en todos los formularios

- Todo campo donde se carga el celular de un cliente usa `esquemaCelular` y lo guarda en E.164: el
  registro, la ficha del cliente, la consulta manual, el formulario de solicitud y `POST /presupuestos`
  cuando el personal cotiza para un cliente nuevo.
- En la web, todos esos campos usan el selector de país, con Argentina por defecto.
- Un celular inválido se rechaza indicando el campo, con el mismo mensaje en todos los formularios.
- **(propuesta)** Los clientes ya cargados con un teléfono inválido no se tocan solos: la ficha pide
  corregirlo la próxima vez que se edita.

## A4 — Correo de confirmación de la consulta para cualquier cliente

- Con el dominio verificado en Resend y `CORREO_REMITENTE` cargado en Render, la confirmación de una
  consulta (corporativa o social) le llega al correo del cliente, sea cual sea.
- El restablecimiento de contraseña también llega a cualquier correo (A6).
- Si el envío falla, la consulta se guarda igual: el correo no bloquea (así funciona hoy).

## HU-35 del backlog — Dar de baja un servicio

Como Responsable de Eventos, quiero dar de baja un servicio que ya no se ofrece, para que deje de
aparecer al presupuestar sin perder los presupuestos que ya lo tienen.

- La baja es lógica: el servicio deja de ofrecerse en el cotizador, en el panel y en la landing.
- Los presupuestos y eventos que ya lo tienen lo conservan, con su precio, y lo siguen mostrando.
- Un servicio dado de baja se puede reactivar.
- **(propuesta)** La baja pide confirmación y queda en la auditoría.

**Construida (PR #160)**, con la propuesta incluida, a confirmar con el PO. La baja la pueden hacer
los cuatro roles del personal, los mismos que modifican un servicio. Servicios y precios muestra los
dados de baja en gris («Dado de baja») para reactivarlos; el cliente nunca los ve, aunque pida
`incluirInactivos`. En la auditoría queda como «baja», pero **no** es un cambio sensible: para
`Servicio` solo lo es el `precio` (`REGLAS_SENSIBLES`). Desde esta historia se ven en el panel los
servicios que ya estaban inactivos, como las variantes «continuo en salón» y «en mesas con mozo» del
Sprint 1 (ADR 0012).

## HU-39 del backlog — Dar de baja un medio de pago

Como Responsable de Finanzas, quiero dar de baja un medio de pago que ya no se acepta, para que no se
ofrezca en los cobros nuevos sin perder los pagos que ya lo usaron.

- Baja lógica, igual que «Tarjeta» (RN-14): no se ofrece ni se acepta en un cobro nuevo, y los pagos
  ya registrados lo siguen mostrando en el historial del evento.
- Se puede reactivar. La baja pide confirmación y es un cambio sensible de la auditoría (C7 de HU-25).
- **(propuesta)** No se puede dar de baja el último medio activo: sin medios no hay cobros.

**Construida (PR #161)**, con la propuesta incluida, a confirmar con el PO. La hacen el RF, el GG y el
ADM, como el alta (HU-56); el RE recibe `403`. Dar de baja el único medio activo responde `422`. Ese
control no corre dentro de una transacción: dos bajas simultáneas de los dos últimos medios podrían
pasar las dos; se dejó así por lo improbable. La reactivación queda en la auditoría como
«modificación», como en usuarios y distribuciones.

## HU-21 del backlog — Generar el reporte de ingresos

Como Gerente General, quiero ver los ingresos por período, tipo de evento o salón, para saber cuánto
factura el negocio y de dónde viene.

- Elijo un período (desde y hasta) y veo el total cobrado en ese período.
- Puedo agruparlo por tipo de evento (social o corporativo) y por salón.
- **(propuesta)** Se cuentan los pagos registrados en el período, no los presupuestos: un pago
  anulado no suma.
- **(propuesta)** Lo ven el GG y el ADM (HU-56). Se puede exportar a CSV, como la auditoría (desde el PR #174, las dos exportan a Excel `.xlsx`).

**Construida (PR #162).** Decisiones del 29/11/2026, a confirmar con el PO (reglas en `dominio.md`,
«Reporte de ingresos»):

- **Período por la fecha del pago** (`Pago.fecha`), con las dos fechas incluidas. Los anulados no
  suman; los de un evento cancelado sí, porque no se reintegran (RN-06).
- **Evento de varios salones: el pago suma entero en cada salón** que ocupa el evento, en cualquiera
  de sus días. No se inventa un reparto, así que la suma por salón puede superar el total; la pantalla
  lo aclara cuando pasa. Un evento sin salón va a «Sin salón».
- Lo ven el GG y el ADM, en la sección «Reporte de ingresos» de Configuración de negocio (grupo
  Gerencia), con exportación a CSV (desde el PR #174, a Excel `.xlsx`), un renglón por pago.
- Los montos son lo que entregó el cliente: incluyen el IVA si el presupuesto lleva factura.

## HU-34 del backlog — Configurar el incremento de precios

Reglas en `dominio.md`, RN-10 y RN-13 (reunión 05/11/2026). En resumen:

- El porcentaje general se carga en **tramos consecutivos** con fecha de inicio y de fin, y un botón
  «+» para sumar tramos. El inicio de cada tramo es el día siguiente al fin del anterior y lo
  completa el sistema. El último tramo no tiene fin.
- Si se cambia el fin de un tramo, el inicio del siguiente se corre solo. Si el fin nuevo cae después
  del fin del siguiente, el cambio se rechaza hasta ajustar o borrar ese tramo.
- Un servicio puede tener **su propio porcentaje**, que reemplaza al general. Al cambiar el general,
  el sistema avisa qué servicios tienen porcentaje propio y deja elegir, en cada uno, si lo conserva
  o pasa al general.
- La proyección a la fecha del evento (RN-13) usa, para cada mes que atraviesa, el porcentaje de su
  tramo, o el del servicio si tiene uno propio.
- Los cambios son sensibles en la auditoría (C7 de HU-25). Los tercerizados no se proyectan.

**Cambio de modelo:** tabla de tramos y porcentaje opcional en `Servicio`. Se confirma antes de tocar
`schema.prisma` y se prueba en una rama de Neon antes del pase a `main`.

## HU-23 del backlog — Notificar el próximo vencimiento de un pago

**Bloqueada por `S-05`.** No se escriben criterios hasta que el PO defina cuándo vence el saldo.

## Cierre del sprint

**Resultado (08/12/2026, contra `develop`):** de las 8 historias del Seguimiento, 7 están construidas
y 1 no. **38 de 46 SP** (detalle en la
tabla 8.2 del `Seguimiento del Proyecto` v0.8).

| Seguimiento | Repo | Historia | SP | Estado |
|---|---|---|---|---|
| HU-49 | HU-35 | Dar de baja un servicio | 2 | Completada (PR #160) |
| HU-50 | HU-39 | Dar de baja un medio de pago | 2 | Completada (PR #161) |
| HU-51 | HU-21 | Generar el reporte de ingresos | 8 | Completada (PR #162; el #171, que saca de la pantalla la frase sobre el IVA, se integró el 08/12/2026) |
| HU-52 | HU-34 | Configurar el incremento de precios | 13 | Completada (PR #170) |
| HU-53 | HU-48 (A1) | Registrar una consulta manual del personal | 5 | Completada (PR #168) |
| HU-54 | HU-48 (A2, A3) | Verificar el celular del cliente | 5 | Completada (PR #163 y #168) |
| HU-55 | HU-51 | Agregar servicios propios a un evento | 3 | Completada (PR #169) |
| HU-56 | HU-23 | Notificar el vencimiento de un pago | 8 | **No completada**: `S-05` |

- **Verificación:** al cierre, 1739 tests automatizados (229 en `shared`, 1362 en `api`, 148 en `web`) y CI
  en verde en `develop` con el PR #170. Al 12/12/2026, con los PR #171 a #178, son 1810 (234 en `shared`,
  1395 en `api`, 181 en `web`, según lo que informan los PR #177 y #178). En Windows, Vitest cae a veces con «Worker exited unexpectedly»
  en la API; en CI no pasa.
- **Migraciones del sprint (5):** `cliente_celular_verificado`, `linea_observacion`,
  `incremento_por_tramos`, `cambio_tras_envio` e `incremento_aplicado`.
- **Pase a `main` (pendiente):** traer `main` a `develop` (le faltan los merges #155 y #158), probar las
  migraciones (las 5 del sprint y las 4 de después del cierre, ver abajo) en una rama de Neon creada desde
  producción, y abrir el PR de `develop` a `main`. Hoy `develop` le lleva a `main` 101 commits.
- **Sin construir:** HU-23 y HU-52. El proyecto terminó sin definir `S-05`. HU-52 se resolvió después, el
  23/12/2026, con otro alcance (`dominio.md`, «Saldo»).
- **A6** (probar el restablecimiento de contraseña con un correo ajeno): desbloqueada, sin probar.
- **Seguimiento del Proyecto (v0.8, 09/12/2026):** el Sprint Backlog (8.2) lista las 7 historias construidas, 38 SP;
  HU-56 (HU-23 de este archivo) figura solo en el resultado (8.4), como no completada. La retrospectiva y la
  del proyecto están abajo.
- **Sin cierre del PO:** los criterios «(propuesta)» de HU-35, HU-39 y HU-21, las decisiones del reporte
  de ingresos, si HU-18 necesita arrastrar eventos en la agenda y cuáles historias de la sección C
  quedan fuera de la tesis.

## Retrospectiva del sprint

(Según el `Seguimiento del Proyecto`, 8.5.)

**¿Qué salió bien?**
- Se completaron 7 de las 8 historias (38 SP) y se atendió lo que el Product Owner pidió priorizar: la validación del celular y el correo de confirmación.
- Se cerró lo que había quedado a medio camino de los sprints anteriores: consulta manual, validación del celular en todos los formularios y correo de confirmación.
- El incremento de precios por tramos, la historia más grande del proyecto (13 SP), entró completa.

**¿Qué salió mal?**
- HU-56 no pudo construirse porque faltaba una definición del cliente (cuándo vence el saldo) y no se resolvió a tiempo.
- Varias historias (consulta manual, verificación del celular, servicios propios) se construyeron sin estimar y se sumaron con el sprint en marcha.

**¿Qué vamos a hacer diferente?**
- Cerrar con el cliente, antes de empezar un sprint, las definiciones que bloquean una historia.
- Estimar y escribir los criterios de toda historia antes de construirla, aunque entre con el sprint empezado.

## Retrospectiva final del proyecto

(Según el `Seguimiento del Proyecto`, sección 9.) A lo largo de seis sprints de dos semanas (11/09/2026 al 04/12/2026), el equipo completó y desplegó en producción Confluens. Se entregaron 54 historias de usuario.

**¿Qué salió bien?**
- **Entrega incremental efectiva:** empezar con un MVP en los Sprints 1 y 2 permitió validar un circuito completo de punta a punta y absorber sin quiebres los cambios del cliente (recálculo automático, seña en presupuestos vencidos, eventos de varios días e incremento por tramos).
- **Calidad técnica y flujo de integración:** tras los conflictos de merge iniciales, el equipo consolidó un flujo estable con ramas por historia, revisión de Pull Requests, integración continua obligatoria y pruebas de migraciones antes de pasar a producción.
- **Mejora continua entre sprints:** los acuerdos de las retrospectivas se reflejaron en la práctica, especialmente al incorporar los prototipos y resultados de pruebas a la Definición de Terminado desde el Sprint 4.
- **Dinámica de equipo y rotación:** la rotación del Scrum Master en los seis sprints y el rol constante del Product Owner mantuvieron la coordinación y el foco en el negocio.

**¿Qué salió mal?**
- **Desbalance en la carga de trabajo:** en los sprints más complejos (el 5 y el 6), el desarrollo y la integración se concentraron en pocos integrantes y hubo cuellos de botella al cierre.
- **Definiciones abiertas con el sprint en marcha:** los cambios de reglas de negocio durante la iteración generaron retrabajo.
- **Acumulación hacia el cierre:** en las primeras iteraciones, la actualización documental y la revisión de Pull Requests tendieron a concentrarse en los últimos días del sprint.

**¿Qué haríamos diferente?**
- **Aplicar una Definición de Listo (DoR) estricta:** cerrar las reglas de negocio con el cliente y estimar cada historia antes de codificar, incluso si surge con el sprint iniciado.
- **Balancear la asignación desde el inicio:** repartir las historias complejas de forma más equitativa en el Sprint Planning y sostener revisiones de PRs dentro de las 24 horas.

El proyecto cumplió su objetivo central: reemplazar la gestión dispersa entre WhatsApp, Canva y planillas por una plataforma operativa que cubre el ciclo completo de un evento.

## Después del cierre (08 al 11/12/2026)

No son historias del sprint: ajustes que entraron a `develop` cuando el sprint ya estaba cerrado, casi
todos salidos de las pruebas manuales y de la revisión legal. Las reglas que cambiaron ya están en
`dominio.md`; acá queda el rastro de qué entró y cuándo.

| PR | Fecha | Qué trae |
|---|---|---|
| #171 | 08/12 | HU-21: la pantalla «Reporte de ingresos» deja de decir que los montos llevan IVA. Solo texto: `dominio.md` y la sección HU-21 de este archivo conservan la frase hasta que el PO decida |
| #172 | 08/12 | Rueda de hora en 24 hs, celular de ejemplo en vez de un número real, el acceso del personal sale de la landing (entra por `/acceso`) y se ajusta el código de HU-48 |
| #173 | 09/12 | Ícono de Confluens en la pestaña del navegador |
| #174 | 09/12 | Cambios de las pruebas manuales: fotos de los formatos de armado, descripciones con comas, exportación a Excel de la auditoría y del reporte de ingresos, presupuesto «estimado y sujeto a cambios», nombres en el historial, filtro de próximos y pasados en Eventos, tope de 72 bytes en el login y horario y distribución por día en las consultas de varios días |
| #175 | 11/12 | Revisión legal: términos y política de privacidad con aceptación en el registro (más la casilla de mayor de edad), precios con IVA en el cotizador y plazo de cancelación en 48 horas hábiles (RN-07) |
| #176 | 11/12 | Distribución «Otro» con texto libre y aviso de precios desactualizados: el cambio del catálogo marca las consultas y el Responsable de Eventos elige recalcular o mantener (HU-54 y HU-50; cambia «Recálculo») |
| #177 | 11/12 | La cancelación fuera de plazo se advierte en vez de bloquearse y los feriados nacionales no cuentan como hábiles (ruta `GET /feriados`, que lee ArgentinaDatos con Nager.Date de respaldo) |
| #178 | 11/12 | HU-54: «Guardar con los precios viejos» al cambiar la fecha, aviso de capacidad más formal y calendario del editor con «1 día / Más de 1 día» |

- **Migraciones nuevas (4):** `formato_armado`, `descripciones_con_comas` (#174), `distribucion_otra` y
  `precios_desactualizados` (#176). Con las 5 del sprint, **9 migraciones** a probar en Neon antes del pase.
- **Dependencia nueva:** `write-excel-file` 4.1.9 (#174). **Servicios externos nuevos:** ArgentinaDatos y
  Nager.Date, solo para los feriados (#177).
- **Sin probar a mano, según el PR #178:** el cartel «Cambiaron los precios» con sus tres botones y el
  calendario del editor en un evento de uno y de varios días.
- **Por validar con el cliente** (lo marcan los PR): el WhatsApp y el correo para pedir corrección o
  borrado de datos están sin cargar, y los textos de los términos y de la política conviene que los lea
  un abogado antes de publicar.

## Definición de Terminado

La misma del Sprint 5: los criterios pasan como tests automatizados, otro integrante revisó el código
por pull request, el CI corre sin errores, la funcionalidad está desplegada y accesible (en `main`), y
la Definición del Producto tiene sus criterios, prototipo, casos de prueba y resultados. Los cambios
sensibles quedan en la auditoría.
