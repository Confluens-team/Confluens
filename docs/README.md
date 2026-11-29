# docs — Contexto del proyecto Confluens

Esta carpeta es la fuente de verdad para cualquier agente de IA que trabaje en este repo.
Se deriva de la documentación aprobada por la cátedra (carpeta de Drive "Documentación para subir")
y de la máquina de estados corregida.
Última actualización de reglas: reunión con el cliente del **05/11/2026**, validada por el PO el
06/11/2026 (roles y Personal, factura, saldo, recálculo automático, vigencia, tramos del
incremento, eventos de varios días, servicios propios). Después, las decisiones del PO sobre los
casos límite del Sprint 4 (07 y 08/11/2026: largo de la contraseña, tope y fecha del pago, eventos
que cruzan la medianoche) y las del Sprint 5 (evento de varios días con horario por día, auditoría
para Gerencia, estado de conexión del personal). Antes, la entrevista con el Responsable de Eventos
del 24/09/2026. **Al día con el cierre del Sprint 5 (20/11/2026)**, con lo que está en `main` desde
el 19/11/2026. Si otro documento contradice a `producto/dominio.md`, vale `dominio.md`.
Las reglas decididas que el código todavía no cumple llevan la marca «Reunión 05/11/2026 → HU-xx».

## Protocolo de carga

No leas esta carpeta entera. Abrí solo lo que la tarea necesita.

| Si vas a… | Leé |
|---|---|
| Escribir cualquier código | `/AGENTS.md` (raíz) + `producto/dominio.md` |
| Crear archivos, nombrar cosas o correr comandos | + `tecnico/convenciones.md` |
| Implementar una historia del sprint en curso | + el `producto/sprint-0X.md` del sprint en curso. El Sprint 6 (20/11 al 04/12) todavía no tiene archivo: su alcance propuesto está en `producto/sprint-05.md`, «Lo que no entra» |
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
│   ├── backlog.md               Las 53 historias en una línea cada una, con Epic, RD y sprint.
│   ├── sprint-01.md             Las 8 historias del Sprint 1, cerrado. Se conserva como referencia.
│   ├── sprint-02.md             Las 7 historias del Sprint 2, cerrado. Se conserva como referencia.
│   ├── sprint-03.md             Las 9 historias del Sprint 3, cerrado. Se conserva como referencia.
│   ├── sprint-04.md             Las historias del Sprint 4, cerrado. Se conserva como referencia.
│   ├── sprint-05.md             El Sprint 5, cerrado el 20/11/2026: alcance, criterios y lo que queda.
│   └── pendientes.md            Lo que todavía no definió el cliente. Qué NO asumir.
├── tecnico/
│   ├── arquitectura.md          Monorepo, capas y límites entre workspaces.
│   ├── modelo-datos.md          Entidades, enums y la restricción de no solapamiento.
│   ├── convenciones.md          Nombres, archivos, schemas compartidos y comandos.
│   └── adr/                     Decisiones técnicas (0001 a 0014) + template.md.
└── negocio/
    └── tarifario-2026.md        Salones, capacidades y precios reales. Base de los seeds.
```

## Qué NO va acá

- El Plan de Proyecto y el Estudio Inicial completos. Viven en Drive; acá va solo lo destilado.
- Estado de tareas: eso es Jira. Nada de "en progreso" ni asignaciones en markdown.
- Notas de reunión y borradores académicos.

## Al cerrar cada sprint

Actualizar `producto/dominio.md` si cambió una regla, agregar el `producto/sprint-0X.md` del
sprint siguiente y apuntar a él la tabla del protocolo de carga (los sprints anteriores se
conservan como referencia, no se borran). Si la historia implicó una decisión técnica difícil de
revertir o que sorprendería a quien lea el código después, agregar una ADR en `tecnico/adr/`
copiando `template.md`, numerada, en el mismo PR. Máximo 2 por user story.
