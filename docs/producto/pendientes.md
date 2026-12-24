# Pendientes de definición

Definiciones ausentes o contradictorias entre los documentos de origen. **El agente no las
resuelve por su cuenta**: si una tarea depende de alguno de estos puntos, parar y preguntar.

El Product Owner los valida con el cliente antes del sprint en que se aborda la historia afectada.

## Abiertos

| ID | Tema | Situación | Bloquea |
|---|---|---|---|
| S-05 | Vencimiento del saldo | RD-07.1 exige alertar el próximo vencimiento, pero no está definida la fecha de vencimiento del saldo de un evento. **El Sprint 6 cerró sin definirla** y HU-23 quedó sin construir. | HU-23 (S6, no completada) |
| S-09 | Recargos combinables | RN-11 define continuo (+20%) y en mesa (+30%) por servicio, pero no se aclaró si un mismo servicio puede llevar **las dos** modalidades a la vez. Modelar la modalidad como un valor único por línea (normal / continuo / mesa) hasta que se confirme. La modalidad se construye en el Sprint 3 con ese criterio (PO, 16/10/2026). | HU-49, HU-24 (S3) |
| S-12 | Precios de audiovisual y pantallas LED | Las pantallas LED del Auditorio no tienen precio fijo. El Responsable de Eventos va a pedirle al proveedor precios fijos por 6 meses. Mientras tanto se cargan como servicio tercerizado "a cotizar" (ver `dominio.md`). | Seeds, HU-49 |
| S-14 | Plantilla del evento social | Los eventos sociales son muy personalizables y el Responsable de Eventos todavía no pasó la plantilla con los datos que suele tomar (ADR 0008). Mientras tanto, el detalle de una consulta social muestra ese bloque vacío y no se guarda ningún dato propio del evento social. Lo que no está en el catálogo se carga como **servicio propio del evento**, con su observación por línea (`dominio.md`, reunión 05/11/2026, HU-51), que reemplaza a la caja de texto única. | Detalle de la consulta social (PO, 07/10/2026) |

## Resueltos

