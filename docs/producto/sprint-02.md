# Sprint 2 — Confluens

Del 25/09/2026 al 09/10/2026 · Scrum Master: Franco Rossi · 7 historias · 32 puntos

> **Fuentes.** `Seguimiento del Proyecto` (Story Map 2.1.7 y sección 4), `Definición del Producto` v0.2 y el documento `Sprint 2 — User Stories y criterios de aceptación` en Drive. Los criterios aplican `dominio.md` (entrevista del 24/09/2026), que manda sobre cualquier documento anterior.
>
> **Numeración.** Como en el Sprint 1, se usa la numeración local de la Definición del Producto (HU-09 a HU-15). La columna *Backlog* da el código de `backlog.md`.
>
> **Notas de esta versión:**
> - **HU-09 es el registro del cliente en la aplicación** (HU-48 del backlog), no el alta manual de un cliente por el Responsable de Eventos. Corregido el 04/10. «Registrar cliente» del Story Map se aborda como el registro del cliente en la aplicación; el alta manual de un cliente por el personal (HU-04 del backlog) no forma parte de este sprint.
> - La auditoría (usuario, fecha y detalle de cada cambio) se saca de los criterios de este sprint: se resuelve completa en el EPIC-08 (HU-25, Sprint 5). Decisión del equipo.
> - En el calendario (HU-15) se saca la marca «en conflicto»; queda solo en HU-13 (RN-12).

Objetivo: completar el Release 1 (walking skeleton). El Sprint 1 dejó un circuito mínimo; este sprint lo hace funcionar con datos reales: el cliente con cuenta propia, el ciclo de vida completo del presupuesto (listado, detalle, modificación y confirmación), el registro de pagos y la agenda visible en un calendario.

Orden por dependencia: Registrarse → Consultar y ajustar el presupuesto → Confirmarlo con la seña → Registrar los pagos → Ver la agenda.

## Alcance

| HU | Título | Actor | Backlog | SP |
|---|---|---|---|---|
| HU-09 | Registrarse como cliente en la aplicación | Cliente | HU-48 | 8 |
| HU-10 | Consultar listado de presupuestos | RE | HU-10 | 3 |
| HU-11 | Consultar detalle de un presupuesto | RE | HU-11 | 3 |
| HU-12 | Modificar presupuesto | RE | HU-12 | 5 |
| HU-13 | Registrar presupuesto confirmado | RE | HU-13 | 3 |
| HU-14 | Registrar pago de un evento | RF | HU-40 | 5 |
| HU-15 | Consultar calendario de eventos | RE | HU-17 | 5 |
| | **Total** | | | **32** |

Los puntos salen del Planning Poker del Sprint 2. Velocidad del Sprint 1: 31.

## Bloqueantes del sprint — resueltos

Los cinco bloqueantes con los que abrió el sprint los resolvió el PO el **05/10/2026**. Ninguna
historia queda bloqueada.

| Tema | Resolución | Afecta |
|---|---|---|
| S-08 — Base de la seña | **Depende de si el cliente requiere factura.** El Responsable de Eventos lo marca en el presupuesto al recibirlo. Con factura, el 20% se calcula sobre el **total con IVA**; sin factura, sobre el **subtotal sin IVA**. El saldo y el umbral del 100% se miden contra esa misma base (RN-01). | HU-13, HU-14 |
| Vincular cliente existente | **Se vincula.** Si alguien se registra con un correo que el personal ya cargó al presupuestar, la cuenta se asocia a esa ficha en lugar de duplicar el cliente (HU-09 C7). | HU-09 |
| Vigencia al modificar | Modificar un presupuesto Estimado **reinicia los 10 días** de vigencia. | HU-12 |
| Pago mayor al saldo | **Se rechaza**, informando que el importe excede el total a pagar. | HU-14 |
| Quién registra pagos | Pueden registrar pagos **RE, RF y GG** (`RESPONSABLE_EVENTOS`, `RESPONSABLE_FINANZAS`, `GERENTE_GENERAL`), más el `ADMINISTRADOR_SISTEMA` por su acceso total. El rol Cliente no. | HU-14 |

Si aparece un punto nuevo que bloquee una tarea, **parar y preguntar** (mismo criterio que
`pendientes.md`).

