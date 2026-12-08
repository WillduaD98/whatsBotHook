# spec-20: ajustes del flujo de prospectos (fotos y días que abre) — APROBADO por WD (2026-12-08), despachado después de spec-19

**Reporte de WD (2026-12-08):** "cuando mandan las fotos, tengo un prospecto que mando un texto, el bot le dijo llevas 0 de 3 fotos, mando 2 fotos, y no dijo nada el bot. Ademas, el prospecto que pone que SOLO abre los fines de semana, ese no sirve, ese se descarta, tengo uno que puso eso y le pidio las fotos. Analiza esos casos para futuros cambios despues de lo que estamos haciendo".

**Orden:** va después de spec-18 B1 y spec-19.

## Caso 1: el bot no contesta a las fotos
**Lo que hace hoy el código** (`flows/prospectApplication.flow.ts`, `receiveBusinessPhoto` y `photosStep`):
- En F1 **no se responde a cada foto**, por diseño de spec-12: se pensó para cuando mandan las 3 juntas. Solo con la 3ª avanza a pedir el nombre.
- Un texto antes de completar → "llevas N de 3 fotos".
- **Se ignoran en silencio:**
  - una foto que no se pudo bajar;
  - un archivo que no es imagen válida;
  - una foto con la **misma huella** que otra ya recibida;
  - una de más.
- **Resultado:** con 2 fotos válidas, el bot espera la 3ª callado, y el prospecto no sabe que falta una. Si alguna de las 2 se ignoró, el silencio confunde todavía más.

**Para confirmar el caso real** (WD, sin datos en el chat): en la ficha de ese prospecto, ¿cuántas fotos guardó: 0, 1 o 2?
- **2:** es el diseño de hoy.
- **Menos:** alguna se descartó por las reglas de arriba, y hay que ver cuál.

**Propuesta:**
- Después de cada foto, si no van 3, el bot contesta "Recibí N de 3 fotos. Te falta(n) X." **Para no mandar 3 mensajes** cuando llegan juntas, la respuesta espera unos segundos sin fotos nuevas antes de contestar (debounce por conversación), y solo contesta si el conteo no llegó a 3.
- **Una foto descartada** recibe una respuesta según la causa:
  - "Esa foto ya la habías mandado";
  - "No pude abrir ese archivo, mándalo como foto".
- Los textos los aprueba WD.

## Caso 2: "solo abre fines de semana"
**Lo que hace hoy:** N2 ofrece una lista con "Todos los días", "Lunes a sábado", "Lunes a viernes" y "Otros días". Quien abre solo el fin de semana elige "Otros días", y el flujo sigue a pedir fotos. No hay regla que lo descarte.

**Propuesta:**
- Agregar la opción **"Solo fines de semana"** a la lista.
- Al elegirla, el bot **descarta**: manda un mensaje amable de cierre (texto a aprobar) y el prospecto pasa en el Embudo a **Perdido** con un motivo nuevo del bot, "Solo abre fines de semana" (se suma a `FUNNEL_BOT_LOST_REASONS`).
- **Pregunta para WD:** ¿qué pasa con "Otros días" (por ejemplo, martes a sábado)? ¿Sigue igual, o se le pregunta qué días?

## Respuestas de WD (2026-12-08)
1. "tiene 2 fotos, pero el cliente nunca sabe que le falta". Se confirma que el problema es de diseño, no de fotos descartadas.
2. "yo pienso que si no es de lunes a sabado, o lunes a viernes o 'casi todos los dias' no sirve".

## Propuesta del Arquitecto (pendiente de aprobación de WD)
- **Lista de días (N2):**
  - ✅ sigue: Todos los días · Lunes a sábado · Lunes a viernes · Casi todos los días;
  - ❌ descarta: Solo fines de semana · Pocos días a la semana.
  - "Otros días" desaparece.
- **Al descartar:** se manda un mensaje de cierre, el prospecto pasa a Perdido con el motivo del bot **"Abre pocos días"** y el flujo termina.
- **Mensaje de cierre propuesto:** "Gracias por tu interés 🙌. Por ahora nuestros créditos son para negocios que abren al menos de lunes a viernes. Si más adelante tu negocio abre más días, escríbenos y con gusto te atendemos."
- **Fotos, textos propuestos:**
  - después de cada foto, si no van 3 (con espera de unos segundos para juntar las que llegan juntas): "Recibí {N} de 3 fotos. Te falta {1 foto / 2 fotos}.";
  - foto repetida: "Esa foto ya la habías mandado; mándame una diferente.";
  - archivo que no es imagen: "No pude abrir ese archivo; mándalo como foto.".