| ID | Tema | Resolución | Fuente |
|---|---|---|---|
| S-13 | Verificación del celular del cliente | **Bird Verify**, con código por WhatsApp y SMS como respaldo. Se pide al iniciar sesión, una vez por número, y sin verificar el cliente no puede hacer nada en la web. `Cliente.celularVerificadoEn` vuelve a `null` si cambia el celular. Ver ADR 0015 y «Verificación del celular» en `dominio.md`. Bird Verify se da por contratado y activo (PO, 08/12/2026). | PO, 29/11/2026 (Sprint 6, A3); 08/12/2026 |
| S-16 | Hora de inicio estimada por día (HU-50) | **Se guarda por día.** `EventoDia` suma `horaInicioEstimada` y `horaFinEstimada` (migración `20261115120000_evento_dia_horario_estimado`): en el cotizador corporativo el cliente carga el horario de cada día y la jornada sale de ese horario. El horario real sigue siendo `inicio` y `fin`, que se cargan al agendar; cada día se precarga con el que pidió el cliente. En la consulta social la hora estimada sigue siendo una para todos los días (PO, 12/11/2026). Ver ADR 0014. | PO, 15/11/2026 (PR #150) |
| S-01 | Reintegro parcial | **No se reintegra.** Lo pagado por encima de la seña, o por encima del total si el presupuesto baja, no se devuelve ni queda como crédito; concuerda con la cláusula g) de las condiciones de contratación. Ver «Saldo» y RN-06 en `dominio.md`. | Reunión con el cliente, 05/11/2026 (PO, 06/11/2026) |
| S-15 | Correo de un cliente con cuenta | El personal edita nombre, apellido y teléfono de cualquier cliente, pero **el correo solo de los clientes sin cuenta**: el de un cliente con cuenta es su usuario para iniciar sesión y lo cambia él. Ver «Datos de contacto del cliente» en `dominio.md`. | PO, 16/10/2026 |
| S-08 | Base de la seña y de los pagos | **Depende de si el cliente requiere factura.** El Responsable de Eventos lo marca en el presupuesto al recibirlo. Con factura, el 20% de la seña se calcula sobre el **total con IVA**; sin factura, sobre el **subtotal sin IVA**. El saldo y el umbral del 100% se miden contra esa misma base. Ver RN-01. **Cambió el 05/11/2026:** por ahora todo presupuesto nuevo requiere factura (base = total con IVA) y los anteriores conservan su marca (HU-53, construida al cierre del Sprint 4). | PO, 05/10/2026; reunión con el cliente, 05/11/2026 |
| S-11 | Envío de correos | Resend, por su API HTTP (ADR 0006). **Con el dominio propio verificado en Resend y `CORREO_REMITENTE` cargado**, los correos (confirmación de la consulta y restablecimiento de contraseña) llegan a cualquier dirección. Era A4 y A6 del Sprint 6; el servicio se da por contratado y el dominio por verificado (PO, 08/12/2026). | Equipo, 04/10/2026; PO, 08/12/2026 |
| S-02 | Alta de clientes en el canal público | Autorregistro abierto con nombre, apellido, correo, contraseña y teléfono. Sin aprobación previa. Validación de correo: no se pidió. | Entrevista 24/09 |
| S-03 | Inactividad de un cliente | **No hay baja por inactividad.** HU-08 del backlog global se elimina. | Entrevista 24/09 |
| S-04 | Tipos de evento | Social y corporativo (antes "empresarial"). El social se clasifica en cumpleaños, casamiento, fiesta de 15, bautismo, fiesta empresarial u otro; no pasa por el cotizador (ADR 0008). | Refinamiento; PO, 07/10/2026 |
| S-06 | IVA | Los precios del tarifario son **sin IVA**. Se guardan sin IVA y se muestran subtotal, IVA 21% y total (RN-05). | Entrevista 24/09 |
| S-07 | Comandas y proveedores | **Partido en dos.** La **comanda de cocina** entra en alcance: es la información que el sistema ya tiene (fecha, salón, armado, horario, personas y servicios con su hora), formateada sin precios para imprimir y pegar en la cocina. No agrega complejidad, es otro manejo de los mismos datos. Lo que sigue **fuera de alcance** es lo que motivó el pendiente original: integrarse con el sistema de cocina o con los de los proveedores. | Equipo, 09/10/2026 |
| — | Capacidades de los salones | Están en el tarifario vigente. Ver `../negocio/tarifario-2026.md`. | Tarifario |
| — | Vigencia del presupuesto | **10 días** (no 30). Vencido, pasa a `Expirado` con aviso; no se da de baja solo (RN-08). Es una regla para el cliente: en el panel no bloquea nada (reunión 05/11/2026). | Entrevista 24/09; reunión 05/11 |
| — | Plazo de la seña | ~~Dentro de la vigencia de 10 días.~~ **Se cobra aunque el presupuesto esté vencido** (reunión 05/11/2026, HU-55). **No hay cancelación automática** del evento (RN-06). | Entrevista 24/09; reunión 05/11 |
| — | Plazo de cancelación | 48 horas **hábiles**, sin fines de semana, feriados nacionales ni días puente (RN-07; feriados de ArgentinaDatos). Fuera de plazo no se bloquea: la web advierte al Responsable de Eventos y él decide (equipo, 11/12). Falta definir si los feriados provinciales de Córdoba tampoco cuentan. | Entrevista 24/09; equipo 09/12 |
| — | Cambios de asistentes | El cliente no modifica nada a menos de 7 días del evento; el Responsable de Eventos sí, siempre (RN-09). | Entrevista 24/09 |
| — | Media jornada | Hasta 4 horas **inclusive**. | Entrevista 24/09 |
| — | Audiovisual | Tercerizado, con precio, seleccionable y suma al total. Sin incremento mensual; lo actualiza el Responsable de Eventos. | Entrevista 24/09 |
| — | Incremento de precios | Porcentaje mensual editable por el Responsable de Eventos, más aumentos puntuales globales o por servicio (RN-10). Proyección a fecha futura compuesta (RN-13). Desde la reunión del 05/11: tramos consecutivos con fechas y porcentaje propio por servicio, que reemplaza al general (HU-34 del backlog). | Entrevista 24/09; reunión 05/11 |
| — | Envío por WhatsApp | Solo un botón `wa.me` con mensaje prearmado de aviso de recepción. El resumen se descarga en PDF y lo envía el Responsable de Eventos a mano. | Entrevista 24/09 |
| — | Conflicto entre consultas | El que seña primero se queda con el salón; las demás consultas quedan marcadas en conflicto para gestión manual (RN-12). | Entrevista 24/09 |
| — | Login del cliente | Se implementa en el Sprint 2. El Sprint 1 fue sin autenticación. | Sprint 1 |
| S-10 | Día de aplicación del incremento mensual | El cliente había dicho que el porcentaje impacta «cada 31, mes a mes». Se aplicaba el primer día de cada mes; **desde el 23/12/2026 (Franco) entra el día que empieza cada tramo y ese mismo día de cada mes**, las mismas fechas que usa RN-13 para proyectar. Ver RN-10. | Equipo y entrevista con el Responsable de Eventos |