## HU-09 — Registrarse como cliente en la aplicación

Como Cliente, quiero registrarme en la aplicación con mis datos de contacto y una contraseña, para iniciar sesión, ver los precios de salones y servicios y consultar por mi evento sin tener que dar mis datos cada vez.

- Desde la landing accedo al registro y me registro con nombre, apellido, correo, teléfono y contraseña, sin aprobación previa del personal; se crea mi cuenta con rol Cliente junto con mi ficha de cliente.
- Si falta un dato obligatorio o el correo no tiene un formato válido, el registro se rechaza indicando el campo.
- Un correo que ya tiene una cuenta se rechaza, informando que el correo ya está registrado.
- La contraseña se guarda cifrada, nunca en texto plano.
- Una vez registrado puedo iniciar sesión con mi correo y contraseña. Con sesión de Cliente veo salones y servicios con precio; sin sesión, la landing nunca muestra precios (ADR 0004).
- El rol Cliente nunca accede al panel interno.
- Después de registrarme, confirmo mi celular con un código antes de usar la web (HU-54 de la Definición del Producto; ver «Verificación del celular» en `dominio.md`).
- Si ya existe una ficha de cliente con mi correo, cargada por el personal antes de que el alta de clientes fuera solo por registro, mi cuenta se vincula a esa ficha en lugar de crear un cliente duplicado, y mi celular validado reemplaza el teléfono que tenía.

**Implementación.** `POST /api/auth/registro` crea `Usuario` (rol `CLIENTE`) y `Cliente` en una sola transacción; `GET /api/auth/perfil` devuelve los datos del cliente con sesión. `Cliente.apellido` es nullable (razones sociales y clientes cargados antes del registro). Ya hay avance en la rama `feat/hu-48-registrarse-como-cliente`. Validación de correo por mail: no se pidió (S-02), no se implementa.

**Pendiente antes de publicar.** Rate limit en `/api/auth/registro`, igual que el pendiente del formulario público de HU-04.

## HU-10 — Consultar listado de presupuestos

Como Responsable de Eventos, quiero consultar el listado de presupuestos con su estado, para hacer el seguimiento de los que están vigentes, vencidos o confirmados sin revisar planillas.

- Veo cada presupuesto con número, cliente, salón, fecha del evento, fecha de emisión, fecha de vencimiento, subtotal sin IVA, IVA 21%, total con IVA y estado (RN-05).
- Puedo filtrar por estado (Estimado, Expirado, Cancelado), por cliente y por rango de fechas del evento.
- Los presupuestos Confirmado no aparecen: una vez confirmado, el evento pasa a la agenda (decisión del PO, 05/10/2026).
- Los presupuestos Expirado se destacan con el aviso «Presupuesto vencido» (RN-08; no hay botón Recalcular: reunión 05/11/2026).
- El listado se ordena del más reciente al más antiguo por fecha de emisión.
- Desde cada fila accedo al detalle del presupuesto (HU-11).
- Si ningún presupuesto cumple los filtros, el sistema lo informa.

**Implementación.** En la interfaz el listado se llama **Consultas** (pestaña de `/admin`, el panel interno que comparte todo el personal desde el 06/10/2026; por ahora todos los roles del personal ven y hacen todo, ver `dominio.md`) y reemplaza a la pantalla de solicitudes del Sprint 1. `GET /api/presupuestos?estado=&cliente=&desde=&hasta=`, para todo el personal (provisorio); sin `estado` devuelve todos menos los `Confirmado`. `cliente` es texto libre: cada palabra tiene que aparecer en el nombre, el apellido o el correo (se cambió el `clienteId` original porque `GET /clientes` es solo del administrador y el Responsable de Eventos no tendría de dónde elegirlo; decisión del equipo, 05/10/2026). `desde` y `hasta` acotan la fecha del evento, inclusive. Requiere `Presupuesto.venceEn` (= emisión + 10 días) y el trabajo programado `controlarVigencia`, que pasa a `Expirado` los `Estimado` vencidos. Ese trabajo **reemplaza** a `senas.trabajo.ts`: ya no hay cancelación automática (RN-06, RN-08).

## HU-11 — Consultar detalle de un presupuesto