- **WD (2026-12-08):** "fotos, espera 1 minuto, si no llega nada, le manda que faltan las fotos".
  - **Regla:** 1 minuto después de la última foto, si no llegó otra y van menos de 3, el bot manda "Recibí {N} de 3 fotos. Te falta…".
  - **Nota técnica para el spec:** no se usa `setTimeout`, porque un reinicio de Render lo perdería. Va con un barrido periódico, como el de atención: prospectos en PHOTOS con la última foto de hace ≥ 1 min, menos de 3 fotos y sin aviso mandado para ese conteo.
  - El límite de 1 minuto va en limits.constants.

## Aprobado por WD (2026-12-08): "si, me parece"
- **Lista N2:**
  - ✅ siguen: Todos los días · Lunes a sábado · Lunes a viernes · Casi todos los días;
  - ❌ se descartan: Solo fines de semana · **Ninguna de estas** (WD pidió una salida para lo que no entra en ninguna).
  - "Otros días" y "Pocos días a la semana" no van.
- **Al descartar:** Perdido, con el motivo del bot "Abre pocos días", más el mensaje de cierre aprobado.
- **Un texto escrito en vez de elegir** vuelve a mandar la lista, como hoy.
- **Fotos:** se aprueban la regla de 1 minuto y los textos de "Propuesta del Arquitecto".
- **Estado:** queda listo para despachar después de spec-19.

## Diseño técnico (Arquitecto, 2026-12-08), para despachar
**A. Lista de días (N2)**
- `OPEN_DAYS` en `shared/prospect.constants.ts` queda: `TODOS_LOS_DIAS`, `LUNES_A_SABADO`, `LUNES_A_VIERNES`, `CASI_TODOS_LOS_DIAS`, `SOLO_FINES_DE_SEMANA`, `NINGUNA`. Los títulos van en `OPEN_DAYS_TITLES`.
- Una lista de los que se descartan, `DISQUALIFYING_OPEN_DAYS`, en constantes, más un mapper puro que dice si descarta.
- `openDaysStep`: si descarta, manda el texto de cierre aprobado y mueve el embudo a Perdido con el motivo del bot `ABRE_POCOS_DIAS`. Se agrega a `FUNNEL_BOT_LOST_REASONS`, y el panel lo muestra como "Abre pocos días".
  - El flujo del prospecto se cierra igual que cuando se descarta por no tener negocio o no tener cobertura: el Implementador reutiliza ese mismo camino, sin duplicarlo.
  - Se guarda `openDays` igual, para que la ficha lo muestre.
- **Dato viejo `OTROS_DIAS`** en prospectos ya guardados: el Implementador lo revisa en el inventario. Debe seguir leyéndose en la ficha del panel (etiqueta "Otros días"), sin romper el type ni Zod. El flujo ya no lo ofrece.

**B. Aviso de fotos faltantes (1 minuto)**
- Ya no se usa `setTimeout`. Va con un barrido periódico que sigue el patrón de `services/asesorSweep.service.ts` (node-cron, ya instalado).
- **Campos nuevos en `Prospect`:** `lastPhotoAt: Date | null` (se escribe en la misma escritura atómica de `addProspectPhoto`) y `photosNoticeCount: number | null` (cuántas fotos llevaba cuando se avisó).
- **El barrido busca prospectos** en el paso PHOTOS, con `lastPhotoAt` de hace al menos `PROSPECT_PHOTOS_NOTICE_DELAY_MS` (60 000, en limits.constants), de 1 a 2 fotos, y con `photosNoticeCount` distinto del conteo actual. Los reclama con una actualización atómica (pone `photosNoticeCount` = el conteo) y luego manda "Recibí {N} de 3 fotos. Te falta {1 foto | 2 fotos}." y lo guarda en el historial.
- **Si llega otra foto después del aviso:** cambia el conteo y vuelve a avisar 1 minuto después. Con la 3ª pasa a pedir el nombre, como hoy.
- **El texto de hoy cuando escribe en vez de mandar fotos** ("llevas N de 3 fotos") no cambia.
- **Foto repetida (misma huella) y archivo que no es imagen:** se avisa de inmediato con los textos aprobados. Una foto de más, ya con 3, sigue ignorándose en silencio.
- Una media que no se pudo bajar (falla nuestra) no se le avisa al cliente: va un log.warn sin PII.
- **Ventana de 24 h:** no aplica, porque el aviso sale a menos de 1 minuto de un mensaje del cliente. Si Meta lo rechaza, va un warn sin PII.

**Archivos probables:**
- shared/prospect.constants.ts, shared/prospectApplicationMessages.constants.ts, shared/funnel.constants.ts, shared/limits.constants.ts;
- types/prospect.types.ts y types/funnel.types.ts;
- models/Prospect.ts;
- flows/prospectApplication.flow.ts;
- mappers/prospectApplicationMessages.mapper.ts;
- services/prospect.service.ts;
- un service nuevo para el barrido de fotos, arrancado donde arranca asesorSweep;
- en el panel, la etiqueta de los días y del motivo de pérdida (client/src/lib).

