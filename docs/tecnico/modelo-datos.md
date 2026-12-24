# Modelo de datos

Entidades y enums del sistema. **Los valores de los enums son los de la máquina de estados
aprobada** (ver `../producto/dominio.md`): no inventar sinónimos ni traducirlos.

Este archivo describe el modelo acordado. El `schema.prisma` es su implementación y se mergea a
main el primer día de cada sprint, antes de que nadie escriba un endpoint.

## Enums

```prisma
enum EstadoEvento {
  EnConsulta
  Reservado
  Cobrado
  Cancelado
}

enum EstadoPresupuesto {
  Estimado
  Confirmado
  Cancelado
  Expirado
}

enum Rol {
  RESPONSABLE_EVENTOS
  RESPONSABLE_FINANZAS
  GERENTE_GENERAL
  ADMINISTRADOR_SISTEMA // contenido público de la landing (ADR 0004)
  CLIENTE               // definido desde el Sprint 1, se activa en el Sprint 2
}

// Recargo opcional por servicio (RN-11). Valor único por línea hasta resolver S-09.
enum ModalidadServicio {
  Normal     // sin recargo
  Continuo   // +20% sobre el precio base por persona
  EnMesa     // +30% sobre el precio base por persona
}

// Social o corporativo (ADR 0008). Antes "Empresarial".
enum TipoEvento {
  Social
  Corporativo
}

enum TipoEventoSocial {
  Cumpleanos
  Casamiento
  FiestaDeQuince
  Bautismo
  FiestaCorporativa
  Otro        // con su descripción en Evento.tipoSocialDetalle
}

// En minúscula para coincidir con esquemaTipoJornada de packages/shared.
enum TipoJornada {
  completa    // más de 4 horas
  media       // hasta 4 horas inclusive
}
```

`Reservado` se muestra como "Confirmado" en pantallas y comunicaciones al cliente (ver
`dominio.md`), pero el valor del enum no cambia.

## Entidades