Como Responsable de Eventos, quiero ver el detalle completo de un presupuesto, para responder las consultas del cliente y revisar exactamente qué se cotizó.

- Veo cliente, salón, distribución, fecha, horario, jornada, cantidad de personas, fecha de emisión, fecha de vencimiento y estado.
- Veo el detalle línea por línea: descripción, cantidad, precio unitario y subtotal.
- Los precios son los congelados al emitir, aunque el catálogo haya cambiado después.
- Un servicio tercerizado «a cotizar» aparece sin importe, con esa leyenda, y no suma al total.
- Se muestran subtotal sin IVA, IVA 21% y total (RN-05), y la leyenda «Este presupuesto tiene una validez de 10 días».
- ~~Si el evento tiene más de un presupuesto, puedo navegar a los demás desde el detalle.~~ Se saca: cada evento tiene un solo presupuesto (decisión del PO, 06/10/2026).
- Un presupuesto Expirado muestra el aviso «Presupuesto vencido» (RN-08; no hay botón Recalcular: reunión 05/11/2026).

**Hecho (06/10/2026).** El detalle es la pantalla de la consulta: se abre desde Consultas y, para un presupuesto Confirmado, desde el detalle del evento en la agenda y el calendario («Ver detalle del presupuesto»), en solo lectura. Muestra distribución y horario cuando el evento ya se agendó, la leyenda de validez y, como cada evento tiene un solo presupuesto, no hay navegación entre presupuestos. «A cotizar»: `Servicio.precio` admite `null` solo en tercerizados (CHECK en la base), el alta de servicios lo ofrece y `LineaPresupuesto.aCotizar` marca la línea, que va en 0 hasta que el personal completa el precio desde la consulta.

**Implementación.** `GET /api/presupuestos/:id`. IVA y total no se guardan: se calculan al mostrar con la constante del 21% (RN-05). Los tercerizados **suman** al total salvo los «a cotizar» (`Servicio.precio = null`, ver `../tecnico/modelo-datos.md`); esto corrige el criterio de HU-05 del Sprint 1.

## HU-12 — Modificar presupuesto

Como Responsable de Eventos, quiero modificar un presupuesto estimado (fecha, salón, servicios, cantidades, personas, jornada y precios puntuales), para ajustarlo a lo que negocio con el cliente sin armarlo de nuevo.

- Un presupuesto Estimado o Expirado es editable desde Consultas, por el Responsable de Eventos y el Administrador del Sistema. Al guardar queda Estimado y la vigencia vuelve a contar 10 días (decisión del PO, 05/10/2026). Cancelado se rechaza. ~~Un presupuesto Confirmado solo puede modificarlo el Administrador del Sistema en casos excepcionales.~~ Corregido el 08/10/2026 (Franco, aplicando RN-09: el Responsable de Eventos modifica en todo momento): un presupuesto Confirmado se modifica igual que una consulta, desde el detalle del evento en la agenda. Sigue Confirmado, ~~no vuelve a contar vigencia~~ se vuelve a emitir con la fecha del recálculo y la vigencia vuelve a contar 10 días, como en toda modificación (RN-08; Franco, 03/11/2026, HU-27), y no se da de baja desde ahí (el evento se cancela por RN-07), y el evento queda Cobrado si lo pagado cubre el total nuevo o Reservado si no. Si el total queda por debajo de lo pagado, se guarda igual y el saldo queda negativo para resolverlo con el cliente. La opción no se muestra en el canal del cliente.
- Puedo cambiar la fecha y el salón, agregar servicios del catálogo (agrupados por tipo) o uno que no está en el catálogo escribiendo qué es y su precio, quitar servicios y cambiar cantidades, cantidad de personas y jornada; el total se recalcula con las reglas de HU-05 (RN-04, RN-05, tercerizados y «a cotizar»). Los datos de contacto del cliente no se editan: los mantiene el cliente desde su cuenta.
- Cada consulta muestra subtotal sin IVA, IVA 21% y total con IVA (RN-05).
- Las líneas que no toco conservan su precio congelado; las líneas nuevas toman el precio vigente del catálogo.
- Puedo ajustar a mano el precio unitario de una línea como ajuste comercial (RN-03).
- Sobre un Expirado se ofrece «Recalcular»: actualiza ese mismo presupuesto con los precios vigentes y, al guardar, vuelve a Estimado con 10 días de vigencia (decisión del PO, 05/10/2026: no se genera un presupuesto nuevo).
- Al guardar los cambios vuelvo al listado de consultas, con un aviso de que se guardó.
- Puedo dar de baja una consulta Estimado o Expirado: pasa a Cancelado y su evento también, porque cada evento tiene un solo presupuesto (RN-08).
- Marco si el cliente requiere factura, que define la base de cobro de la seña y del saldo (RN-01).
- Desde la consulta llego a agendar el evento y registrar los pagos (HU-13 y HU-14).

