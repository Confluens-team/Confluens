# Backlog — Confluens

Las 52 historias del Product Backlog, alineadas con el Seguimiento del Proyecto.
Una línea por historia: para los criterios de aceptación completos ver el archivo del sprint
en curso. **Jira es la fuente de verdad del estado**; este archivo solo dice qué existe y dónde cae.

Total: 52 historias · 239 + 6 story points\* · 6 historias sin estimar (HU-48 a HU-53) · 12 Epics

> **Al cierre del Sprint 5 (20/11/2026):** el PO estimó HU-54 y HU-55 en 5 puntos cada una y HU-56 en
> 8 (14/11/2026). Entraron al Sprint 5 HU-50, HU-54, HU-55 y HU-56; HU-34 pasó al Sprint 6; HU-18 y
> HU-22 salieron del Sprint 4 y HU-43 no entró en el 5, y las tres siguen sin sprint. HU-50 está
> construida y se estima en la Planning. Detalle en `sprint-05.md`; la propuesta del Sprint 6, con lo que
> quedó de los anteriores, en `sprint-06.md`.

> **Cierre del Sprint 6 (04/12/2026, último del proyecto):** construidas HU-35 (PR #160), HU-39
> (PR #161), HU-21 (PR #162), HU-34 (PR #170), HU-51 (PR #169) y HU-48 completa: verificación del
> celular (PR #163, ADR 0015) y consulta manual del personal (PR #168). HU-18 y HU-43 no tienen
> criterios escritos; revisadas contra el código, HU-18 está cubierta por el cambio de salón de un
> evento confirmado, y HU-43 quedó cubierta con el PR #165. **Sin construir:** HU-23 (bloqueada por
> `S-05`). HU-52 se resolvió el 23/12/2026 (ver `dominio.md`, «Saldo»). Detalle en `sprint-06.md`, «Cierre del sprint».

> **Se elimina HU-22** (Generar el reporte de servicios contratados; PO, 30/11/2026): quedó obsoleta.
> No se construye. El código HU-22 no se reasigna.

> **Cambios por la reunión con el cliente del 05/11/2026** (validados por el PO el 06/11/2026; las
> reglas están en `dominio.md`, con la marca «Reunión 05/11/2026 → HU-xx»):
> - Se **agregan siete historias**, HU-50 a HU-56, sin puntos: se estiman en el Sprint Planning.
>   Los códigos son de este archivo y se cargan en Jira al planificarlas.
> - **HU-34** suma los tramos consecutivos del porcentaje general y el porcentaje propio por
>   servicio (RN-10, RN-13).
> - **HU-28 a HU-31** (usuarios) pasan a la sección **Personal** de Configuración de negocio: el
>   GG y el ADM registran, modifican y dan de baja (lógica) al personal, con un rol por usuario y
>   siempre al menos un GG y un ADM. El GG asigna GG, RE y RF; el ADM, cualquier rol. Los permisos
>   de cada rol van en HU-56.
> - Se resuelven sin historia nueva: corregir un pago registrado con error y pasar un pago a otro
>   evento (los dos con la anulación, HU-35 del Sprint 4), y modificar un evento de fecha pasada (ya
>   no hay ningún control por fecha; falta probarlo en la web).
> - Correcciones que van a Jira sin historia: el nombre del PDF del presupuesto pasa a ser
>   `presupuesto-AAAA-MM-DD-apellido.pdf` con la fecha del evento; los campos de importe solo dejan
>   tipear dígitos y un separador decimal; el botón «Salir» del cotizador no funciona y tiene que
>   pedir confirmación («¿Seguro que querés salir? Tu consulta todavía no se completó»).

> **Cambios por la entrevista con el Responsable de Eventos (24/09/2026)**:
> - Se **elimina HU-08** (baja de cliente por inactividad): el cliente no quiere baja por inactividad.
> - Se **agregan HU-48** (registro del cliente) y **HU-49** (presupuesto dinámico y confirmación de la consulta en el canal público). Sin puntos: se estiman en el Sprint Planning.
> - **HU-34** cambia de actor (Responsable de Eventos, no Gerente General) y de alcance: porcentaje mensual editable más aumentos globales o por servicio en cualquier momento.
> - **HU-24** ya no envía el presupuesto por WhatsApp: el botón `wa.me` solo avisa la recepción de la consulta y el resumen se descarga en PDF para enviarlo a mano.
> - Las reglas que cambian criterios de historias existentes (vigencia de 10 días, sin cancelación automática, IVA, recargos, tercerizados con precio) están en `dominio.md`. Al escribir los criterios de cada historia en su sprint, **manda `dominio.md`** sobre cualquier documento anterior.

> **Notas de esta corrección** (ahora usando `Seguimiento del Proyecto`, sección 2.1.6/2.1.7, como fuente de verdad para la numeración de Epics — no `Definición del Producto`):
> - Se renumeraron los 12 Epics para que coincidan con Seguimiento del Proyecto: Gestión de Servicios pasa de EPIC-09 a **EPIC-04**; Gestión de Reservas de Eventos de EPIC-04 a **EPIC-05**; Gestión de Pagos de Clientes de EPIC-11 a **EPIC-06**; Notificaciones y Alertas de EPIC-06 a **EPIC-07**; Auditoría de Cambios de EPIC-07 a **EPIC-08**; Gestión de Medios de Pago de EPIC-10 a **EPIC-09**; Gestión de la Landing Page de EPIC-12 a **EPIC-10**; Reportes e Indicadores de EPIC-05 a **EPIC-11**; Administración de Accesos de EPIC-08 a **EPIC-12**. Salones, Clientes y Presupuestos no cambian de número.
> - **HU-43 (Emitir el presupuesto confirmado)** se mueve de "Reportes e Indicadores" a **"Gestión de Presupuestos de Eventos"**, porque así la agrupa el Story Map de Seguimiento del Proyecto.
> - Las historias en sí (HU-01 a HU-47), sus puntos, RD y actor no cambian: ese nivel de detalle solo existe en la Definición del Producto v0.3 (Seguimiento del Proyecto no numera historias ni asigna puntos). Los totales de puntos por Epic se recalcularon según el nuevo agrupamiento, pero el total general (235 pts) es el mismo.
> - El Story Map de Seguimiento (2.1.7) menciona 4 títulos sin HU/RD/puntos propios en la Definición del Producto: **Cerrar sesión** y **Cambiar contraseña** (bajo Administración de Accesos), y **Consultar pagos de un evento** y **Generar y emitir un recibo como comprobante válido de pago** (bajo Pagos de Clientes). Quedan listados al pie del Epic correspondiente como pendientes: a definir si necesitan HU propia o ya están cubiertas por los criterios de HU-27, HU-30, HU-41 y HU-11.
> - Los códigos RG y RD de este archivo se corrigieron el 12/12/2026 con los del `Plan de Proyecto` de Drive, donde RG-nn coincide con EPIC-nn (Servicios es RG-04, Eventos RG-05, Pagos RG-06, y así hasta Accesos, RG-12).
> - \* HU-46 y HU-47 (Landing Page) figuran como pendientes de Planning Poker en la Definición del Producto v0.3, pero el Sprint 1 (más reciente) ya las trabajó con 3 puntos cada una — ver nota de EPIC-10.

## EPIC-01 — Gestión de Salones

RG-01. Gestionar los salones de eventos y su disponibilidad.  ·  3 historias  ·  11 pts  ·  Alta

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-01 | Consultar salones y su capacidad | RD-01.2 | 3 | 1 | Responsable de Eventos |
| HU-02 | Registrar las distribuciones posibles de un salón | RD-01.1 | 5 | 4 | Responsable de Eventos |
| HU-03 | Modificar los datos de un salón | RD-01.3 | 3 | 4 | Responsable de Eventos |

## EPIC-02 — Gestión de Clientes

RG-02. Gestionar los clientes de la organización.  ·  4 historias  ·  13 pts  ·  Alta

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-04 | Registrar un cliente | RD-02.1 | 3 | 2 | Responsable de Eventos |
| HU-05 | Consultar clientes | RD-02.4 | 3 | 3 | Responsable de Eventos |
| HU-06 | Modificar los datos de un cliente | RD-02.2 | 2 | 3 | Responsable de Eventos |
| HU-07 | Consultar el historial de eventos de un cliente | RD-02.3 | 5 | 3 | Responsable de Eventos |

~~HU-08 Registrar la baja de un cliente por inactividad~~: eliminada, no hay baja por inactividad (entrevista 24/09/2026). El código HU-08 no se reasigna.

## EPIC-03 — Gestión de Presupuestos de Eventos

RG-03. Gestionar los presupuestos.  ·  13 historias  ·  47 pts + HU-49 y HU-51 a HU-53 sin estimar  ·  Alta

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-09 | Generar un presupuesto estimado | RD-03.1 | 13 | 1 | Responsable de Eventos |
| HU-10 | Consultar el listado de presupuestos | RD-03.2 | 3 | 2 | Responsable de Eventos |
| HU-11 | Consultar el detalle de un presupuesto | RD-03.4 | 3 | 2 | Responsable de Eventos |
| HU-12 | Modificar un presupuesto | RD-03.3 | 8 | 2 | Responsable de Eventos |
| HU-13 | Registrar un presupuesto confirmado | RD-03.5 | 5 | 2 | Responsable de Eventos |
| HU-45 | Registrar un presupuesto cancelado | RD-03.6 | 2 | 3 | Responsable de Eventos |
| HU-43 | Emitir el presupuesto confirmado | RD-03.7 | 3 | a definir | Responsable de Eventos |
| HU-49 | Armar un presupuesto estimado y confirmar la consulta en el canal público | — | a estimar | a definir | Cliente |
| HU-51 | Agregar servicios propios a un evento | — | a estimar | a definir | Responsable de Eventos |
| HU-52 | Mostrar el excedente de un evento cobrado | — | a estimar | resuelta el 23/12/2026 | Responsable de Eventos |
| HU-53 | Calcular todo presupuesto nuevo con IVA | — | a estimar | 4 | Sistema |
| HU-54 | Recalcular el presupuesto automáticamente | RD-03.9 | 5 | 5 | Sistema |
| HU-55 | Cobrar la seña de un presupuesto vencido | RD-03.10 | 5 | 5 | Responsable de Finanzas |

**HU-51.** Desde el detalle del presupuesto, el personal agrega servicios que no están en el
catálogo, propios de ese evento: cada uno es una línea con precio, cantidad y su propia
observación, suma al total y sale en el PDF del presupuesto y en la comanda. No se guarda en el
catálogo. Se construye sobre los adicionales escritos a mano y reemplaza a la caja de texto única
del evento social.

**HU-52.** Resuelta el 23/12/2026 con otro alcance que el original («registrar lo pagado de más como
no reintegrable»): si el total de un evento cobrado baja por debajo de lo pagado, su cuenta muestra el
excedente con un aviso. No cambia el modelo. El excedente se arregla a mano (`dominio.md`, «Saldo»).

**HU-53.** Se saca la casilla Con o Sin factura: todo presupuesto nuevo requiere factura y su base
de cobro es el total con IVA (RN-01). Los existentes conservan su marca. Todos los medios de pago
quedan habilitados en todos los cobros (RN-14) y el alta y la modificación de medios dejan de pedir
el caso. Sin cambio de modelo: `requiereFactura` sigue en uso para los anteriores y los nuevos se
crean con `true`.

**HU-54.** Se saca el botón Recalcular. Al cambiar la fecha del evento se recalcula con los precios
de la fecha nueva, en cualquier estado, y se reinicia la vigencia; al cambiar el porcentaje (o un
tramo, HU-34) se recalculan solo los presupuestos `Estimado` de eventos `EnConsulta`, sin
reiniciar la vigencia. Un `Expirado` se recalcula solo si cambia su fecha. Corrige HU-27 del
Sprint 4, que deja recalcular un presupuesto confirmado. **Construida en el Sprint 5** (PR #113, más
el cambio de fecha de `develop` del 09/11/2026; ver «Recálculo» en `dominio.md`).

**HU-55.** La seña se registra aunque el presupuesto esté `Expirado`, sin recalcular: la vigencia
de 10 días es una leyenda para el cliente (RN-06, RN-08). Agrega `Expirado → Confirmado` a la
máquina del presupuesto.

**HU-49.** El cliente registrado carga sus datos y la fecha; ve precios proyectados a esa fecha (RN-13); elige salón, distribución, jornada, personas, servicios con modalidad (RN-11) y audiovisual; ve en vivo subtotal sin IVA, IVA 21% y total (RN-05); confirma y recibe un correo de consulta recibida. Se guarda como Solicitud con sus líneas. No bloquea el salón. Depende de HU-48 y de S-11 (proveedor de correo).

## EPIC-04 — Gestión de Servicios

RG-04. Gestionar servicios.  ·  4 historias  ·  23 pts  ·  Media

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-32 | Registrar un servicio | RD-04.1 | 5 | 1 | Responsable de Eventos |
| HU-33 | Modificar un servicio | RD-04.2 | 3 | 4 | Responsable de Eventos |
| HU-34 | Configurar el incremento de precios (mensual automático, global o por servicio) | RD-04.3 | 13 | 6 | Responsable de Eventos |
| HU-35 | Dar de baja un servicio | RD-04.4 | 2 | 6 | Responsable de Eventos |

**HU-34** (alcance ampliado el 05/11/2026). El porcentaje general se carga en tramos con fecha de
inicio y de fin («+» para sumar): consecutivos, el inicio de cada uno lo completa el sistema al día
siguiente del fin del anterior, y el último no tiene fin. Si se cambia el fin de un tramo, el
siguiente se corre solo; si el fin nuevo pasa el fin del siguiente, se rechaza. Un servicio puede
tener su propio porcentaje, que reemplaza al general; al cambiar el general, el sistema avisa y deja
elegir en cada servicio si conserva el suyo. La proyección de RN-13 usa el porcentaje de cada mes.
Conviene re-estimarla.

## EPIC-05 — Gestión de Reservas de Eventos

RG-05. Gestionar eventos.  ·  9 historias  ·  62 pts + HU-50 sin estimar  ·  Alta

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-14 | Registrar un evento en consulta | RD-05.2 | 5 | 1 | Cliente |
| HU-15 | Registrar la reserva de un evento | RD-05.1 | 13 | 1 | Responsable de Eventos |
| HU-16 | Modificar los datos de un evento | RD-05.3 | 5 | 4 | Responsable de Eventos |
| HU-17 | Consultar el calendario de eventos | RD-05.5 | 13 | 2 | Responsable de Eventos |
| HU-18 | Reasignar un evento a otro salón | RD-05.3 / RD-05.5 | 8 | a definir | Responsable de Eventos |
| HU-19 | Reutilizar la configuración de un evento anterior | RD-05.4 | 8 | 3 | Responsable de Eventos |
| HU-20 | Registrar un evento como pagado | RD-05.6 | 5 | 4 | Responsable de Finanzas |
| HU-44 | Registrar un evento cancelado | RD-05.7 | 5 | 3 | Responsable de Eventos |
| HU-50 | Reservar un evento de varios días | RD-05.8 | a estimar | 5 | Responsable de Eventos |

**HU-50.** Un evento abarca varios días consecutivos, cada uno con su horario, jornada, salones,
servicios y cantidad de personas; el salón se cobra según la jornada de cada día. El solapamiento
(RN-12) se controla por día y por salón, sale una comanda por día, y todo va en un solo presupuesto
con una sola seña. Cambia el modelo del evento. Es grande: hay que estimarla en la Planning.
**Construida en el Sprint 5** (PR #141 a #144 y #150 a #153, ADR 0014), con el horario estimado de
cada día (S-16) y la jornada que sale de ese horario, en lugar de elegirla.

**Definición del PO (12/11/2026).** Reglas en `dominio.md`, «Evento de varios días».

Como Responsable de Eventos y como Cliente, quiero reservar un evento que dure varios días
consecutivos, para cotizarlo, señarlo y organizarlo como un solo evento.

Criterios (decisiones del PO, 12/11/2026, salvo lo marcado como propuesto):

- **Días consecutivos, hasta 32.** El evento tiene de 1 a 32 días corridos seguidos, **contando el
  de inicio y el de fin**, sin días libres en el medio. El tope se mide **en cantidad de días, no
  en meses del calendario**: una franja puede empezar a fin de un mes y terminar a fin del
  siguiente. El PO estima que lo habitual son una o dos semanas y pone el tope en un mes, fijado en
  **32 días** para que entre una franja de fin de mes a fin del mes siguiente (del 30/04 al 31/05):
  «mejor que sobre y no que falte».
- **Cada día se configura por separado.** Cada día tiene su fecha, su horario de inicio y fin, su
  jornada (media o completa), sus salones con su distribución, su cantidad de personas y sus
  servicios, y los de un día pueden ser distintos de los de otro. **Los servicios y los adicionales
  escritos a mano pertenecen a un día**: no se cargan una vez para toda la franja. Uno que se repite
  todos los días se carga en cada día.
- **Explorar entre los días.** Al cargar una franja de varios días, el cliente y el personal pueden
  **moverse entre los días** (una pestaña o un paso por día, con un resumen de lo cargado en cada
  uno) sin salir de la pantalla y sin perder lo ya cargado, para que cargar varios días no sea
  tosco (PO, 12/11/2026). Un botón **«copiar el día anterior»** le pasa al día que se está
  mirando los salones, el horario, la jornada, las personas y los servicios del día anterior, y
  después se puede cambiar lo que haga falta.
- **Precio por día.** El salón de cada día se cobra con el precio de media jornada o de jornada
  completa según la jornada de ese día. Los servicios de un día se cotizan con la cantidad de
  personas de ese día.
- **Un solo presupuesto, un solo total, una sola seña.** El total suma todos los días. La seña es el
  20% de la base de cobro de ese total (RN-01), no de cada día; el evento pasa a `Reservado` al
  llegar a ese 20% y a `Cobrado` al llegar al 100%, como hoy.
- **Solapamiento por día y por salón (RN-12).** Un salón puede estar reservado un día por un evento
  y el día siguiente por otro. Cada día se controla por separado, con el mismo borde de siempre: un
  evento que termina a las 18:00 y otro que empieza a las 18:00 no chocan.
- **Aviso de solapamientos: todos, por día y por salón** (PO, 12/11/2026). Una franja puede tener
  días con choque y días libres. El sistema **no avisa solo del primer choque: lista cada uno**,
  diciendo **qué día, qué salón y con qué evento choca**, para que el Responsable de Eventos pueda
  hablar con el cliente y cambiar el día, el horario o el salón hasta que no haya ninguno. Tiene que
  avisarse «muy bien y muy claro»:
  - Cada choque dice la **fecha**, el **salón**, el **evento** con el que choca (número, cliente y
    estado) y **su horario**. Los días sin choque se indican como libres.
  - Hoy el aviso nombra un solo salón y el número del evento, sin día ni horario, y se detiene en
    el primer choque. Con varios días eso no alcanza.
  - **Dónde aparece:** (1) como **rechazo**, con la lista completa, al agendar, al cobrar la seña
    que reserva el evento y al modificar, mover o extender la franja de un evento confirmado;
    (2) como **aviso preventivo** al armar o revisar la consulta en el panel, día por día, antes
    de intentar reservar. La consulta en estado `EnConsulta` nunca bloquea el salón (RN-12): el
    aviso la marca como «en conflicto».
  - **Un choque en cualquier día impide reservar el evento entero**, aunque los demás días estén
    libres, porque el evento es uno y la seña es una. El evento no queda reservado «a medias»
    (confirmado por el PO, 12/11/2026).
  - El cliente en el canal público **no ve** estos avisos: siempre puede pedir su consulta y no se
    entera de los solapamientos con otros eventos. Los ve solo el personal, en el panel, para que el
    Responsable de Eventos tome medidas (confirmado por el PO, 12/11/2026).

  Ejemplo del rechazo al intentar reservar una franja de cinco días:

  > No se puede reservar el evento: 2 de sus 5 días tienen un salón ocupado.
  > - viernes 14/05/2027 · Salón Pucará: reservado por el evento #52 (Constructora Medina SRL),
  >   de 09:00 a 18:00.
  > - sábado 15/05/2027 · Salón Iguazú: reservado por el evento #61 (Agustina Herrera),
  >   de 08:00 a 12:00.
  >
  > Los otros 3 días están libres. Hablá con el cliente para mover el día, el horario o el salón.

- **Resumen del evento en pantalla** (PO, 12/11/2026). Donde hoy se muestra una sola cantidad de
  personas y una sola jornada para todo el evento (agenda, tarjetas, listados):
  - **Personas:** el **rango** de la franja, de la cantidad mínima a la máxima («50 a 120 personas»);
    si todos los días tienen la misma, un solo número.
  - **Jornada:** si todos los días tienen la misma, se muestra cuál es (media jornada o jornada
    completa); si varían entre un día y otro, se muestra **«Varía»** y se aclara cuáles («media y
    completa»).
  - El detalle día por día se ve al entrar al evento.
- **Agenda.** El evento se muestra como **una sola barra larga**, del inicio del primer día al fin
  del último, igual que hoy un evento que termina después de la medianoche.
- **Comanda.** Sale **una por día**, con los salones, el horario, las personas y los servicios de
  gastronomía de ese día.
- **Cancelación (RN-07).** Se cancela **el evento entero**, no un día suelto. Las 48
  horas se cuentan desde el inicio del **primer** día, igual que los 7 días del cliente
  (confirmado por el PO, 12/11/2026).
- **Selección de la franja: día de inicio y día de fin** (PO, 12/11/2026). Es la misma pantalla
  para el cotizador, la consulta social y el panel:
  - **Un clic** elige el día de inicio. Si no hay un segundo clic, el evento dura **un solo día**.
  - **Un segundo clic** elige el día de fin: el calendario **conecta** los dos días y resalta la
    franja entera. El segundo clic en el mismo día también deja un solo día.
  - Mientras se elige, el calendario permite **cambiar de mes** entre los dos clics sin perder el
    día de inicio, porque la franja puede cruzar el fin de un mes.
  - Con el día de inicio elegido, los días que harían pasar el evento de los 32 días **quedan
    deshabilitados** y se avisa por qué («El evento puede durar hasta 32 días»). No hace falta
    llegar a equivocarse para enterarse del tope.
  - Un segundo clic en un día **anterior** al de inicio lo toma como nuevo inicio, y un tercer
    clic empieza una elección nueva (confirmado por el PO, 12/11/2026).
  - La API vuelve a validar el tope y rechaza una franja de más de 32 días, sin depender de la
    pantalla.
- **Cambiar la franja.** No se suma ni se corta un día suelto: se **cambia la fecha** con el mismo
  selector y la franja se extiende o se achica. Cada día se identifica por su fecha: mover la
  franja entera los corre a todos; cambiar solo el día de inicio o el de fin suma o saca días en
  ese extremo. No se puede sacar un día del medio, porque la franja tiene que seguir siendo
  consecutiva. Un día nuevo entra **vacío** y se llena de dos maneras: copiando el día anterior, o cargando
  salones, horario, jornada, personas y servicios de forma personalizada (confirmado por el PO,
  12/11/2026).
- **Cuándo se puede cambiar la franja.** Con las mismas políticas de estado que hoy rigen el cambio
  de fecha de un evento (RN-09 y `modificarPresupuesto`); ver la tabla de abajo.
- **Repetir evento.** Repetir un evento de varios días copia la misma franja: la misma cantidad de
  días consecutivos y la configuración de cada día. El cliente elige la fecha de inicio.
- **Recálculo por cambio de fecha (HU-54).** Al cambiar la fecha o la franja, el incremento de
  RN-13 es el que corresponde al **último día** de la franja, y se aplica a todo el presupuesto.
  **El último día es siempre la referencia** (PO, 12/11/2026): si al extender la franja el nuevo
  último día cae en un mes con un incremento de precios, los precios de **todo** el presupuesto se
  muestran para esa fecha, también los de los días que ya estaban. Vale con el presupuesto
  `Confirmado`, como hoy un cambio de fecha.
- **Eventos existentes.** Los que ya están cargados son de un solo día y siguen igual. Solo los
  eventos nuevos pueden durar varios días.
- **Cotizador (evento corporativo).** El cliente elige la franja de fechas y después **recorre los
  días uno por uno** (por ejemplo, los 5 días de un evento de cinco días): para cada uno elige sus
  salones, su horario, su jornada (media o completa), su cantidad de personas y sus servicios. El
  presupuesto estimado y el PDF muestran el detalle por día y un único total.
- **Consulta social.** También se define con una franja de fechas (inicio y fin), porque el cliente
  elige las fechas. Sigue sin salón ni servicios (ADR 0008): el Responsable de Eventos arma el
  detalle de cada día al armar el presupuesto. El cliente carga **una hora estimada de inicio y una
  de fin, y valen para todos los días** (PO, 12/11/2026): es solo una referencia, porque el
  Responsable de Eventos define después el horario de cada día.

**Casos de prueba de la validación del tope.** Los días se cuentan como fechas del calendario
(`AAAA-MM-DD`, sin horas ni zona), contando el de inicio y el de fin, así que el cambio de mes, el
año bisiesto y el cambio de año no pueden correr la cuenta:

| Inicio | Fin | Días | Resultado |
|---|---|---|---|
| 15/05 | 15/05 | 1 | Permitido: un solo día (sin segundo clic o con el mismo día). |
| 28/04 | 28/05 | 31 | **Permitido**: cruza de abril a mayo. |
| 30/04 | 30/05 | 31 | **Permitido**: empieza a fin de abril y termina a fin de mayo. |
| 30/04 | 31/05 | 32 | **Permitido**: de fin de abril a fin de mayo, justo en el tope. |
| 30/04 | 01/06 | 33 | Rechazado: un día más que el tope. |
| 01/05 | 31/05 | 31 | Permitido: un mes completo. |
| 01/03 | 31/03 | 31 | Permitido. |
| 01/02 | 29/02 (año bisiesto) | 29 | Permitido: no se corta en el fin de febrero. |
| 20/12 | 19/01 (año siguiente) | 31 | Permitido: cruza el año. |
| 20/12 | 20/01 (año siguiente) | 32 | Permitido: cruza el año, justo en el tope. |
| 20/12 | 21/01 (año siguiente) | 33 | Rechazado. |
| 10/05 | 09/05 | — | Un día de fin anterior al de inicio no es una franja: se toma como nuevo inicio (confirmado por el PO). |

El caso que el PO pidió cuidar es el de las filas 2, 3 y 4: **el tope no puede bloquear una franja
que empieza a fin de mes y termina a fin del mes siguiente**. Por eso el tope es de 32 días y no de
31: del 30/04 al 31/05 son 32 días.

**Cambio de fecha o de franja según el estado, contrastado con las políticas de hoy.** Hoy se puede
modificar una consulta (también la fecha) con el presupuesto `Estimado` o `Expirado` y el evento
`EnConsulta`, o con el presupuesto `Confirmado` y el evento `Reservado` o `Cobrado`; cualquier otro
caso es un 409 (RN-09, `modificarPresupuesto`). Con varios días rige lo mismo:

| Evento / presupuesto | Hoy, cambio de fecha | Con varios días, cambio de franja |
|---|---|---|
| `EnConsulta`, presupuesto `Estimado` o `Expirado` | Permitido. Recalcula, reinicia la vigencia y un `Expirado` vuelve a `Estimado`. | Igual: se puede mover, extender o achicar la franja. |
| `Reservado`, presupuesto `Confirmado` | Permitido, con el salón libre en la fecha nueva (RN-12). Recalcula, reinicia la vigencia y corre el horario. | Igual, y cada día que se suma necesita su salón libre. Todo día de un evento `Reservado` necesita al menos un salón, como hoy el evento (confirmado por el PO, 12/11/2026). |
| `Cobrado` | Permitido. El evento vuelve a `Reservado` si lo pagado ya no cubre el total nuevo. | Igual: extender la franja sube el total y puede devolverlo a `Reservado`. Achicarla lo baja y, si lo pagado supera el total, queda saldo negativo (decisión de Franco, 08/10/2026). |
| `Cancelado` | Bloqueado (409): liberó el salón y no vuelve atrás. | Igual. |
| El cliente, en el canal público | Hasta 7 días antes de la fecha del evento (RN-09); el personal, sin límite. | Hasta 7 días antes del **primer** día (confirmado por el PO, 12/11/2026). El personal, sin límite. |

**Decisiones confirmadas por el PO el 12/11/2026**, que cierran las preguntas de fondo de la
historia:

1. El **último día** manda el incremento de precios al extender (también con el presupuesto
   `Confirmado`).
2. En la consulta social, la **hora estimada** de inicio y de fin vale para todos los días.
3. El **plazo de 7 días del cliente** (RN-09) se cuenta desde el **primer** día.
4. Un **día nuevo entra vacío**; se puede copiar el día anterior o cargarlo de forma
   personalizada, y se puede explorar entre los días sin que la carga sea tosca.
5. Las **48 horas de la cancelación** (RN-07) se cuentan desde el inicio del primer día, igual que
   los 7 días del cliente.
6. **Todo día de un evento necesita al menos un salón**, como un evento de un solo día: el sistema
   pide todos los datos de cada día.

**Impacto técnico (para estimar).** Hoy `Evento` tiene una sola fecha, un horario y una jornada, y
sus salones comparten ese horario (ADR 0011); el no solapamiento lo garantiza una restricción de la
base sobre un rango horario por salón, mantenida por triggers. HU-50 pide una entidad nueva, por
ejemplo un «día del evento», que lleve horario, jornada, salones y personas, y que el horario y el
rango de la agenda del evento se deriven de sus días. Toca:

- el modelo y la restricción de no solapamiento (cambio de `schema.prisma` y migración de los
  eventos existentes, que pasan a tener un único día);
- el cotizador, el presupuesto (cada línea pertenece a un día), el cálculo de la seña y los recargos;
- la agenda y el detalle del evento, la comanda y el PDF del presupuesto;
- un **selector de rango de fechas** (clic de inicio y clic de fin) sobre el calendario propio de
  `SelectorFechaHora.tsx`, sin dependencia nueva, para reemplazar el selector de un solo día en el
  cotizador, la consulta social y el panel;
- la validación del tope de 32 días como regla compartida en `packages/shared` (la usan la pantalla
  y la API), con los casos de la tabla de arriba como tests;
- Repetir evento y el recálculo por cambio de fecha (HU-54);
- los esquemas de `packages/shared`, la auditoría y los tests.

Para la Planning se propone **partirla en historias** que se puedan entregar por separado: (a) modelo
y solapamiento por día, (b) cotizador y presupuesto por día, (c) agenda y comanda por día, (d)
Repetir evento y recálculo. Sin puntos hasta la Planning Poker.

## EPIC-06 — Gestión de Pagos de Clientes de los Eventos

RG-06. Gestionar los pagos y cobros de los eventos.  ·  2 historias  ·  21 pts  ·  Alta

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-40 | Registrar el pago de un evento | RD-06.1 | 13 | 2 | Responsable de Finanzas |
| HU-41 | Consultar el estado de cuenta de un evento | RD-06.2 | 8 | 3 | Responsable de Finanzas |

**Pendiente de HU propia** (mencionadas en el Story Map de Seguimiento del Proyecto, sin HU/RD/puntos en la Definición del Producto): *Consultar pagos de un evento*, *Generar y emitir un recibo como comprobante válido de pago*. La Definición del Producto sugiere que podrían estar ya cubiertas por HU-41 y HU-11 respectivamente — a confirmar con el equipo. **El recibo se eliminó (PO, 06/11/2026):** era HU-36 del Sprint 4 y no se construye.

## EPIC-07 — Notificaciones y Alertas

RG-07. Gestionar las notificaciones y alertas del sistema.  ·  2 historias  ·  13 pts  ·  Baja

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-23 | Notificar el próximo vencimiento de un pago | RD-07.1 | 8 | 6 | Responsable de Finanzas |
| HU-24 | Avisar por WhatsApp la recepción de la consulta y descargar su resumen en PDF | RD-07.2 | 5 | 5 | Responsable de Eventos |

**HU-24.** Desde el detalle de la consulta, un botón abre `wa.me` con el teléfono del cliente y un mensaje prearmado (consulta recibida, próximo contacto). No envía el presupuesto. Otro botón descarga el resumen en PDF (pdfmake) para que el Responsable de Eventos lo envíe a mano.

## EPIC-08 — Auditoría de Cambios

RG-08. Administrar la auditoría de cambios del sistema.  ·  1 historia  ·  8 pts  ·  Baja

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-25 | Registrar el usuario y la fecha de cada modificación | RD-08.1 | 8 | 5 | Sistema |

## EPIC-09 — Gestión de Medios de Pago

RG-09. Gestionar medios de pago.  ·  4 historias  ·  7 pts  ·  Media

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-36 | Registrar un medio de pago | RD-09.1 | 2 | 3 | Responsable de Finanzas |
| HU-37 | Consultar los medios de pago | RD-09.4 | 1 | 3 | Responsable de Finanzas |
| HU-38 | Modificar un medio de pago | RD-09.2 | 2 | 4 | Responsable de Finanzas |
| HU-39 | Dar de baja un medio de pago | RD-09.3 | 2 | 6 | Responsable de Finanzas |

## EPIC-10 — Gestión de la Landing Page

RG-10. Gestionar información de la landing page.  ·  2 historias  ·  6 pts\*  ·  Alta

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-46 | Consultar información de salones en la landing page | RD-10.1 | 3\* | 1\* | Cliente |
| HU-47 | Registrar y actualizar la información de salones publicada en la landing page | RD-10.2 | 3\* | 1\* | Responsable de Eventos |

\* La Definición del Producto v0.3 marca estos dos valores como pendientes de Planning Poker; los puntos y el sprint que se muestran acá son los que el equipo ya usó de hecho en el documento de Sprint 1.

## EPIC-11 — Reportes e Indicadores

RG-11. Gestionar reportes e indicadores del negocio.  ·  1 historia  ·  8 pts  ·  Baja

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-21 | Generar el reporte de ingresos | RD-11.1 | 8 | 6 | Gerente General |

~~HU-22 Generar el reporte de servicios contratados~~: eliminada, quedó obsoleta (PO, 30/11/2026). El código HU-22 no se reasigna.

## EPIC-12 — Administración de Accesos al Sistema

RG-12. Administrar los accesos al sistema.  ·  7 historias  ·  26 pts + HU-48 sin estimar  ·  Media

| HU | Título | RD | Pts | Sprint | Actor |
|---|---|---|---|---|---|
| HU-27 | Autenticar a un usuario según su rol | RD-12.1 | 8 | 1 | Responsable de Eventos |
| HU-28 | Registrar un usuario | RD-12.2 | 3 | 4 | Gerente General |
| HU-29 | Consultar usuarios | RD-12.3 | 2 | 4 | Gerente General |
| HU-30 | Modificar un usuario | RD-12.5 | 3 | 5 | Gerente General |
| HU-31 | Dar de baja un usuario | RD-12.4 | 2 | 5 | Gerente General |
| HU-48 | Registrarse como cliente en el canal público | RD-02.1 | a estimar | a definir | Cliente |
| HU-56 | Restringir el panel interno según el rol | RD-12.8 | 8 | 5 | Gerente General |

**HU-28 a HU-31** (alcance actualizado el 05/11/2026). Se gestionan desde la sección **Personal**
de Configuración de negocio, que usan solo el GG y el ADM. Listan solo al personal; registrar
incluye la contraseña inicial, que carga el GG o el ADM; un usuario tiene un solo rol; el GG asigna
GG, RE y RF y el ADM cualquiera; siempre queda al menos un GG y un ADM activos; el GG no toca a un
ADM ni se quitan el rol entre sí. Dar de baja es **baja lógica** (activo / inactivo, reactivable),
que cambia el modelo de `Usuario`.

**HU-56.** Cada rol ve en Configuración de negocio solo lo suyo: el RE, Salones y Servicios y
precios; el RF, lo mismo más Medios de pago; el GG, todo menos el contenido de la landing (solo sus
fotos); el ADM, todo. Fuera de la configuración los cuatro ven todo el panel, y la auditoría la ven
el GG y el ADM. La API rechaza con `403` lo que el rol no puede hacer. Reemplaza la decisión
provisoria del PO del 06/10/2026.

**HU-48.** Desde la landing, el cliente se registra con nombre, apellido, correo, contraseña y teléfono (autorregistro abierto, sin aprobación) y después inicia sesión. Se crean `Usuario` con rol `CLIENTE` y su `Cliente`. Correo duplicado se rechaza. Con sesión ve precios; sin sesión, la landing nunca los muestra. `dominio.md` lo planifica para el Sprint 2.

**Pendiente de HU propia** (mencionadas en el Story Map de Seguimiento del Proyecto, sin HU/RD/puntos en la Definición del Producto): *Cerrar sesión*, *Cambiar contraseña*. La Definición del Producto sugiere que podrían estar ya cubiertas por el criterio 5 de HU-27 (cierre de sesión) y el criterio 3 de HU-30 (restablecer contraseña) — a confirmar con el equipo.

## Distribución por sprint

| Sprint | Historias | Pts |
|---|---|---|
| 1 | HU-01 · HU-09 · HU-14 · HU-15 · HU-27 · HU-32 · HU-46\* · HU-47\* | 53\* |
| 2 | HU-04 · HU-10 · HU-11 · HU-12 · HU-13 · HU-17 · HU-40 | 48 |
| 3 | HU-05 · HU-06 · HU-07 · HU-45 · HU-19 · HU-44 · HU-36 · HU-37 · HU-41 | 36 |
| 4 | HU-02 · HU-03 · HU-16 · HU-20 · HU-28 · HU-29 · HU-33 · HU-38 · HU-53 | 28 + HU-53 |
| 5 | HU-24 · HU-25 · HU-30 · HU-31 · HU-54 · HU-55 · HU-56 · HU-50 | 36 + HU-50 |
| 6 | HU-21 · HU-23\*\* · HU-34 · HU-35 · HU-39 · HU-48 · HU-51 | 33 + HU-48 y HU-51 |
| sin sprint | HU-18 · HU-43 · HU-49 · HU-52 | 11 + HU-49 y HU-52 |

\*\* HU-23 no se construyó (`S-05`). HU-18, HU-43 y HU-49 están cubiertas por lo construido, pero quedaron fuera
del compromiso de los sprints; HU-52 se resolvió después del cierre (23/12/2026).

Los puntos son los del backlog general (con HU-46 y HU-47 marcadas \*, ver nota de EPIC-10). Cada Sprint Planning re-estima según el alcance real: el Sprint 1 se cerró en 8 historias y 31 puntos tras re-estimar HU-27, HU-32, HU-01 y HU-09 a la baja (ver el documento de Sprint 1, que usa numeración local HU-01 a HU-08 para este subconjunto).

## Historias consolidadas

Dos historias de la versión anterior del backlog no figuran por separado; su alcance está
cubierto como criterios de aceptación:

- **HU-26** Consultar el registro de auditoría → criterio 5 de HU-25.
- **HU-42** Confirmar la reserva mediante el registro de la seña → criterio 4 de HU-15 y criterio 3 de HU-40.

Los códigos HU-26 y HU-42 no se reasignan. Por el mismo motivo, HU-46 y HU-47 (EPIC-10) continúan la numeración existente en lugar de insertarse en un rango intermedio.

Además de estas dos, hay 4 títulos que aparecen en el Story Map de Seguimiento del Proyecto sin HU propia en la Definición del Producto (ver notas de EPIC-06 y EPIC-12 más arriba); a diferencia de HU-26/HU-42, esa consolidación no está documentada explícitamente en ningún lado — es una observación de esta corrección, pendiente de que el equipo la confirme.

## Correspondencia con el Seguimiento y la Definición del Producto

Las dos numeraciones de historias conviven. **El Seguimiento del Proyecto y la Definición del Producto** (los documentos entregados a la cátedra, v0.8 y v0.9 del 09/12/2026) numeran HU-01 a HU-56 **por sprint**, en el orden en que se abordaron. **Este archivo, el código y los pull requests** usan el código del backlog general. La tabla las une; las columnas Epic, RD y puntos son las de la Definición del Producto.

| Seguimiento | Historia | Epic | RD | Código de este archivo | Pts backlog | SP del sprint | Sprint |
|---|---|---|---|---|---|---|---|
| HU-01 | Iniciar sesión según su rol | EPIC-12 | RD-12.1 | HU-27 | 8 | 5 | 1 |
| HU-02 | Registrar servicio | EPIC-04 | RD-04.1 | HU-32 | 5 | 3 | 1 |
| HU-03 | Consultar salones y su capacidad | EPIC-01 | RD-01.2 | HU-01 | 3 | 2 | 1 |
| HU-04 | Registrar evento en consulta enviada por el propio cliente | EPIC-05 | RD-05.2 | HU-14 | 5 | 5 | 1 |
| HU-05 | Generar presupuesto estimado | EPIC-03 | RD-03.1 | HU-09 | 13 | 5 | 1 |
| HU-06 | Registrar confirmación de evento por el personal | EPIC-05 | RD-05.1 | HU-15 | 13 | 5 | 1 |
| HU-07 | Visualizar información de salones en landing page | EPIC-10 | RD-10.1 | HU-46 | 3 | 3 | 1 |
| HU-08 | Registrar información de salones en landing page | EPIC-10 | RD-10.2 | HU-47 | 3 | 3 | 1 |
| HU-09 | Registrarse como cliente en la aplicación | EPIC-02 | RD-02.1 | HU-48 | 8 | 8 | 2 |
| HU-10 | Consultar listado de presupuestos | EPIC-03 | RD-03.2 | HU-10 | 3 | 3 | 2 |
| HU-11 | Consultar detalle de un presupuesto | EPIC-03 | RD-03.4 | HU-11 | 3 | 3 | 2 |
| HU-12 | Modificar presupuesto | EPIC-03 | RD-03.3 | HU-12 | 8 | 5 | 2 |
| HU-13 | Registrar presupuesto confirmado | EPIC-03 | RD-03.5 | HU-13 | 5 | 3 | 2 |
| HU-14 | Registrar pago de un evento | EPIC-06 | RD-06.1 | HU-40 | 13 | 5 | 2 |
| HU-15 | Consultar calendario de eventos | EPIC-05 | RD-05.5 | HU-17 | 13 | 5 | 2 |
| HU-16 | Consultar clientes | EPIC-02 | RD-02.4 | HU-05 | 3 | 3 | 3 |
| HU-17 | Modificar datos de cliente | EPIC-02 | RD-02.2 | HU-06 | 2 | 2 | 3 |
| HU-18 | Consultar historial de eventos de un cliente | EPIC-02 | RD-02.3 | HU-07 | 5 | 5 | 3 |
| HU-19 | Registrar medio de pago | EPIC-09 | RD-09.1 | HU-36 | 2 | 2 | 3 |
| HU-20 | Consultar medios de pago | EPIC-09 | RD-09.4 | HU-37 | 1 | 1 | 3 |
| HU-21 | Consultar el estado de cuenta de un evento | EPIC-06 | RD-06.2 | HU-41 | 8 | 8 | 3 |
| HU-22 | Registrar presupuesto cancelado | EPIC-03 | RD-03.6 | HU-45 | 2 | 2 | 3 |
| HU-23 | Registrar evento cancelado | EPIC-05 | RD-05.7 | HU-44 | 5 | 5 | 3 |
| HU-24 | Reutilizar configuración de un evento anterior | EPIC-05 | RD-05.4 | HU-19 | 8 | 8 | 3 |
| HU-25 | Registrar distribuciones posibles de un salón | EPIC-01 | RD-01.1 | HU-02 | 5 | 5 | 4 |
| HU-26 | Modificar información de un salón | EPIC-01 | RD-01.3 | HU-03 | 3 | 3 | 4 |
| HU-27 | Modificar datos de un evento | EPIC-05 | RD-05.3 | HU-16 | 5 | 5 | 4 |
| HU-28 | Registrar evento cobrado | EPIC-05 | RD-05.6 | HU-20 | 5 | 5 | 4 |
| HU-29 | Generar y emitir comanda | EPIC-05 | RD-11.2 | — (S-07) | 2 | 2 | 4 |
| HU-30 | Registrar usuario | EPIC-12 | RD-12.2 | HU-28 | 3 | 3 | 4 |
| HU-31 | Consultar usuario | EPIC-12 | RD-12.3 | HU-29 | 2 | 2 | 4 |
| HU-32 | Modificar servicio | EPIC-04 | RD-04.2 | HU-33 | 3 | 3 | 4 |
| HU-33 | Modificar medio de pago | EPIC-09 | RD-09.2 | HU-38 | 2 | 2 | 4 |
| HU-34 | Consultar pagos de un evento | EPIC-06 | — | — | 2 | 2 | 4 |
| HU-35 | Anular pago de un evento | EPIC-06 | — | — | 2 | 2 | 4 |
| HU-37 | Registrar usuario, fecha y detalle de cada modificación | EPIC-08 | RD-08.1 | HU-25 | 8 | 8 | 5 |
| HU-38 | Recalcular el presupuesto automáticamente | EPIC-03 | RD-03.9 | HU-54 | 5 | 5 | 5 |
| HU-39 | Cobrar la seña de un presupuesto vencido | EPIC-03 | RD-03.10 | HU-55 | 5 | 5 | 5 |
| HU-40 | Modificar usuario | EPIC-12 | RD-12.5 | HU-30 | 3 | 3 | 5 |
| HU-41 | Dar de baja usuario | EPIC-12 | RD-12.4 | HU-31 | 2 | 2 | 5 |
| HU-42 | Avisar por WhatsApp la recepción de la consulta y descargar su resumen en PDF | EPIC-07 | RD-07.2 | HU-24 | 5 | 5 | 5 |
| HU-43 | Enviar correo de confirmación de consulta | EPIC-07 | RD-07.3 | — | 3 | 3 | 5 |
| HU-44 | Restringir el panel interno según el rol | EPIC-12 | RD-12.8 | HU-56 | 8 | 8 | 5 |
| HU-45 | Reservar un evento de varios días | EPIC-05 | RD-05.8 | HU-50 | 5 | 8 | 5 |
| HU-46 | Cerrar sesión | EPIC-12 | RD-12.6 | — | 2 | 2 | 5 |
| HU-47 | Cambiar contraseña | EPIC-12 | RD-12.7 | — | 3 | 3 | 5 |
| HU-48 | Ver el estado de conexión del personal | EPIC-12 | RD-12.9 | — | 3 | 3 | 5 |
| HU-49 | Dar de baja un servicio | EPIC-04 | RD-04.4 | HU-35 | 2 | 2 | 6 |
| HU-50 | Dar de baja un medio de pago | EPIC-09 | RD-09.3 | HU-39 | 2 | 2 | 6 |
| HU-51 | Generar el reporte de ingresos | EPIC-11 | RD-11.1 | HU-21 | 8 | 8 | 6 |
| HU-52 | Configurar el incremento de precios | EPIC-04 | RD-04.3 | HU-34 | 13 | 13 | 6 |
| HU-53 | Registrar una consulta manual del personal | EPIC-03 | — | HU-48 (A1) | 5 | 5 | 6 |
| HU-54 | Verificar el celular del cliente | EPIC-02 | RD-02.1 | HU-48 (A2, A3) | 5 | 5 | 6 |
| HU-55 | Agregar servicios propios a un evento | EPIC-03 | — | HU-51 | 3 | 3 | 6 |
| HU-56 | Enviar notificación de vencimiento de pago | EPIC-07 | RD-07.1 | HU-23 | 8 | 8 | 6, no completada (`S-05`) |
| ~~HU-36~~ | ~~Generar y emitir un recibo como comprobante válido de pago~~ | EPIC-06 | RD-06.3 | — | — | — | Eliminada (PO, 06/11/2026) |

- **Sin código del Seguimiento:** HU-18 (reasignar un evento a otro salón; cubierta por el cambio de salón del evento confirmado), HU-43 (emitir el presupuesto confirmado), HU-49 (armar el presupuesto en el canal público), HU-52 (excedente de un evento cobrado, resuelta después del cierre) y HU-53 (todo presupuesto con IVA). La Definición las lista como historias candidatas del Epic 3 sin numerarlas. HU-22 (reporte de servicios contratados) se eliminó el 30/11/2026.
- **Prioridad:** la Definición marca todas las historias como *Must have*, salvo «Ver el estado de conexión del personal» (Seguimiento HU-48), que es *Should have*. La prioridad de cada Epic (Alta, Media o Baja) es la de la tabla de Epics del Seguimiento.
- **RD de la comanda:** el Seguimiento HU-29 (Generar y emitir comanda) figura en el Epic 5 con el RD-11.2 en la Definición, que en el Plan de Proyecto es el reporte de servicio contratado.
