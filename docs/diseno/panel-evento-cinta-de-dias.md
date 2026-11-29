# Panel interno: evento de varios días con «cinta de días» (HU-50) — brief para implementar

Mockup: `docs/diseno/panel-evento-cinta-de-dias.html` (abrirlo en el navegador). Es una referencia
visual en HTML plano, **no** código para copiar: implementarlo con los componentes, tokens de
Tailwind (`bordo`, `dorado`, `crema`, `papel`, `estado-*`, `tipo-*`) y la lógica que ya existen.

Pantallas involucradas: `apps/web/src/paginas/eventos/DetalleEvento.tsx` (hoy usa
`NavegadorDeDias`, `PresupuestoPorDia`, `ObservacionesDelEvento`, `CuentaDelEvento`) y, si aplica,
`apps/web/src/paginas/presupuestos/EditarConsultaPorDias.tsx` (consulta `EnConsulta`, con
`AvisoDeChoques`). Antes de tocar nada, revisar cómo navegan los días hoy y proponer qué se reemplaza.

## Objetivo

Que el Responsable de Eventos vea **el estado de todos los días de un vistazo** y edite uno por vez,
sin perder el contexto del evento. Solo cambia la interfaz: misma API, mismos schemas.

## Estructura

1. **Encabezado** (como hoy): «Evento #N · nombre», badge de estado, badge de tipo (contorno),
   franja «5 días · lun 7 al vie 11 de diciembre» y acciones: «Cambiar fechas», «Comandas (N)»,
   «Repetir evento».
2. **Cinta de días**: una fila de mini-tarjetas, una por `EventoDia`, en orden. Cada una muestra día
   de semana, número (Cinzel, bordó), salones y personas, y un estado con punto de color:
   - **Completo** (`estado-confirmado-*`): tiene horario, salón y personas.
   - **En conflicto** (`estado-expirado-*`, borde del mismo tono): algún salón se superpone con otro
     evento ese día (RN-12, controlado por día y por salón).
   - **Sin cargar** (`estado-consulta-*`, borde punteado): día vacío, típico al extender la franja.
   La tarjeta seleccionada lleva borde bordó de 2px y fondo `#fbf6ef`. Es un `<button>` con
   `aria-pressed`. Con muchos días (hasta 32) la cinta hace scroll horizontal y mantiene visible la
   seleccionada; evaluar agrupar por semana si pasa de ~10.
3. **Panel del día seleccionado** (columna principal): título «Martes 8 de diciembre · Día 2 de 5»,
   acciones «Copiar el día anterior» y «Comanda del día». Debajo:
   - Datos clave en bloques: horario (con jornada derivada), personas, salones con distribución.
   - «Servicios y adicionales del día»: lista con hora, modalidad y cantidad × precio; botón
     «+ Agregar». Los adicionales a mano en itálica.
   - «Observaciones del día» (`EventoDia.observaciones`, internas).
4. **Columna derecha**: la `CuentaDelEvento` actual (total de todos los días, seña, saldo,
   «Registrar pago») y debajo **avisos accionables** por día: conflicto (con qué evento y horario,
   link «Ver el día» que selecciona ese día en la cinta) y días sin cargar.

## Reglas que hay que respetar (ver `docs/producto/dominio.md`)

- No existe «quitar un día» ni «cambiar un día»: sumar o sacar días es «Cambiar fechas» (máx. 32
  días corridos, sin huecos). Un día nuevo entra vacío; se puede copiar el anterior.
- Todos los salones de un día comparten el horario de ese día. Las personas son del día, no del
  salón.
- Un presupuesto, un total y una seña para todo el evento. Cancelar cancela el evento entero.
- Una comanda por día. Observaciones por día, internas, de solo lectura en `Cancelado`.
- El RE puede modificar en cualquier momento (RN-09 aplica solo al cliente).

## Dudas abiertas (preguntar, no asumir)

- Si la cinta reemplaza también la navegación de `EditarConsultaPorDias.tsx` o solo la de
  `DetalleEvento.tsx`.
- Los montos `[TOTAL]` / `[SALDO]` del mockup son marcadores: usar los cálculos existentes.

## Restricciones del repo

Seguir `AGENTS.md`: rama desde `develop` (`feat/HU-50-panel-cinta-de-dias`), commits
convencionales con scope `HU-50`, sin tocar `schema.prisma`, `packages/shared` ni dependencias sin
avisar.