**Implementación.** `GET /api/presupuestos/:id` (la consulta con su evento, cliente, salón, jornada y líneas), `PATCH /api/presupuestos/:id` (`409` si no está Estimado ni Expirado o el evento ya no está EnConsulta; recalcular es este mismo PATCH con los precios vigentes que arma la pantalla; los servicios escritos a mano van en `adicionales`) y `POST /api/presupuestos/:id/dar-de-baja`. El PATCH también recibe `requiereFactura`. La línea del salón es la primera del presupuesto y de su descripción se deduce la jornada. Sobre un Confirmado (evento Reservado o Cobrado) el PATCH no toca estado ni vigencia, exige salón (`422` sin él), corre `inicio` y `fin` los mismos días si cambia la fecha, conserva la distribución del mismo nombre si cambia el salón y responde `409` si la franja nueva pisa a otro evento (RN-12). La distribución y el horario de un evento confirmado se cambian con `POST /api/eventos/:id/agendar`, que ya no exige EnConsulta: solo rechaza un Cancelado. Cada evento tiene un solo presupuesto (decisión del PO, 06/10/2026).

## HU-13 — Registrar presupuesto confirmado

Como Responsable de Eventos, quiero que el presupuesto quede registrado como Confirmado cuando el cliente abona la seña dentro de su vigencia, para congelar sus precios y dejar tomado el salón.

