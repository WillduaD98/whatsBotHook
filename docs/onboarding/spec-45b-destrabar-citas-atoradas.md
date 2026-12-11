# spec-45b — Script único: destrabar las citas que quedaron atoradas

**Estado:** aprobado por WD (2026-12-10). WD: "enterado, dale", sobre "un script único, con modo de prueba, que lo corre WD".

## Por qué
Antes de spec-45, regresar una tarjeta de "Cita agendada" a "Solicitud completa" dejaba el Prospect en CITA_CONFIRMADA con su `visitDate`. Esos casos ya existen (uno de WD): no se pueden agendar de nuevo y el bot les reenvía la fecha vieja. El arreglo de spec-45 solo corre al mover, así que a ellos no los alcanza.

## Qué hace
- **El script** `src/scripts/undo-stuck-visits.ts`, con `npm run migrate:stuck-visits`. Sigue el patrón de `backfill-funnel-stages.ts`:
  - **en seco por defecto:** solo imprime el conteo, sin teléfonos ni nombres (§18/§22);
  - **con `-- --apply` escribe,** y solo con el visto bueno de WD.
- **A quién encuentra:** un FunnelLead en SOLICITUD_COMPLETA cuyo Prospect está en `step DONE` y `outcome CITA_CONFIRMADA`.
- **Qué les hace:** reusa `undoScheduledVisit({ waId })` de spec-45, sin otra escritura. Quedan en POR_CONFIRMAR sin `visitDate`, `confirmedBy` ni `confirmedAt`.
- **Sin aviso al cliente y sin evento a Meta.**
- **Correrlo dos veces no cambia nada:** la escritura es condicional.
- **Imprime:** encontrados, destrabados y ya destrabados (los que perdieron la escritura condicional).

## Librerías evaluadas
Ninguna.
- **Precisiones del Revisor (foto base-spec45b), aceptadas:**
  - `undoScheduledVisit` devuelve `boolean` (`modifiedCount === 1`) sin cambiar su consulta. Los llamadores de spec-45 lo ignoran.
  - El cruce lead → Prospect usa el waId como se guarda. Si alguna de las dos colecciones puede tenerlo en la otra forma (52/521), usa `waIdListVariants`. El Implementador dice cuál en su IMPL LISTO.
  - El modo en seco no escribe por estructura: sin `--apply` no se llega a la función que escribe.
  - Si el arranque y el cierre de `backfill-funnel-stages` se repetirían, sale un helper de scripts compartido (§6).
  - `package-lock` sin cambios.

**OK DE EDICIÓN (2026-12-10)**, con la foto base-spec45b.

## ✅ PASA FINAL (Revisor, 2026-12-10)

- Una ronda, sin hallazgos: 4540/4540 en dos corridas y el toolchain en 0.
- Lo corre WD después del deploy, con la MONGODB_URI de producción (shell de Render): primero en seco, después `--apply`.
- **spec-45b: WD decidió no correrlo** (por el enlace, 2026-12-10). WD: "Sin correrlo." Se queda en el código sin correr.