## Inventario: decisiones del Arquitecto (2026-12-08)
Se aprueba el inventario del Implementador:
- el descarte con `endProspect`, el outcome `ABRE_POCOS_DIAS` y una fila en `BOT_LOST_REASON_BY_OUTCOME` y otra en `PLACEMENT_BY_OUTCOME`;
- `OPEN_DAYS` guarda (incluye `OTROS_DIAS`, legado) y `OFFERED_OPEN_DAYS` ofrece (6 opciones); un toque a "Otros días" de una lista vieja repite la lista nueva;
- `lastPhotoAt` en la misma escritura de `addProspectPhoto`; `lastPhotoAt` y `photosNoticeCount` también se borran al reiniciar;
- el reclamo atómico con `$expr` sobre `$size`;
- `addProspectPhoto` devuelve el outcome `ADDED | REPEATED | IGNORED`.

Decisiones:
1. **Barrido cada 15 s** (node-cron con segundos), para que el aviso salga entre 60 y 75 s después de la última foto, lo más cerca de la regla de WD ("espera 1 minuto"). `PROSPECT_PHOTOS_SWEEP_EVERY_SECONDS = 15` en limits. Lleva el índice `{ step: 1, lastPhotoAt: 1 }`.
2. **El aviso del barrido sale del número por defecto**, como C2 cuando lo dispara el panel (precedente). Guardar el `phoneNumberId` en Prospect queda fuera; solo se hace si algún día los prospectos llegan por otro número.
3. **Un `document` en PHOTOS** recibe "No pude abrir ese archivo; mándalo como foto.", el texto aprobado por WD para un archivo que no es imagen. No va "Llevamos N de 3". Un texto sí sigue recibiendo "Llevamos N de 3".

## Precisiones (Arquitecto, a pregunta de Tests, 2026-12-08)
- **Corrige el diagnóstico:** hoy una imagen sin `mediaUrl` va a "Llevamos N de 3".
  - **Decisión:** toda imagen que no pudimos leer (sin `mediaUrl`, o con `readProspectMedia` en null) recibe "Llevamos N de 3", más un log.warn sin PII. Así el cliente sabe cuántas llevamos y vuelve a mandarla.
  - Reemplaza el "no se le avisa al cliente" del Diseño B. No es un texto nuevo, es el que ya existe.
- **(a) Cadencia:**
  - el barrido corre cada 15 s (`*/15 * * * * *`, con el valor de limits);
  - hace una primera pasada al arrancar, como asesorSweep;
  - si una pasada falla, incluida la primera, solo se loguea (log.error sin PII) y **el server arranca igual**: un aviso de fotos no puede tumbar el bot.
- **(b) Texto de cierre (exacto):** "Gracias por tu interés 🙌. Por ahora nuestros créditos son para negocios que abren al menos de lunes a viernes. Si más adelante tu negocio abre más días, escríbenos y con gusto te atendemos."
- **(c) Títulos de la lista, tal cual y en este orden:** "Todos los días", "Lunes a sábado", "Lunes a viernes", "Casi todos los días", "Solo fines de semana", "Ninguna de estas". Todos caben en los 24 caracteres de una fila de Meta.
- **Transición `OPEN_DAYS → DONE`** en `PROSPECT_STEP_TRANSITIONS`: la agregó el Implementador y **la aprueba el Arquitecto**. `endProspect` la necesita para terminar desde N2, igual que los otros pasos de descarte. Es parte de la máquina de estados (§16, regla 9), no una salida libre.
- **Decisiones del Arquitecto sobre lo que Tests fijó sin fuente escrita:**
  1. **Ids de las filas nuevas:** siguen el patrón que ya existe, `PRS_DAYS_<valor>`: `PRS_DAYS_CASI_TODOS_LOS_DIAS`, `PRS_DAYS_SOLO_FINES_DE_SEMANA` y `PRS_DAYS_NINGUNA`. Se aprueba.
  2. **`lastPhotoAt` y `photosNoticeCount` sin default:** faltan hasta que se escriben. Se aprueba así: los prospectos ya guardados tampoco los tienen, así que el código tiene que soportar el campo ausente de todos modos, y el `$expr $ne` trata un campo ausente como distinto del conteo. Donde el Diseño B dice "| null", léase "ausente o null".

## ✅ PASA FINAL del Revisor (2026-12-08)
- **Resultados:** 3546/3546 ×3 en orden aleatorio; typecheck, deps y build en 0; panel: tsc y build en 0. .env* y package.json sin cambios.
- **Pruebas manuales de WD:**
  1. la lista de 6 días;
  2. descarte: fines de semana o Ninguna → cierre + Perdido "Abre pocos días";
  3. una de las 4 que siguen → pide las fotos;
  4. 2 fotos → aviso en ≤ 1:15, una sola vez;
  5. foto repetida;
  6. un PDF o documento;
  7. un prospecto viejo con "Otros días".