| Entidad | Notas |
|---|---|
| `Usuario` | Credenciales: email único, hash de contraseña, rol. **Separada de `Cliente`.** `activo` (default `true`): baja lógica del personal (HU-31 del backlog); un inactivo no inicia sesión y la baja sube `versionSesion`, así se cierran sus sesiones. `versionSesion` (default 0): viaja en el JWT y la API la compara en cada request; cerrar sesión o restablecer la contraseña la incrementa e invalida todos los tokens emitidos antes. `ultimaActividad` (fecha y hora, nullable): la última vez que un usuario del personal hizo algo en el panel; la anota la API en cada pedido, a lo sumo una vez por minuto, con SQL directo para no tocar `actualizadoEn` ni la auditoría, y se borra al cerrar sesión, dar de baja o cambiarle la contraseña a otro. Sirve para el estado de conexión de Personal. |
| `Cliente` | Datos comerciales: nombre, apellido (nullable, para razón social), teléfono, correo. Relación 1-1 opcional con `Usuario`. **No hay baja por inactividad**: `activo` no lo cambia ninguna tarea programada. En el autorregistro se crean juntos el `Usuario` (rol `CLIENTE`) y su `Cliente`. `etiquetaId` (nullable, `onDelete: SetNull`): la `Etiqueta` interna del cliente, solo para el personal (`dominio.md`). `celularVerificadoEn` (fecha y hora, nullable): cuándo el cliente verificó su celular con el código de Bird Verify (ADR 0015, migración `20261129120000_cliente_celular_verificado`); vuelve a `null` cada vez que cambia `telefono`. |
| `Etiqueta` | Nombre (`@unique`) que el personal le pone a un cliente, típicamente la empresa en cuyo nombre reserva. Lista reutilizable: uno a muchos con `Cliente`. La unicidad sin distinguir mayúsculas la controla el servicio; la base solo tiene el índice exacto. |
| `Salon` | Nombre, capacidad máxima, superficie, precio de referencia jornada completa y media jornada. Contenido de la landing (HU-08): `visibleEnLanding` (booleano, default `true`) y `fotoUrl` (nullable): la URL de la foto en Cloudinary, que se sube desde el panel; la base guarda solo la URL, nunca la imagen (ADR 0009). Un salón no visible sigue disponible para uso interno. |
| `Distribucion` | Pertenece a un salón. Nombre único por salón, capacidad ≤ capacidad del salón. `activo` (baja lógica, HU-25 del Sprint 4): dada de baja no se ofrece al presupuestar ni al agendar, y los eventos que ya la tienen la conservan. |
| `FormatoArmado` | Los cinco formatos de armado que muestra la landing (Auditorio, Escuela, Imperial, Montaje en U, Banquete), con `orden` y `fotoUrl`. Son fijos: los carga la migración que crea la tabla y no se relacionan con las `Distribucion` de cada salón. Solo se les cambia la foto, desde Landing y fotos (GG y ADM). |
| `Servicio` | Nombre único, descripción, unidad de medida, precio sin IVA, si se cobra por persona, si es tercerizado, activo. `precio` **nullable**: `null` significa "a cotizar" (solo tercerizados). `tercerizado` = lo provee un tercero: **entra en el total** del presupuesto pero **no recibe el incremento mensual**. `admiteModalidad` (booleano, default `false`; `true` en los coffee breaks): habilita elegir continuo o en mesa (RN-11). Las variantes del Sprint 1 con el recargo incluido («Coffee X — continuo en salón», «— en mesas con mozo») quedaron dadas de baja por la migración `modalidad_y_configuracion_precios`, que convirtió sus líneas al coffee base con su modalidad (ADR 0012). Contenido de la landing: `categoria` (nullable) y `fotoUrl` (nullable, URL de Cloudinary como en `Salon`). `porcentajeIncremento` (Decimal(5,2), nullable; HU-34): su porcentaje de incremento mensual propio, que **reemplaza** al general de los tramos (no se suman); null usa el general. Un tercerizado no se proyecta, lo tenga o no. Al cambiarlo se recalculan los `Estimado` de eventos `EnConsulta` (HU-54). |
| `Solicitud` | Consulta confirmada por el cliente en el canal público. `clienteId` nullable (las del Sprint 1 no tienen cliente; desde el Sprint 2 siempre lo tienen). Guarda los datos de contacto, fecha, horario (`inicio`/`fin`, nullable), cantidad de personas, `salonId` y `distribucionId` (nullable) y el subtotal estimado sin IVA que vio el cliente. Puede descartarse: `descartada` (booleano) y `eventoId` (nullable, 1-1) con el evento `EnConsulta` en que se convirtió. |
| `LineaSolicitud` | Lo que eligió el cliente, con la misma forma que `LineaPresupuesto` (servicio, cantidad, modalidad, precio unitario mostrado). Al convertir la solicitud en evento, estas líneas se copian al presupuesto `Estimado`. |
| `Evento` | Cliente, fecha, horario desde/hasta (`inicio`/`fin`), cantidad de personas, estado, modalidad salón-restaurante. Tipo de evento (ADR 0008): `tipo` (`TipoEvento`, default `Corporativo`), `tipoSocial` (`TipoEventoSocial`, solo en los sociales) y `tipoSocialDetalle` (texto, solo con `Otro`). `tipoJornada` (`TipoJornada`, nullable): la que eligió el cliente; en los eventos anteriores es `null` y la jornada sale de la línea del salón. `horaInicioEstimada` (texto `HH:mm`, nullable): solo de referencia, el horario real lo carga agendar (ADR 0007). Desde S-16 el horario estimado de un evento corporativo es de cada día (`EventoDia`); el evento guarda el del primer día, para lo que todavía lo lee del evento. `horaFinEstimada` (texto `HH:mm`, nullable): la misma referencia para el fin; la carga el cliente en la consulta de un evento social, que no tiene salón ni precio, y una hora menor que la de inicio es del día siguiente. `comentariosCliente` (texto, nullable, hasta 1000 caracteres): lo que el cliente escribió al mandar la consulta social (migración `20261115150000_evento_comentarios_cliente`); el personal lo ve y no lo edita. Los salones y sus distribuciones están en `EventoSalon` (ADR 0011): una consulta social llega sin salón, y fuera de `EnConsulta` y `Cancelado` el evento tiene que tener al menos uno; la distribución y el horario pueden completarse después (ver restricciones). Ya agendado, la jornada (media / completa) se deriva del horario: ≤ 4 h es media. `observacionesComanda` (texto, nullable, hasta 2000 caracteres): las notas al pie de la comanda de cocina (menús especiales, alergias, a quién buscar en el salón). Las escribe el personal desde la comanda, salen solo en esa hoja y el cliente nunca las ve. `observaciones` (texto, nullable): **sin uso desde HU-50**, las observaciones pasaron a cada día (`EventoDia.observaciones`); la columna se conserva hasta una migración posterior. |
| `Presupuesto` | Pertenece a un evento. Estado, `emitidoEn`, `venceEn` (= emisión + 10 días, RN-08; `null` mientras el presupuesto de una consulta social está sin armar, sin líneas: arranca cuando se guarda la primera, ADR 0008), `subtotal` sin IVA, `requiereFactura` (booleano, default `false`): si el evento se factura, la base de cobro de RN-01 incluye el IVA y la seña del 20% se calcula sobre ese total. Desde HU-53 la aplicación crea todo presupuesto nuevo con `true` (el default de la columna no cambió) y la marca ya no se modifica. `ocultoEn` (fecha, `null` por defecto): cuándo se sacó del listado de consultas un presupuesto `Cancelado` con el tacho; no lo borra, sigue en su detalle, en el evento, en el historial del cliente y en la cuenta (HU-22, migración `20261017000210_presupuesto_oculto_en`). `cambioTrasEnvioEn` (fecha, `null` por defecto): cuándo un recálculo automático (precio de lista, porcentaje o tramos) cambió el total después de mandar el PDF (`envioFormalEn`); la consulta avisa que hay que reenviarlo y se borra al volver a mandarlo (Franco, 01/12/2026, migración `20261201030718_cambio_tras_envio`). Desde el 10/12/2026 la pone el recálculo que elige el Responsable de Eventos. `preciosDesactualizadosEn` (fecha, `null` por defecto): cuándo un cambio del catálogo dejó al presupuesto con los precios anteriores; la consulta lo avisa hasta que el Responsable de Eventos recalcula o los mantiene. `recalculoDescartado` (texto de 64, `null` por defecto): la firma sha-256 del recálculo que decidió no aplicar, para no volver a avisar el mismo cambio (Franco, 10/12/2026, migración `20261210130000_precios_desactualizados`). IVA y total **no se guardan**: se calculan al mostrar (RN-05). **Cada evento tiene un solo presupuesto** (decisión del PO, 06/10/2026): la aplicación lo crea junto con el evento y recalcular o modificar editan ese mismo presupuesto. En el modelo la relación sigue siendo de uno a muchos. |
| `LineaPresupuesto` | Servicio, descripción, cantidad, `modalidad` (`ModalidadServicio`, default `Normal`), `precioBase` (precio base congelado, nullable: `null` en el salón y en los adicionales), `precioUnitario` (congelado, base + recargo), subtotal. Un mismo servicio puede ir en más de una línea si cada una tiene otra modalidad (ADR 0012). `aCotizar` (booleano): la línea no tiene importe y no suma. El precio del salón va como una línea más, con servicio `null`, y es siempre la **primera** línea del presupuesto. Las demás líneas con servicio `null` son adicionales que el personal escribió a mano, con su descripción y su precio (HU-12). `horaEstimada` (texto `HH:mm`, nullable): a qué hora del evento se espera ese servicio, igual formato que `Evento.horaInicioEstimada`. La llevan los servicios y los adicionales, nunca la línea del salón. Tiene que caer dentro del horario **de su día** (`422`): la API lo controla contra el horario que trae el pedido o, si no trae, contra el guardado, día por día en un evento de varios días; sin horario en el día no hay contra qué validarla. **Desde HU-50, cada línea pertenece a un día del evento (`diaId`, obligatorio, `ON DELETE RESTRICT`):** el salón de ese día, o un servicio o un adicional de ese día. En un evento de un solo día es siempre el mismo. `observacion` (texto hasta 300, nullable; HU-51): la observación de un servicio propio del evento (un adicional escrito a mano), sin importes; `null` en el resto de las líneas. Se conserva al recalcular y al reutilizar la configuración del evento. |
| `EventoDia` | Un día de un evento (HU-50, ADR 0014): `fecha`, `inicio` y `fin` (nullables mientras el evento está `EnConsulta`), `tipoJornada` y `cantidadPersonas`; `horaInicioEstimada` y `horaFinEstimada` (texto `HH:mm`, nullables): el horario que pidió el cliente para ese día en el cotizador, solo de referencia (S-16, migración `20261115120000_evento_dia_horario_estimado`); el horario real sigue en `inicio` y `fin`, que se cargan al agendar o al guardar el día desde el panel. Además, `observaciones` (texto, nullable, hasta 2000 caracteres): las observaciones internas de ese día (pedidos del cliente, acuerdos, avisos al equipo). Las escribe el personal desde el detalle del evento, en cualquier estado salvo `Cancelado`; no salen en el presupuesto ni en la comanda y el cliente nunca las ve. La migración `20261113150000_observaciones_por_dia` pasó las que cada evento ya tenía a su primer día. Un evento tiene de **1 a 32 días consecutivos**; todos los de hoy tienen uno solo. Única por `(eventoId, fecha)`. Los días consecutivos, el tope y el horario y salón de cada día de un evento reservado los garantiza la base (ver "No solapamiento"). **`Evento.fecha`, `fechaFin`, `inicio`, `fin`, `cantidadPersonas` y `tipoJornada` son el resumen de los días**: primer día, último día, inicio del primero, fin del último, máximo de personas y jornada del primero. Los escribe un trigger a partir de los días y **la aplicación no puede escribirlos**: una guarda lo rechaza. |
| `EventoSalon` | Los salones que ocupa un evento **en cada día**, uno por renglón y por día (clave `(diaId, salonId)`), con su `distribucionId` (una distribución pertenece a un salón, no al evento) o, si el armado no está entre los del salón, «Otro»: `distribucionOtra` (texto de hasta 40 caracteres) con `distribucionId` en null; las dos juntas no (CHECK `evento_salon_una_distribucion`; Franco, 10/12/2026). **Un evento puede usar varios salones a la vez** (equipo, 09/10/2026) y, desde HU-50, distintos en cada día. Lleva copia de `inicio` y `fin` **del día** y de `estado` del evento, y `eventoId` sale del día; todo eso lo mantienen triggers y **no la aplicación**: la restricción de exclusión de RN-12 necesita el salón y el rango horario en la misma fila (ver "No solapamiento" y ADRs 0011 y 0014). |
| `TramoIncremento` | HU-34 / RN-10: el porcentaje general de incremento mensual, en tramos consecutivos. `desde` y `hasta` (`@db.Date`; `hasta` null en el último, que no termina) y `porcentaje` (Decimal(5,2), 0 a 100). La migración `incremento_por_tramos` impide que dos tramos se pisen (`EXCLUDE USING gist` sobre `daterange`) y que el fin sea anterior al inicio (CHECK), y crea el primero con el porcentaje que tenía `ConfiguracionPrecios`, desde el día de la migración. Que sean consecutivos (cada uno empieza el día siguiente al fin del anterior) lo controla la API, que reemplaza la lista entera en una transacción. La proyección de RN-13 aplica el aumento el día 1 de cada mes con el tramo vigente ese día. |
| `IncrementoAplicado` | RN-10 (S-10): los aumentos que ya se aplicaron al tarifario, uno por fila. `mes` (`@db.Date`, clave primaria) guarda la **fecha del aumento** (hasta el 23/12/2026 era siempre el día 1, por eso el nombre) y `aplicadoEn`. El trabajo que sube los precios anota la fecha en la misma transacción; la clave impide aplicarlo dos veces. Sin filas, la primera ejecución aplica los del mes en curso. Migración `incremento_aplicado` (Franco, 01/12/2026). |
| `ConfiguracionPrecios` | Fila única (`id` 1). **Desde HU-34 no se usa**: el porcentaje general está en `TramoIncremento`. Se conserva para no borrar datos en la misma migración. Los cambios de tramos se auditan con esta entidad (`ConfiguracionPrecios` #1, campo `tramos`), que ya era un cambio sensible. |
| `AjustePrecio` | Historial de aumentos: fecha, porcentaje, alcance (`Global` o un `servicioId`), si fue automático o manual, usuario. Sirve para auditar y para explicar por qué cambió un precio. |
| `Pago` | Evento, fecha, monto, medio de pago, observación (nullable). A diferencia del resto de los importes, el `monto` **no** es sin IVA (RN-05): es la plata entregada, y se mide contra la base de cobro de RN-01. No se edita ni se borra: se **anula** (HU-35 del Sprint 4) con `anuladoEn` y `anuladoPorId` (nullable, FK a `Usuario`), que se cargan juntos (CHECK `pago_anulacion_completa`). Un pago anulado no suma a lo pagado. `excedente` (Decimal 12,2, default 0, entre 0 y `monto`; HU-52, migración `20261223074052_pago_excedente`): la parte del pago que quedó de más cuando el total bajó; el excedente del evento es la suma de sus pagos vigentes. |
| `MedioPago` | Nombre (`@unique`; el servicio lo controla también sin distinguir mayúsculas), `activo` (baja lógica), `conFactura` y `sinFactura` (booleanos, default `false`): **sin uso desde HU-53**, que habilita todo medio activo en todo cobro (RN-14); un medio nuevo se crea con las dos en `true`. Antes decían en qué cobros se podía usar según el `requiereFactura` del presupuesto (HU-19). Catálogo inicial: efectivo, transferencia y a la habitación en los dos casos; débito, crédito y cheque solo con factura (`MEDIOS_PAGO_INICIALES` en `packages/shared/src/dominio/medios-pago.ts`). La precarga va en las migraciones `20261013201842_medios_de_pago_rn_14` (catálogo y baja lógica de «Tarjeta») y `20261016211752_medios_de_pago_habilitacion_factura` (marcas), no en el seed, porque el deploy corre `prisma migrate deploy` y no `prisma db seed`. |
| `AuditLog` | Usuario, fecha, entidad, id, `campos` (`text[]`, las claves que cambiaron, con índice GIN para filtrar por campo), valor anterior y valor nuevo (JSON, solo los campos que cambiaron; el anterior es `null` en un alta). Inmutable: un trigger de la migración `20261107180000_auditoria` rechaza `UPDATE` y `DELETE`. Usuario `null` cuando actúa el Sistema (`SYS`). Nunca guarda el hash de una contraseña. Tabla `audit_log` (HU-25 del backlog, ADR 0013). |
| `RevisionAuditoria` | La revisión que el Gerente General hace de un cambio sensible (auditoría para Gerencia, ADR 0013): `auditLogId` (clave primaria y FK a `audit_log`, una revisión por cambio), `revisadoPorId` (FK a `Usuario`) y `revisadoEn` (default ahora). Las dos FK son `ON DELETE RESTRICT`. Va en una tabla aparte porque `audit_log` es inmutable. Migración `20261115180000_revision_auditoria`. |

## Por qué `Usuario` y `Cliente` van separados

El cliente es a la vez una entidad de negocio con historial comercial y, desde el Sprint 2, una
credencial. Se mantienen separados para que los datos comerciales y el historial no dependan de
la cuenta. La relación es 1-1 opcional porque hay fichas sin usuario: las que el personal cargó en
el Sprint 1 y las que da de alta al cargar una consulta a mano (`dominio.md`, «Alta de clientes por
el personal»). Cuando esa persona se registra, el usuario nuevo se vincula a su ficha.

## No solapamiento de reservas

Un salón no puede tener dos eventos en la misma fecha y horario. **Desde HU-50 se controla por día y por
salón**: cada día de un evento tiene su propio horario y sus propios salones (ADR 0014). Se valida en dos
niveles:

1. En el servicio, para devolver un error legible que indique con qué evento se superpone.
2. En la base, con una restricción de exclusión que la aplicación no puede saltear:

Desde que un evento puede ocupar varios salones, la restricción vive en `EventoSalon` y aplica a
cada salón del evento (ADR 0011). Con los días propios (ADR 0014) cada renglón es de un día y lleva el
horario de ESE día:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "EventoSalon" ADD CONSTRAINT evento_salon_sin_solapamiento
  EXCLUDE USING gist (
    "salonId" WITH =,
    tsrange("inicio", "fin") WITH &&,
    "eventoId" WITH <>
  ) WHERE (estado IN ('Reservado', 'Cobrado'));
```

El `"eventoId" WITH <>` hace que las filas de un mismo evento nunca choquen entre sí (un día que pasa la
medianoche, o correr una franja reservada menos días de los que dura): el solapamiento es siempre contra
OTRO evento. Un salón puede estar ocupado un día por un evento y el siguiente por otro.

`inicio`, `fin` y `estado` son copia de los del día y del evento porque una restricción de exclusión no
puede mirar otra tabla. Los mantienen triggers: `evento_salon_copia_horario` los toma del día (y del
evento, para el estado) al insertar o actualizar un renglón, descartando lo que mande la aplicación, y
`eventoId` también sale del día; `evento_dia_propaga_horario` baja los cambios de un día a SUS salones;
`evento_propaga_estado` baja el estado del evento a los salones de todos sus días.

Un renglón `Reservado` o `Cobrado` tiene horario (`evento_salon_horario_obligatorio`, un CHECK en
`EventoSalon`): con límites `NULL` el rango sería infinito y bloquearía el salón para siempre. Antes lo
garantizaba el CHECK de `Evento`, que ahora solo mira el primer y el último día.

**Los días de un evento** (ADR 0014) los cuidan constraint triggers diferidos: `evento_dias_consecutivos`
(de 1 a 32 días y sin días libres en el medio), y `evento_reservado_con_salon`, que ahora exige horario y
al menos un salón **en cada día** de un evento `Reservado` o `Cobrado`. El resumen de `Evento` lo calcula
`evento_dia_actualiza_resumen` desde los días, y `evento_resumen_no_se_escribe` rechaza escribirlo a
mano. Estas reglas no se pueden probar con los tests del proyecto, que usan una base falsa: están en
`apps/api/prisma/pruebas/evento-varios-dias.sql`, que se corre a mano contra una base local.

El `WHERE` es importante: los eventos en `EnConsulta` **no** bloquean el salón, y los
`Cancelado` tampoco. Varias consultas pueden superponerse entre sí y con un evento reservado;
detectar esas consultas "en conflicto" (RN-12) es una consulta de la aplicación, no un dato
guardado.

Como `inicio` y `fin` son opcionales mientras el evento está en `EnConsulta`, una migración
agrega un CHECK que los exige en cualquier otro estado (hoy sobre el resumen del evento). Sin él, un `tsrange` con límites `NULL`
sería infinito y bloquearía el salón para siempre:

```sql
ALTER TABLE "Evento" ADD CONSTRAINT evento_horario_obligatorio
  CHECK (estado IN ('EnConsulta', 'Cancelado') OR ("inicio" IS NOT NULL AND "fin" IS NOT NULL));
```

Con el mismo criterio, desde ADR 0008 el salón también es obligatorio fuera de `EnConsulta` y
`Cancelado` (una consulta social llega sin salón). Con los salones en `EventoSalon` ya no alcanza
un CHECK, que no puede mirar otra tabla: lo garantizan *constraint triggers* diferidos que llaman a
`evento_reservado_con_salon()` y fallan con `check_violation` si algún día del evento queda en otro
estado sin salón (desde HU-50 se mira cada día). Están en `Evento` (al insertar o cambiar el estado),
en `EventoDia` (al agregar un día o cambiar su horario) y en `EventoSalon` (al borrar un salón). Son `DEFERRABLE INITIALLY DEFERRED`: se evalúan al cerrar la
transacción, así reemplazar los salones de un evento reservado (borrar y volver a crear) no falla a
mitad de camino.

El tipo social va solo en los eventos sociales:

```sql
ALTER TABLE "Evento" ADD CONSTRAINT evento_tipo_social
  CHECK (
    (tipo = 'Social') = ("tipoSocial" IS NOT NULL)
    AND ("tipoSocial" IS DISTINCT FROM 'Otro' OR "tipoSocialDetalle" IS NOT NULL)
  );
```

Prisma no genera restricciones de exclusión, así que va como SQL crudo dentro de una migración.

## Precios congelados y proyectados

`LineaPresupuesto` guarda el precio unitario al momento de emitir, no una referencia al precio
actual del servicio. Es lo que permite que un incremento mensual no altere presupuestos ya
emitidos (RN-03, HU-34). La seña congela definitivamente el presupuesto (`Confirmado`). Uno
`Expirado` se recalcula (toma los precios vigentes) o se modifica (conserva el precio de las líneas
que no se tocan): en los dos casos es el mismo presupuesto, que vuelve a `Estimado` con `venceEn`
reiniciado (HU-12).

Cuando el evento es en un mes futuro, el precio que se guarda en la línea es el **proyectado**
a ese mes (RN-13): `precio_actual × (1 + porcentajeMensual)^meses`, sin proyectar tercerizados.
La función vive en `packages/shared` para que el front (presupuesto dinámico) y la API calculen
exactamente lo mismo.

## Importes

Todos se almacenan **sin IVA** (RN-05). Usar `Decimal` de Prisma, nunca `Float`. La tasa del IVA
(21%) es una constante única en `packages/shared` (`TASA_IVA`); el IVA y el total se derivan del
subtotal al mostrar, en pantalla y en el PDF.