- Cuando los pagos del evento alcanzan el 20% de la base de cobro (RN-01: total con IVA si el cliente requiere factura, subtotal sin IVA si no) esté vigente o vencido el presupuesto, el presupuesto pasa a Confirmado y el evento a Reservado.
- Un presupuesto Confirmado conserva sus precios aunque suba el tarifario (RN-06, RN-10), salvo que cambie la fecha del evento. El Responsable de Eventos lo puede modificar en todo momento (RN-09, HU-12): las líneas que no toca conservan su precio congelado.
- La seña se registra aunque el presupuesto esté Expirado, sin recalcularlo (RN-06, reunión 05/11/2026; HU-55 del backlog).
- Cada evento tiene un solo presupuesto (decisión del PO, 06/10/2026).
- El PDF de un presupuesto Confirmado dice «Presupuesto confirmado», no muestra la vigencia y aclara que la seña congeló los precios (PR #165).
- Si el salón ya está Reservado o Cobrado por otro evento en ese horario, la confirmación se rechaza informando con cuál se superpone (RN-12).
- Al confirmar, las consultas EnConsulta superpuestas no se cancelan: quedan marcadas «en conflicto» para gestión manual (RN-12).

**Implementación.** No tiene endpoint propio: la confirmación la dispara el registro de un pago (HU-14) al cruzar el 20%, dentro de la misma transacción. **Reemplaza** el comportamiento del Sprint 1, donde reservar pasaba el evento a `Reservado` y el presupuesto a `Confirmado` sin seña. El no solapamiento sigue validándose en la aplicación y con la restricción `EXCLUDE` (btree_gist). «En conflicto» es una consulta de la aplicación, no un campo nuevo (`modelo-datos.md`).

## HU-14 — Registrar pago de un evento

Como Responsable de Finanzas, quiero registrar cada pago que hace un cliente por su evento, con fecha, importe y medio de pago, para llevar el saldo al día y que el evento avance de estado según lo abonado.

- Registro un pago con fecha, monto mayor a cero, medio de pago (Efectivo, Tarjeta o A la habitación) y una observación opcional; queda asociado al evento.
- El importe es libre, sin mínimo; el sistema muestra el saldo actualizado (base de cobro menos pagos registrados).
- Un pago que excede el saldo se rechaza, informando que el importe supera el total a pagar. No queda saldo a favor.
- Si el acumulado alcanza el 20% de la base de cobro, se dispara la confirmación de HU-13 (evento Reservado, presupuesto Confirmado).
- Si el acumulado alcanza el 100% de la base de cobro, el evento pasa a Cobrado.
- No se registran pagos en eventos Cancelado o Cobrado, ni en eventos sin presupuesto.
- Registran pagos el RE, el RF y el GG, más el Administrador del Sistema por su acceso total; el rol Cliente no accede.

**Implementación.** Entidades nuevas `Pago` (eventoId, fecha, monto, medioPagoId, observación) y `MedioPago`. Los tres medios se cargan por seed; el ABM es del Sprint 3 (HU-36 a HU-39). `POST /api/eventos/:id/pagos`, autorizado a `RESPONSABLE_EVENTOS`, `RESPONSABLE_FINANZAS`, `GERENTE_GENERAL` y `ADMINISTRADOR_SISTEMA`. Importes con `Decimal`, nunca `Float`. Saldo = base de cobro − suma de pagos, calculado, no guardado.

## HU-15 — Consultar calendario de eventos

Como Responsable de Eventos, quiero ver los eventos en un calendario por salón, para conocer de un vistazo la disponibilidad y responderle al cliente si una fecha está libre.

- Veo los eventos en vista mensual, semanal y diaria, en su fecha y horario, con salón, cliente y cantidad de personas.
- Cada estado se distingue visualmente: Reservado (etiqueta «Confirmado») y Cobrado; los Cancelado no se muestran por defecto.
- Puedo filtrar por uno o varios salones y por estado.
- Al seleccionar un evento accedo a su detalle y a su presupuesto vigente (HU-11).
- Una franja sin eventos Reservado o Cobrado en un salón se interpreta como disponible, aunque tenga consultas EnConsulta.
- Tres eventos el mismo día y horario en salones distintos se muestran sin conflicto.

**Implementación.** FullCalendar en la web. `GET /api/eventos?desde=&hasta=&salonId=&estado=`: hoy esa ruta solo la usa el panel del `ADMINISTRADOR_SISTEMA`; hay que abrirla al resto del personal interno. `Reservado` se muestra como «Confirmado» solo en pantalla: el enum no cambia (`dominio.md`).

## Ajustes sobre lo construido en el Sprint 1

| Comportamiento del Sprint 1 | Ajuste en el Sprint 2 | HU |
|---|---|---|
| Reservar pasaba el evento a Reservado y el presupuesto a Confirmado sin seña. | La reserva ocurre cuando los pagos alcanzan el 20% del total. | HU-13, HU-14 |
| `senas.trabajo.ts` cancelaba las reservas con la seña vencida. | Sin cancelación automática: `controlarVigencia` pasa a Expirado los presupuestos con más de 10 días sin seña. | HU-10 |
| `Presupuesto` sin fecha de vencimiento. | Se agrega `venceEn`. | HU-10, HU-11 |
| El cliente solo tenía nombre y se creaba al presupuestar. | Se agrega `apellido`; el cliente puede registrarse y queda vinculado a un `Usuario` rol `CLIENTE`. | HU-09 |
| No existían `Pago` ni `MedioPago`. | Se crean, con medios precargados. | HU-14 |
| Los tercerizados no sumaban al total. | Suman, salvo los «a cotizar». | HU-11, HU-12 |

También se retoman los 15 casos de prueba manuales pendientes del Sprint 1.

## Casos de prueba

El diseño de casos de prueba de cada historia (CP-09-01 en adelante) está en la Definición del Producto v0.2. Se automatizan con Vitest + Supertest sobre `crearApp()`, igual que en el Sprint 1.

## Definición de Terminado

Una historia está terminada cuando sus criterios pasan como tests automatizados, el código fue revisado por otro integrante vía pull request, el CI corre sin errores y la funcionalidad está desplegada y accesible.

La auditoría de las operaciones que modifican datos sale de la definición de este sprint: se implementa completa en el EPIC-08 (Sprint 5).
