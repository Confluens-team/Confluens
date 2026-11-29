# Sprint 6 — Confluens

Del 20/11/2026 al 04/12/2026 · Scrum Master: a definir · Último sprint del proyecto

> **Propuesta para la Planning, armada el 29/11/2026** a pedido del PO, a cinco días del cierre. Junta
> dos cosas: las historias que la tabla del `Seguimiento del Proyecto` (sección 2.8) le asigna al
> Sprint 6 y **todo lo que quedó sin hacer de los sprints anteriores**. El PO pidió priorizar la
> validación del celular y el correo de confirmación de la consulta. Cada punto se revisó contra el
> código de `develop` (`cfd0cfb`, con el PR #157) y contra las ramas locales.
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
| A1 | **Consulta manual del personal** («Nueva consulta», con alta de cliente) | Pedido del PO, 09/11/2026 | **No está en `develop`.** Son 4 commits en la rama local `chore/consulta-manual`, sin push ni PR. La rama salió de `develop` antes de HU-50, que avanzó 197 commits. Al integrarla chocan `presupuestos.servicio.ts`, `CotizarEvento.tsx`, `EditarConsulta.tsx` y `ListadoConsultas.tsx`: hay que rehacerla sobre el cotizador con tarjetas por día |
| A2 | **Validar el celular en todos los formularios** | `dominio.md`, «Celular del cliente»; HU-48 | Solo lo validan el registro (con selector de país, HU-48) y la ficha del cliente (sin selector: asume Argentina si no se escribe `+`). **Aceptan cualquier texto** el formulario de solicitud (`esquemaCrearSolicitud`, hasta 30 caracteres) y `POST /presupuestos` cuando el personal cotiza para un cliente nuevo (`esquemaCrearPresupuesto`). La consulta manual (A1) ya trae el selector |
| A3 | **Verificar que el celular exista** (código por SMS o WhatsApp) | `S-13` | Sin empezar. Antes de construir hay que elegir proveedor y canal, definir qué pasa con la cuenta mientras el número no está verificado y escribir una ADR. **Decisión del PO: si entra en este sprint o queda fuera de la tesis** |
| A4 | **Correo de confirmación de la consulta** que llegue a cualquier cliente | `S-11`; HU-49; Sprint 5 | El envío está construido (PR #121 y #124) y cubierto con tests, pero sale desde `onboarding@resend.dev`: **sin dominio verificado, Resend solo le entrega al dueño de la cuenta**. El restablecimiento de contraseña tiene el mismo problema. Falta un dominio propio verificado en Resend (registros DNS) y cargar `CORREO_REMITENTE` en Render. Hay que definir también si la consulta manual (A1) le manda el correo al cliente |
| A5 | Aviso de choques con un salón agregado y no guardado | Revisión del PR #152 | La API calcula los choques con los salones guardados, así que un salón recién agregado en pantalla no avisa hasta guardar |
| A6 | Revisar en la app el restablecimiento de contraseña por correo | Pedido del PO, 06/11/2026 | Pendiente. Depende de A4 para probarlo con un correo que no sea el del dueño de la cuenta |

### B. Historias del Sprint 6 (tabla del Seguimiento)

| Backlog | Título | Actor | SP | Situación hoy |
|---|---|---|---|---|
| HU-35 | Dar de baja un servicio | RE | 2 | `Servicio.activo` ya existe y los listados y el canal público muestran solo los activos. Falta la acción de baja (y la reactivación) en la API y en Servicios y precios |
| HU-39 | Dar de baja un medio de pago | RF | 2 | `MedioPago.activo` ya existe, el cobro solo acepta activos y el listado de HU-20 muestra los dados de baja. Falta la acción. La baja ya cuenta como cambio sensible en la auditoría (C7 de HU-25) |
| HU-21 | Generar el reporte de ingresos | GG | 8 | Sin empezar. No hay ningún reporte en la API ni en la web |
| HU-34 | Configurar el incremento de precios (tramos y porcentaje por servicio) | RE | 13 | Hoy hay un solo porcentaje mensual (`ConfiguracionPrecios`). Faltan los tramos, el porcentaje propio por servicio, la proyección de RN-13 por tramo y el aviso al cambiar el general. Cambia el modelo |
| HU-23 | Notificar el próximo vencimiento de un pago | RF | 8 | **Bloqueada por `S-05`**: no está definido cuándo vence el saldo de un evento |
| | **Total** | | **33** | |

### C. Sin lugar en ningún sprint

El proyecto termina el 04/12, así que el PO decide cuáles entran en lugar de otras y cuáles quedan
fuera de la tesis. Antes de estimarlas conviene revisar tres que podrían estar cubiertas:

| Backlog | Título | SP | Situación hoy |
|---|---|---|---|
| HU-18 | Reasignar un evento a otro salón | 8 | **Posiblemente cubierta** por el cambio de salón y de fecha de un evento confirmado (HU-12, PR #132). Revisar contra los criterios |
| HU-43 | Emitir el presupuesto confirmado | 3 | **Posiblemente cubierta** por `PresupuestoFormal` y su PDF. Revisar contra los criterios |
| HU-48 | Registrarse como cliente en el canal público | a estimar | **Construida** (registro con celular y selector de país). Falta estimarla y cerrarla |
| HU-49 | Armar un presupuesto y confirmar la consulta en el canal público | a estimar | **Construida** (cotizador). El correo de «consulta recibida» depende de A4 |
| HU-22 | Generar el reporte de servicios contratados | 5 | Sin empezar. Comparte base con HU-21 |
| HU-51 | Agregar servicios propios a un evento | a estimar | Sin empezar. Reemplaza la caja de texto del evento social (`S-14`) |
| HU-52 | Registrar lo pagado de más como no reintegrable | a estimar | Sin empezar. Cambia el modelo |

### D. Pendientes que no son código

- **Estimar en la Planning** HU-50, el correo de confirmación y el estado de conexión del personal, y
  **re-estimar** HU-24 (vienen del Sprint 5).
- **Pasar alcance, puntos y numeración** de los Sprints 5 y 6 al `Seguimiento del Proyecto` y a los
  documentos de Drive.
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

1. **A1 + A2**, juntas: la consulta manual trae el selector de país, y con él se cierran los dos
   formularios que aceptan cualquier texto.
2. **A4**: depende sobre todo de conseguir el dominio y cargar el DNS. Conviene arrancar el trámite
   el primer día, porque la verificación de Resend puede tardar.
3. **HU-35 y HU-39**: chicas y parecidas, salen en el mismo día.
4. **HU-21** (y HU-22, si sobra lugar, porque comparten la consulta de datos).
5. **HU-34**: la más grande y la única que cambia el modelo. Si no entra completa, queda fuera de la
   tesis antes que a medias.
6. **A3 y HU-23**, solo si el PO resuelve `S-13` y `S-05`.

## Decisiones del PO que hacen falta

| Tema | Pregunta | Bloquea |
|---|---|---|
| `S-05` | ¿Cuándo vence el saldo de un evento (por ejemplo, X días antes de la fecha)? | HU-23 |
| `S-13` | ¿Se verifica el celular con código en este sprint? Si es así: proveedor, canal y qué pasa con la cuenta sin verificar | A3 |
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
compartido (hoy está dentro de `AccesoCliente.tsx`). Sin migraciones. Lo que cambió en el medio es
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

## HU-39 del backlog — Dar de baja un medio de pago

Como Responsable de Finanzas, quiero dar de baja un medio de pago que ya no se acepta, para que no se
ofrezca en los cobros nuevos sin perder los pagos que ya lo usaron.

- Baja lógica, igual que «Tarjeta» (RN-14): no se ofrece ni se acepta en un cobro nuevo, y los pagos
  ya registrados lo siguen mostrando en el historial del evento.
- Se puede reactivar. La baja pide confirmación y es un cambio sensible de la auditoría (C7 de HU-25).
- **(propuesta)** No se puede dar de baja el último medio activo: sin medios no hay cobros.

## HU-21 del backlog — Generar el reporte de ingresos

Como Gerente General, quiero ver los ingresos por período, tipo de evento o salón, para saber cuánto
factura el negocio y de dónde viene.

- Elijo un período (desde y hasta) y veo el total cobrado en ese período.
- Puedo agruparlo por tipo de evento (social o corporativo) y por salón.
- **(propuesta)** Se cuentan los pagos registrados en el período, no los presupuestos: un pago
  anulado no suma.
- **(propuesta)** Lo ven el GG y el ADM (HU-56). Se puede exportar a CSV, como la auditoría.

**A definir con el PO:** si un evento de varios salones reparte el ingreso entre ellos o se cuenta en
cada uno.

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

## Definición de Terminado

La misma del Sprint 5: los criterios pasan como tests automatizados, otro integrante revisó el código
por pull request, el CI corre sin errores, la funcionalidad está desplegada y accesible (en `main`), y
la Definición del Producto tiene sus criterios, prototipo, casos de prueba y resultados. Los cambios
sensibles quedan en la auditoría.
