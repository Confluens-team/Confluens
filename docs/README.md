# docs — Contexto del proyecto Confluens

Esta carpeta es la fuente de verdad para cualquier agente de IA que trabaje en este repo.
Se deriva de la documentación aprobada por la cátedra (carpeta de Drive "Documentación para subir")
y de la máquina de estados corregida.
Última actualización de reglas: reunión con el cliente del **05/11/2026**, validada por el PO el
06/11/2026 (roles y Personal, factura, saldo, recálculo automático, vigencia, tramos del
incremento, eventos de varios días, servicios propios). Después, las decisiones del PO sobre los
casos límite del Sprint 4 (07 y 08/11/2026: largo de la contraseña, tope y fecha del pago, eventos
que cruzan la medianoche), las del Sprint 5 (evento de varios días con horario por día, auditoría
para Gerencia, estado de conexión del personal) y las del Sprint 6 (verificación del celular, consulta
manual del personal, bajas del catálogo, reporte de ingresos, incremento por tramos y servicios
propios). Antes, la entrevista con el Responsable de Eventos del 24/09/2026. **Al día con el cierre
del Sprint 6 (04/12/2026)**, con lo que está en `develop` al 12/12/2026 (PR #178): el Sprint 5 está en `main`
desde el 19/11/2026 y el 6 espera su pase. Si otro documento contradice a `producto/dominio.md`, vale
`dominio.md`. Las reglas decididas que el código todavía no cumple llevan la marca «Reunión
05/11/2026 → HU-xx» (hoy solo HU-52, en parte).

**El proyecto no tiene sprint en curso:** el Sprint 6 fue el último. Lo que queda (HU-23, parte de HU-52 y los
documentos de entrega, ya entregados) está en `producto/sprint-06.md`, «Cierre del sprint».

## Protocolo de carga

No leas esta carpeta entera. Abrí solo lo que la tarea necesita.

| Si vas a… | Leé |
|---|---|
| Escribir cualquier código | `/AGENTS.md` (raíz) + `producto/dominio.md` |
| Crear archivos, nombrar cosas o correr comandos | + `tecnico/convenciones.md` |
| Implementar una historia (no hay sprint en curso: el 6 fue el último) | + `producto/sprint-06.md` |
| Tocar el modelo de datos o los enums | + `tecnico/modelo-datos.md` |
| Cargar datos de prueba o precios | + `negocio/tarifario-2026.md` |
| Entender por qué algo está hecho así | + `tecnico/adr/` |
| Discutir alcance o prioridades | + `producto/backlog.md` |

Regla para el agente: si una definición que necesitás no está en estos archivos,
**no la inventes**. Está en `producto/pendientes.md` o hay que preguntar.

## Contenido

```
docs/
├── README.md                    ← este archivo
├── producto/
│   ├── dominio.md               Glosario, estados y reglas de negocio. El más importante.
│   ├── backlog.md               Las 52 historias en una línea cada una, con Epic, RD y sprint.
│   ├── sprint-01.md             Las 8 historias del Sprint 1, cerrado. Se conserva como referencia.
│   ├── sprint-02.md             Las 7 historias del Sprint 2, cerrado. Se conserva como referencia.
│   ├── sprint-03.md             Las 9 historias del Sprint 3, cerrado. Se conserva como referencia.
│   ├── sprint-04.md             Las historias del Sprint 4, cerrado. Se conserva como referencia.
│   ├── sprint-05.md             El Sprint 5, cerrado el 20/11/2026: alcance, criterios y lo que queda.
│   ├── sprint-06.md             El Sprint 6, cerrado el 04/12/2026 (último): alcance, criterios y cierre.
│   └── pendientes.md            Lo que todavía no definió el cliente. Qué NO asumir.
├── tecnico/
│   ├── arquitectura.md          Monorepo, capas y límites entre workspaces.
│   ├── modelo-datos.md          Entidades, enums y la restricción de no solapamiento.
│   ├── convenciones.md          Nombres, archivos, schemas compartidos y comandos.
│   └── adr/                     Decisiones técnicas (0001 a 0015) + template.md.
├── negocio/
│   └── tarifario-2026.md        Salones, capacidades y precios reales. Base de los seeds.
└── diseno/                      Propuesta de diseño del panel del evento (cinta de días).
```

## Qué NO va acá

- El Plan de Proyecto y el Estudio Inicial completos. Viven en Drive; acá va solo lo destilado.
- Estado de tareas: eso es Jira. Nada de "en progreso" ni asignaciones en markdown.
- Notas de reunión y borradores académicos. Los documentos entregados a la cátedra (Drive, «La tesi 1.0»:
  Seguimiento del Proyecto v0.8 y Definición del Producto v0.9, del 09/12/2026) son la referencia de lo
  entregado; si algo de acá los contradice, se corrige acá.

## Al cerrar cada sprint

Actualizar `producto/dominio.md` si cambió una regla, agregar el `producto/sprint-0X.md` del
sprint siguiente y apuntar a él la tabla del protocolo de carga (los sprints anteriores se
conservan como referencia, no se borran). Si la historia implicó una decisión técnica difícil de
revertir o que sorprendería a quien lea el código después, agregar una ADR en `tecnico/adr/`
copiando `template.md`, numerada, en el mismo PR. Máximo 2 por user story.
