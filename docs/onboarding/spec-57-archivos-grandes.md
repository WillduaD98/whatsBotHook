# spec-57: Partir los archivos grandes (backlog)

**Pedido de WD (2026-12-15):** "vayan haciendo las mejoras pendientes de los archivos grandes, apliquen las reglas duras, no dejen nada a la mitad, no hagan algo que ya existe, orden siempre."

## Qué es
Partir los archivos que pasan el tope de CLAUDE.md §8 (300 líneas por archivo, sin contar las vacías ni los comentarios) y los que el backlog ya marca como grandes. En el panel está el legado `client/src/types.ts` monolítico (§25): se parte en `client/src/types/<dominio>.types.ts`.

## Reglas de esta tarea
- **Sin cambio de comportamiento:** solo se mueve y se parte. Ningún esperado de los tests cambia; si alguno cambia, se detiene y se reporta.
- **Un archivo grande = una entrega**, con su propio PASA. Ninguno queda a la mitad: cada entrega deja sus imports actualizados, sin reexportes puente ni archivos viejos vacíos.
- **No duplicar (§6):** antes de crear un archivo o un helper se busca con grep si ya existe. Si existe, se reusa.
- **Un archivo tocado se corrige completo** (reglas duras: `*Input`, types solo en `types/`, regex en `utils/`, límites en limits, TSDoc). Lo que se encuentre de otras reglas en ese archivo se arregla dentro de la misma entrega.
- Las ediciones se hacen solo con Edit/Write. Sin instalaciones. Sin commits.

## Pasos
1. **Inventario (solo lectura):**
   - Revisor: foto base-spec57 y lista de archivos sobre max-lines (servidor y panel), con `lint:all` de solo esa regla.
   - Implementador: para cada archivo, una propuesta de partición: nombres nuevos, qué va en cada uno y quién lo importa.
2. **Orden propuesto a WD:** primero los que se tocan más seguido.
3. Por entrega: OK DE EDICIÓN → IMPL LISTO → TESTS LISTOS (la suite 3 veces, sin cambiar ningún esperado) → PASA.

## Corrección (Implementador, 2026-12-15)
- `portfolio.mapper.ts` tiene 250 líneas y ya está partido en sus vecinos; **no entra**. Las "349" de la nota del backlog eran del test (`portfolio.mapper.test.ts`), y ESLint no lo marca.
- La única fuente válida de la lista es `lint:all` con max-lines (§8: 300 sin vacías ni comentarios). Contar en crudo sería otra regla, y solo WD la puede decidir; no se propone.

## Inventario del Revisor (2026-12-15)
- Con la regla de §8, **0 archivos** pasan el tope (servidor 910 archivos, panel 299).
- Cerca del tope: funnelBoard.types (300), piloto.services.test (299), creditPayment.types (298), clienteModuleMocks (298), campaignKeyword.service.test (295) y funnel.types del panel (279).
- `client/src/types.ts` ya no existe; se partió antes. La línea de §25 de CLAUDE.md está desactualizada y la decide WD.
- `lint:all` del servidor tiene 19 errores legados de reglas duras: 9 no-console, 5 any, 3 `as` y 2 promesas sin await.
- Opciones a WD: (A) partir ya los que están en el tope; (B) partirlos cuando una tarea los toque; y, aparte, limpiar los 19 errores legados.

## WD decide (2026-12-15): "1.- B, 2.- Limpiarlas. 3.- ok yo lo borro despues. dale hagan la limpiesa, refactor de limpieza"
- **Archivos al borde del tope:** opción B. Se parten cuando una tarea los toque; spec-57 no los toca.
- **La nota de §25 en CLAUDE.md:** la borra WD.
- **Alcance de spec-57 = limpiar los 19 errores legados de `lint:all` del servidor**, sin cambio de comportamiento:
  - **no-console (9):** se cambian por el logger estructurado que ya existe (§22), sin PII. No se crea otro logger.
  - **any (5):** el type se deriva o se define en `types/`.
  - **`as` (3):** se reemplaza por validación (Zod o un type guard completo) o por derivar el type.
  - **promesas sin await (2):** se espera la promesa o se maneja su error de forma explícita. El error se loguea; nunca se traga en silencio.
  - Un archivo que se toca se corrige completo (§ alcance).
  - Al final, `lint:all` del servidor queda en 0 y la suite pasa 3 veces sin cambiar ningún esperado. Lo que cambie un comportamiento visible se detiene y va a WD.

## Foto base-spec57 (Revisor): commit 15b41b0. WD ya subió todo; no hay código pendiente.
- 18 de los 19 errores están en dos scripts sueltos de `src/scripts/`:
  - `debug-messages.ts` (9): imprime el waId y el texto de los mensajes de clientes en la consola (PII); nadie lo usa. Recomendación: borrarlo.
  - `backfill-last-message.ts` (9): un backfill de una sola vez de la bandeja (script `migrate:last-message`). Si ya se corrió en producción, se borra junto con su script; si no, se arregla.
- El que queda es `db.ts:6` (console → createLogger).
- Borrar es decisión de WD.
- **Plan del Implementador:** db.ts aprobado (OK DE EDICIÓN): createLogger("db"), el archivo corregido completo y el mensaje en el idioma de los otros log.info del repo. Los scripts esperan a WD (borrar o arreglar). Si backfill se conserva, va con la opción A (mismo comportamiento, runMongoScript). `scripts/debug-path.js` (JS, fuera de ESLint) va a backlog.
- **WD (2026-12-15): "1 y 2 si, borremoslo, ya no lo uso"** → se borran `src/scripts/debug-messages.ts` y `src/scripts/backfill-last-message.ts`, y la línea `migrate:last-message` de package.json (esta con Edit). Al final, lint:all del servidor en 0.

## PASA spec-57 (Revisor, 2026-12-15)
- lint:all del servidor de 19 errores a 0. 5591/5591 en 3 corridas. Sin cambios de comportamiento.
- Backlog: debug-path.js; la nota de §25 en CLAUDE.md (la borra WD).
