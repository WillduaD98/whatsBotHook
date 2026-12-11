# spec-51: Corregir el uso de la opción obsoleta `new` de Mongoose (`new` → `returnDocument`)

**Estado:** APROBADO por WD (2026-12-11): "el siguiente paso es cambiar el deprecado, no es quitar el aviso [...] es hacer la correcion".
- Se despacha **después de spec-53**, que está en edición y toca los mismos servicios. Así no se pisan.
- El objetivo es **migrar todo el código** a la API vigente, no callar el aviso.
- WD (2026-12-11): "tenemos estos avisos pendientes como deuda: (node:84) [MONGOOSE] Warning: mongoose: the `new` option for `findOneAndUpdate()` and `findOneAndReplace()` is deprecated. Use `returnDocument: 'after'` instead."
- **Condición: no se instala nada.** Mongoose se queda en 9.13.4.

## Qué es
- Mongoose 9 avisa que la opción `new` de `findOneAndUpdate` va a desaparecer en una versión futura.
- Hoy funciona igual. Es solo un aviso en el log de Render.
- Su reemplazo es `returnDocument`:
  - `{ new: true }` → `{ returnDocument: "after" }`, que devuelve el documento ya cambiado;
  - `{ new: false }` → `{ returnDocument: "before" }`, que devuelve el documento como estaba antes.

## Alcance
- **Código de producción:** 21 usos de `new: true` en 17 archivos, más 2 usos de `new: false`.
- **Tests:** 36 usos de `new: true` en los esperados y los mocks, que se actualizan.
- Cambio mecánico: el resultado de cada llamada no cambia.

## Reglas
- Una función que se toca se evalúa completa (CLAUDE.md, alcance). Si alguna de esas funciones es legado con deuda grande, el Implementador lo avisa en el inventario antes de editar, para decidir si entra o se hace solo el cambio de la opción.
- Después del cambio, grep sin resultados de `new: true` y `new: false` en `src/`.
- `CLAUDE.md` §12 menciona `findOneAndUpdate({ new: true })` como ejemplo. Actualizarlo lo decide WD, porque el archivo es suyo.

## Decisiones sobre el inventario (2026-12-11)
- Son 23 usos en 18 archivos (21 `new: true` y 2 `new: false`), todos en `findOneAndUpdate`. No hay otro uso obsoleto en src/.
- **webhookWorker.claimNextEvent: opción A.** Se corrige completa: `ClaimNextEventInput` en types/, TSDoc y el llamador con `{ waId }`.
- `ClaimedEvent`, la deuda que ya está en APPROVED_DEBT, **no entra** porque es otra declaración y pide tipar el documento hidratado. Va como tarea aparte en el backlog.
- `upsertConversation` y `updateConversationState` sin tipo de retorno declarado se quedan así: no rompen ninguna regla dura.
- CLAUDE.md §12 no se toca; el archivo es de WD.
- **Lint de webhookWorker (2026-12-11), opción A:** los 2 `console.log` de legado (huérfanos y estado de la cola) pasan a `createLogger("webhook-worker").info` con los mismos conteos, sin datos personales. La regla exige lint 0 en todo archivo tocado (§22).
  - El texto del mensaje se conserva ("estado de la cola"), así que en Render se puede seguir buscando igual. Cambia solo el formato, que ahora es JSON.

## PASA FINAL (Revisor, 2026-12-11)
- Una sola ronda, sin hallazgos. 4807/4807 en 3 corridas con 0 avisos de Mongoose (en la base eran 78). Mongoose sigue en 9.13.4.
- **Deploy:** solo el servidor, sin migración.
