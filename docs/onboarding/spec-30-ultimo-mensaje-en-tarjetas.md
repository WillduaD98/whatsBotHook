# spec-30 — Quién mandó el último mensaje, en las tarjetas del embudo

**Estado:** aprobado por WD y despachado (2026-12-09), después del PASA de spec-29.

## Por qué

WD (2026-12-09): "necesito meter el mensaje o el aviso de que 'esperando mensaje desde hace x horas' que ya lo hacemos cuando abrimos las cards o están en atención personalizada, necesito verlo también en el resumen de las cards de las etapas, del embudo. Esto para revisar cuando alguien se atoró y fue que ya no siguió o nosotros no le contestamos, sin necesidad de abrir cada chat".

WD (2026-12-09): "en las cards del embudo no puedo ver por ejemplo […] quién fue el que mandó el último mensaje o ver a quién falta por darle respuesta".

## Aprobado por WD

Propuesta del Arquitecto:

| Último mensaje lo mandó | Aviso en la tarjeta | Color |
|---|---|---|
| El cliente | "💬 Cliente · espera respuesta hace 3 h" | Rojo |
| Nosotros (el bot o el equipo) | "↩️ Nosotros · sin respuesta del cliente hace 2 días" | Gris |

WD (2026-12-09): **"me parece bien los textos que me pasaste. 2.- si, 3.- de momento en solicitud completa, cita agendada"**. Eso deja tres reglas:

1. **Textos:** los de la tabla. El tiempo usa el mismo formato que la atención personalizada ("5 min", "3 h", "1 día", "N días"): se reusa `elapsedText`/`waitingLabel` de `client/src/lib/funnelLabels.ts`, sin otro cálculo (§6).
2. **Cuándo sale:**
   - el **rojo**, siempre;
   - el **gris**, solo cuando el último mensaje (nuestro) tiene **más de 24 h**.
   Las 24 h son un límite con nombre en `client/src/lib/limits.ts`.
3. **Dónde:** solo en las tarjetas de las columnas **"Solicitud completa"** y **"Cita agendada"**. En las demás columnas y pestañas no sale.

El inicio del último mensaje como vista previa **no** entra: WD no lo aprobó. Queda como opción.

## Qué hace

**Servidor**

- La tarjeta (`FunnelCardDto`, `types/funnelBoard.types.ts`) suma `lastMessage: { from: "CLIENT" | "US"; at: string } | null`:
  - `CLIENT`: el último mensaje guardado de esa conversación es entrante.
  - `US`: es saliente (bot, plantilla o equipo).
  - `at`: la fecha ISO de ese mensaje.
  - `null`: no tiene mensajes, o la tarjeta no está en una de las dos columnas.
  - Los valores `CLIENT`/`US` son una lista en `shared/*.constants.ts` y su type va en `types/` (§2).
- **Solo se calcula para las dos columnas aprobadas**, que se toman de las constantes de etapa que ya existen (`FUNNEL_VISIT_SCHEDULED_STAGE` y la de "Solicitud completa"), sin literales.
- **Una sola consulta por tablero**, no una por tarjeta: el último mensaje de cada `waId` de esas columnas. El inventario propone cómo hacerlo, en un `*Pipeline.ts` si es aggregate (§15), y qué índice de `Message` usa. Hoy existe `{waId, direction, createdAt}`.
- No cambia ninguna ruta. `GET /api/funnel` sigue con `requireAuth`.
- No se manda el texto del mensaje (minimización, §18).

**Panel**

- Schema y types de la tarjeta con `lastMessage`.
- Una función en `client/src/lib/funnelLabels.ts` devuelve el aviso (texto y tono) o `null`. Aplica la regla de 24 h del gris y reusa `elapsedText`.
- El aviso se pinta en la tarjeta (`FunnelCard.tsx` o un subcomponente), con el estilo de etiqueta que ya usa `FunnelAttentionInfo.tsx`:
  - rojo `tw:text-danger`;
  - gris `tw:text-muted`.
  No se crea otro estilo de etiqueta.

## Librerías evaluadas (Arquitecto, 2026-12-09)

- Fechas: aritmética de milisegundos que ya existe en `funnelLabels.ts`.
- Consulta: Mongoose `aggregate`, ya instalado.
- Conclusión: ninguna librería nueva.

