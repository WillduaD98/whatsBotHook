# spec-59: Últimos restos de deuda legada del servidor

**Origen (2026-12-15):** WD preguntó "¿corregimos código viejo?". El Revisor midió (solo lectura) la deuda que el toolchain tolera:
- dependency-cruiser: 0 violaciones conocidas.
- `server/src/interfaces/`: ya no existe.
- GraphQL/Apollo: no queda código ni dependencias. Solo queda `server/src/server.ts`, vacío y sin importar. Las menciones en CLAUDE.md las corrige WD.
- APPROVED_DEBT: 1 entrada, `ClaimedEvent`, un type local en `webhookWorker.service.ts:14`.
- Límites sueltos fuera de limits: 2. `whatsappSendResponse.schema.ts:13` `.max(10)` y `fileSignature.ts:16` `TEXT_SNIFF_BYTES = 8 * 1024`.

## Propuesta (una sola entrega chica, sin cambio de comportamiento)
1. Sacar `ClaimedEvent` a `types/` (al archivo de types del webhook, buscando antes con grep), y quitar su entrada de APPROVED_DEBT. La lista queda vacía.
2. Mover los 2 límites a `shared/limits.constants.ts` con TSDoc y **el mismo valor**, sin número nuevo.
3. Borrar `server/src/server.ts`, si WD lo aprueba.

## WD decide (2026-12-15): "borrarchivo que nadie usa, mueve el tio de dato fuera de su carpeta y ya. no quiero mas cambios, sencillos para subir y dejar esta version corriendo del repo" (literal; en contexto, "el archivo que nadie usa" = server/src/server.ts, el que se le propuso borrar en el mensaje anterior)
- **Alcance final:** (1) ClaimedEvent a types/ y APPROVED_DEBT vacía; (3) borrar server/src/server.ts.
- **Los 2 límites NO se mueven** (WD: "no quiero más cambios"). Quedan en backlog.
- Después de esto, no se abre más trabajo: WD sube y deja esta versión corriendo.
- **Conflicto al tocar webhookWorker.service.ts (Revisor e Implementador):** la regla de archivo completo obliga a 40-60 líneas en el worker de mensajes: *Input en 4 funciones (scheduleProcessing cambia de firma y su llamador), el type inline, TSDoc, y el Zod de readPayload, que es lógica. Opciones a WD: (A) solo mover ClaimedEvent, como excepción escrita a la regla; (B) no mover ClaimedEvent ahora, dejarlo en APPROVED_DEBT y en backlog, y solo borrar server.ts; (C) corregir completo. Recomendación del Arquitecto: B.
- **server.ts:** al borrarlo se quitan también sus 3 referencias muertas (tsconfig.json, tsconfig.test.json y eslint.config.js), para no dejarlo a medias. Decisión del Arquitecto.
- **WD (2026-12-15): "Si"** a la opción B. webhookWorker.service.ts no se toca. ClaimedEvent se queda en APPROVED_DEBT y pasa a backlog, junto con la corrección completa del worker (*Input, TSDoc, Zod en readPayload y el cron de 5 s a limits). spec-59 = borrar server.ts + sus 3 referencias.

## PASA spec-59 (Revisor, 2026-12-15)
- server.ts borrado y sus 3 referencias quitadas. 5591/5591 en 3 corridas. Toolchain y build en 0.