## Reglas (recordatorio)

- Types solo en `types/`.
- `*Input` en toda función nueva o tocada; sin `any`, `as` ni `interface`; TSDoc.
- Límites en los archivos de límites; constantes sin literales sueltos; nada de PII en logs.
- Archivo tocado = corregido completo.
- Tests (servidor), con esperados literales:
  - `CLIENT` cuando el último es entrante;
  - `US` cuando es saliente;
  - `null` sin mensajes;
  - `null` en columnas que no son las dos aprobadas;
  - una sola consulta para todo el tablero.
- Panel: sin tests (decisión de WD). Verificación con tsc, lint y build.

## Prueba manual de WD

1. En "Solicitud completa" o "Cita agendada", una tarjeta cuyo cliente escribió al final debe mostrar en rojo "💬 Cliente · espera respuesta hace …".
2. Una tarjeta donde nosotros escribimos al final hace más de 24 h debe mostrar en gris "↩️ Nosotros · sin respuesta del cliente hace …". Si fue hace menos de 24 h, no sale nada.
3. Las tarjetas de otras columnas no muestran el aviso.

## Aclaración (Arquitecto, 2026-12-09, a pregunta de Tests)

`lastMessage` se calcula **solo** para las tarjetas de las columnas "Solicitud completa" y "Cita agendada" del **tablero de prospectos** (`GET /api/funnel`, pestaña de etapas). Va en `null`:
- en la pestaña "Atención personalizada", aunque la persona esté en una de esas etapas, porque esa pestaña ya tiene su propio "Esperando…";
- en la ficha (`GET /api/funnel/:id`), porque WD lo pidió para verlo **sin abrir** la tarjeta.

## Decisiones del inventario (Arquitecto, 2026-12-09)

- **Se aprueba el diseño:**
  - `lastMessage` entra en `FunnelCard` y `FunnelCardDto`;
  - `toFunnelCard` lo deja en `null`, y con eso la ficha, la pestaña de atención y los clientes cargados quedan en `null`;
  - `readCardLastMessages` es una función aparte en `funnelCardSupport.service.ts`, no va dentro de `readCardSupport`, y se llama en `Promise.all` desde `readLeadColumns`;
  - si no hay `waIds`, no se consulta.
- **(a) Pipeline:**
  - el `$lookup` del último mensaje sale a `buildLastMessageLookup()`, exportada y con TSDoc, en `services/conversationListPipeline.ts`, y la lista de chats la usa (mismo resultado);
  - el pipeline del tablero (`buildFunnelLastMessagePipeline`) va en `services/funnelListPipeline.ts`, junto a los demás pipelines del embudo, y reusa `buildLastMessageLookup`.
  Los dos archivos entran al alcance; hoy tienen lint 0.
- **(b)** Se aprueba `FUNNEL_TAG_CLASS` en `client/src/lib/funnelLabels.ts`, usada por `FunnelAttentionInfo.tsx` y el aviso nuevo (§6).
- **(c)** El aviso va en `FunnelCardDetail.tsx`, que ya es el resumen dentro de la tarjeta. `FunnelCard.tsx` no se toca.
- **Dirección "incoming" → CLIENT:** se acepta el `Record` en el mapper. Una constante compartida de dirección de mensaje (hoy privada en `attentionPendingPipeline.ts` y suelta en `unknownReportPipeline.ts`) queda como **deuda** en estado-actual.md, con su propia tarea.
- **Índice `{ waId: 1, createdAt: -1 }` en `Message`:** no entra en este spec. Es opcional para la velocidad del tablero y de la lista de chats, y queda como propuesta para WD.

## ✅ PASA FINAL (Revisor, 2026-12-09)

- **Rondas:**
  - 1: NO PASA (B1 y B2, §6: cálculos repetidos);
  - 2: NO PASA (B3, §6: `daysInStageLabel` repetía la resta y el formato de días);
  - 3: PASA.
- **Pruebas:** 3840 tests (antes 3828). En el servidor y el panel, todo el toolchain en 0.
- **Deploy:** servidor y panel **juntos**; el panel exige `lastMessage` en cada tarjeta. No hay migración.
