# Spec-14: embudo de crédito (CRM), tablero en el panel y eventos a Meta

**Estado:** tarea A aprobada por WD (2026-12-07): diseño "ya con eso lo dejamos" y reglas "1.- Si … 2.- me parece bien. 3.- acepto la recomendacion. 4.- 24 horas, 1 dia, 5.- me parece bien". A1 despachada. Sin preguntas abiertas: `clienteVerificado` sí cuenta como cliente (WD 2026-12-07, "1.- si").

## Por qué
WD (2026-12-07): "necesito poner un objeto para categorizar chats o numeros de clientes, o prospectos, es decir como por etapas, siento es muy desastroso ver TODOS los chats como una lista … ver aparte los que son clientes, y poder pasar de 'prospecto' o 'cita asesor prospecto' a 'cliente' o 'credito colocado' y 'credito bien pagado' y 'credito mal pagado' … teniendo en cuenta para poder mandar esto eventos a META".

## Cómo está hoy (mapa, 2026-12-07)
- `Conversation.stage` guarda el paso del bot, no la etapa comercial. No hay tags ni pipeline. La lista del panel no tiene filtros.
- Prospect llega hasta `CITA_CONFIRMADA`. Después de eso no hay visita, aprobación ni dinero entregado.
- Credit y ClienteCredito solo tienen `activo`. No hay estado de pago ni mora. Prospect y cliente no están ligados; solo comparten el `waId`, y el formato del `waId` es distinto entre modelos: hay que revisarlo.
- No se manda nada a Meta. El `referral` llega en `WebhookEvent.payload`, pero nadie lo lee.

## Decisiones de WD (2026-12-07)
Cita: "1.- me sirven las etapas, 2.- si, 3.- las dos? arrastrar y botones?, 4.- a mano de momento, se mueve a la etapa con botones o arrastrando, lo que definamos en 3, 5.- El orden me parece bien, 6.- … el diseno tiene que parecer actual … puede parecer un flujo bien disenado, que cuide la UX, podemos utilizar algo futurista o tecnologico tipo fintech sin problema o tech."

1. **Etapas aprobadas:**
   - **Prospecto:** Nuevo → Calificando → Solicitud completa → Cita agendada → Visitado/en análisis → Aprobado → Crédito colocado.
   - **Perdido con motivo:**
     - los pone el bot: sin cobertura, sin negocio, no aceptó el aviso;
     - los pone WD: rechazado en Buró, desistió o no contesta.
   - **Cartera:** al corriente, con atraso, en mora, liquidado bien pagado, liquidado con atraso, en renovación.
   - Los cortes de días de atraso y mora quedan pendientes.
2. **Se retoma guardar el `ctwa_clid` del `referral`.** Esto revierte el rechazo de spec-13: sin él, Meta solo atribuye con el teléfono cifrado y dentro de 7 días.
3. **Arrastrar y botones, las dos, con confirmación antes de mover.** WD aprobó instalar @dnd-kit/core 6.3.1 y @dnd-kit/sortable 10.0.0 con versión exacta (2026-12-07): "1.- si, 2.- a".
4. **La cartera se mueve a mano** por ahora, con lo que se defina en el punto 3.
5. **Orden:** A (embudo, historial, tablero y guardar el `ctwa_clid`) → B (cartera) → C (eventos a Meta).
6. **Diseño nuevo:** moderno, tipo fintech/tech, con buena UX. Ya no imita WhatsApp. **Alcance (a)** (WD: "2.- a"): solo las pantallas nuevas. La base de diseño queda lista para llevarla después al resto del panel, en tareas propias.

## Eventos a Meta (tarea C, propuesta)
- Solicitud completa → `LeadSubmitted`.
- Cita agendada o Aprobado → `QualifiedLead`.
- Crédito colocado → `Purchase`, con el valor = monto.
- **Nunca** se mandan estado de pago, atraso ni mora. Las condiciones de Meta Business Tools prohíben la información financiera y de crédito, y además está la LFPDPPP.
- Va por Conversions API for Business Messaging: `POST /{dataset_id}/events`, con `action_source: business_messaging`, `messaging_channel: whatsapp` y `ctwa_clid`.
- `event_time` no puede tener más de 7 días. Meta no quita eventos duplicados en este canal: la idempotencia es nuestra.
- **Lo que hace WD:** crear el dataset, darle a la app el permiso `whatsapp_business_manage_events` y revisar que el aviso de privacidad mencione a Meta.
- **Sin confirmar:** que se pueda optimizar la pauta sobre `QualifiedLead`. La documentación solo confirma `Purchase`.

## Librerías evaluadas (especialista, 2026-12-07)
| Pieza | Decisión propuesta |
|---|---|
| Cliente CAPI | Propio, con axios y Zod. Se descarta facebook-nodejs-business-sdk 27.0.0: su licencia no es estándar, no trae tipos de TS, pesa 37.8 MB y tiene un reportero de errores. |
| Etapas/transiciones | Propio: union type y mapa de transiciones, como el de `PROSPECT_STEP_TRANSITIONS`. Se descarta xstate 5.33.5. |
| Cola de envío a Meta | Outbox propia en Mongo, con el patrón de `WebhookEvent`/worker, más `nextAttemptAt` y un índice único. Se descartan bullmq (pide Redis), agenda y p-retry. |
| sha256 del teléfono | `crypto` de Node, que ya se usa en `utils/`. |
| Arrastrar (panel) | @dnd-kit/core 6.3.1 + @dnd-kit/sortable 10.0.0, **aprobado por WD**. Se instalan dentro de la tarea, con versión exacta, y `npm audit` debe salir limpio. |
| Base de diseño | Propuesta: propia, con tokens CSS (variables) y CSS Modules solo en las pantallas nuevas, sin dependencias. La segunda opción es tailwindcss 4.3.5 sin Preflight. Se descartan Mantine 9 (pide React 19), Chakra y MUI (pesadas, con emotion) y Joy (abandonada). WD duda del estilo propio ("es inventar la rueda de nuevo, no ?"). **Aprobado por WD (2026-12-07): tailwindcss 4.3.5 + @tailwindcss/vite 4.3.5**, con versión exacta, sin Preflight y solo en las pantallas nuevas ("ya te entendi, si, sin problema, me parece bien lo que decides"). Regla para el Revisor: las pantallas nuevas usan Tailwind y el legado no se toca hasta su tarea. La confirmación y "Mover a…" se hacen con `<dialog>` nativo, también aprobado en esa respuesta. |
| Íconos | lucide-react 1.88.0, **aprobado por WD** (2026-12-07, "2.- si"). Versión exacta. |
| Confirmación y "Mover a…" | Propia, con `<dialog>` nativo y `showModal()`, en un componente reutilizable. No sirve `ModalShell`: no es accesible. Aprobado por WD. |
| Arrastrar, ajuste | **Solo `@dnd-kit/core` 6.3.1, sin sortable** (WD, "3.- si"). |
| Bootstrap | **Se quita** `bootstrap` y `@popperjs/core`, en una tarea aparte y chica (WD, "4.- si"). |
| Nota del especialista | `@dnd-kit/sortable` solo hace falta para reordenar dentro de una columna; para mover entre etapas basta `@dnd-kit/core`. `bootstrap` 5.3.8 y `@popperjs/core` están instalados y nadie los usa. |

## Diseño (vista aprobada en dirección, 2026-12-07)
Vista: https://claude.ai/artifact/M58MPTaC4UdxWzXF3agWzb (tablero + ficha y confirmación).
WD: "se ve bien, unicamente que … las cards, si no caben en la pantalla, para abajo, para hacer scroll arriba abajo, no izquierda derecha … Color fondo mas osscuro tipo gris, y tonos o colores en vez del borde naranja etc, morado/rosado tech, ligero".
- Las columnas bajan a la siguiente fila cuando no caben: scroll vertical, nunca horizontal.
- El fondo es gris muy oscuro y neutro; el acento es morado/rosado claro.
- Las tarjetas atoradas se marcan con un tono morado/rosado de fondo, no con un borde naranja.
- **Final (WD, 2026-12-07):** "solo el rosado/morado tipo tech no me gusto haha, dame mejor un azul tipo tech, y ya con eso lo dejamos". **Diseño aprobado:**
  - fondo gris muy oscuro (#0E0E11);
  - superficies #17171C y #1C1C22;
  - acento azul tech (#60A5FA, claro #93C5FD);
  - tarjeta atorada con fondo #16213A y borde #25406B;
  - letras Inter, con títulos en Space Grotesk;
  - columnas que bajan de fila, sin scroll horizontal;
  - "Mover a…" en un `<dialog>` con aviso de Meta.

  Los colores van como tokens en el tema de Tailwind.

## Reglas de negocio de la tarea A (WD, 2026-12-07)
Cita: "1.- Si, los que son clientes, los numeros que guardamos en el reporte para 'Piloto' y los strikes de pago, esos numeros se pasan a cliente, por lo cual no entran en el embudo por lo mismo. 2.- me parece bien. 3.- acepto la recomendacion. 4.- 24 horas, 1 dia, 5.- me parece bien".

1. **Quién es cliente y no entra al embudo de prospectos:** el número que está en `ClienteCredito`, es decir el reporte del Piloto con el que salen la racha y los recordatorios de pago.
   - **Confirmado por WD (2026-12-07, "1.- si"):** también cuenta como cliente la conversación con `clienteVerificado = true`, la que dio su número de crédito y confirmó su nombre.
   - El `waId` se compara con la normalización que ya existe para ClienteCredito (52 + 10 dígitos). No se escribe otra.
2. **"Nuevo":**
   - pasa a Nuevo quien le escribe al bot sin ser cliente ni haber sido prospecto;
   - pasa a "Calificando" al entrar al flujo de prospectos.
3. **Acomodo de una sola vez** de los prospectos que ya existen, según su `outcome`/`step`. Se hace con un script que no borra nada y se puede correr dos veces sin efecto. Está aprobado; antes de correrlo en prod se le muestra a WD el conteo por etapa.
4. **Movimientos a mano:**
   - hacia adelante, a cualquier etapa siguiente;
   - hacia atrás, solo una etapa;
   - a Perdido desde cualquier etapa, con motivo;
   - de Perdido, regresa a la etapa en que estaba;
   - las etapas del bot también se pueden mover a mano.

   Todo va en un mapa de transiciones explícito (§16, regla 9) y con confirmación en el panel.
5. **Atorada:** más de 24 horas en la misma etapa. El límite va en `limits.constants.ts` y en `lib/limits.ts`.
6. **Pestaña "Clientes" en la tarea A:** una lista simple con los que llegaron a "Crédito colocado" y los clientes ya cargados. El tablero de cartera es la tarea B.

## Tarea A: alcance y vueltas
**A1, servidor:**
- **Colección nueva por persona** (`waId` único) con la etapa actual, el motivo de perdido, la etapa previa a perdido y la fecha en que entró a la etapa.
- **Historial inmutable** de cada cambio: de qué etapa a cuál, quién lo hizo (bot o usuario del panel, con su id del token, nunca del cliente) y cuándo.
- **Mapa de transiciones puro** con tests.
- **Movimientos automáticos del bot,** en los puntos que ya existen:
  - escribe por primera vez → Nuevo;
  - entra al flujo → Calificando;
  - `POR_CONFIRMAR` → Solicitud completa;
  - cita confirmada en el panel → Cita agendada;
  - los outcomes de salida → Perdido con su motivo (sin cobertura de estado, ciudad o zona; voy a empezar; no aceptó el aviso).
- **El cambio de etapa no frena ni rompe la respuesta al cliente.** Si falla, se loguea sin PII.
- **Guardar el `ctwa_clid` del `referral`** del webhook por `waId` (primer y último clic, con fecha). Se parsea con Zod y no se manda a ningún lado.
- **REST con `requireAuth`:**
  - lista por pestaña y etapa, con conteos y "atorada";
  - ficha con el historial;
  - mover etapa, con el body validado por Zod y solo los campos permitidos (§23).
- Rutas: ninguna pública.
- El script del acomodo inicial.

**A2, panel:**
- Las pestañas Prospectos, Clientes, Perdidos y Con asesor.
- El tablero con columnas que bajan de fila.
- Las tarjetas atoradas.
- La ficha con su historial.
- "Mover a…" y arrastrar, los dos con un `<dialog>` de confirmación.
- El diseño aprobado, con Tailwind 4.3.5 sin Preflight, lucide-react 1.88.0 y @dnd-kit/core 6.3.1, todos con versión exacta.
- Solo pantallas nuevas.

**Fuera de la tarea A:** la cartera (tarea B), los eventos a Meta (tarea C) y quitar Bootstrap (tarea aparte).

## Proceso
Tests fija primero el comportamiento de hoy en los puntos que se tocan: flujo de prospectos y sus outcomes, confirmar cita, webhook y worker, y lista de conversaciones. Después el Revisor dice "foto lista", el Implementador manda su inventario en solo lectura y el Arquitecto da el OK. Luego viene la edición, después Tests y al final el Revisor. Para el usuario, el bot responde igual: el único comportamiento nuevo es registrar etapas y el `ctwa_clid`.

## Inventario A1 (Implementador, 2026-12-07) y decisiones
**Decidido por el Arquitecto (técnico):**
- **Modelos:**
  - `FunnelLead`: uno por `waId`, con índices `{waId}` único y `{stage, stageEnteredAt}`;
  - `FunnelStageChange`: el historial, inmutable y que solo se crea;
  - `AdReferral`: un modelo propio, porque en CampaignTouch la palabra es obligatoria. Guarda solo el clid (primero y último) y se escribe con un upsert atómico.
- **Mapa de transiciones puro** en `mappers/funnel.mapper.ts`, con las reglas de WD. `from === to` se rechaza.
- **Puntos donde mueve el bot:** según el inventario.
  - Pasan por `moveFunnelStageByBotSafely`, que es atómico, nunca relanza y loguea sin waId ni texto.
  - CITA_AGENDADA se mueve después de C2, así que si C2 se revierte la etapa nunca cambió.
  - El actor del panel es el `username` del token.
- **Historial:** se registra también la entrada a NUEVO, con `from: null`.
- **Referral:**
  - se lee en `processIncomingMessage` con Zod (`schemas/adReferral.schema.ts`);
  - `MAX_CTWA_CLID_LENGTH = 512` va en limits;
  - si falla, el log lleva solo el messageId, igual que `recordCampaignTouchSafely`; nunca el clid ni el waId.
- **REST:**
  - `GET /api/funnel?tab=…` (query con Zod), `GET /api/funnel/:id` y `POST /api/funnel/:id/move`;
  - se usa el `_id` del lead y no el waId, para que el teléfono no viaje en la URL;
  - 409 si otro lo movió antes, 400 si la transición no es válida y 404 si no existe;
  - los errores van en `FunnelErrores.ts`;
  - `MAX_FUNNEL_ITEMS_PER_STAGE = 200` y `MAX_FUNNEL_HISTORY_LISTED` van en limits.
- **Script del acomodo:**
  - solo con los `Prospect`; las conversaciones viejas entran a NUEVO cuando vuelvan a escribir;
  - corre en seco por defecto y escribe con `--apply`;
  - escribe con `$setOnInsert` y el historial lo registra MIGRACION;
  - la salida solo muestra conteos.

**APROBADO POR WD (2026-12-07):** "1.- si, 2.- si, 3.- me parece bien, con un apartado de 'ASesor' aparte para saber a quien darle atencion de asesor. 4.- si, 5.- si".
- `clienteVerificado` cuenta como cliente.
- P1: el bot solo avanza etapas y nunca regresa una que puso el panel. Tampoco toca a quien ya está en EN_ANALISIS o en una etapa posterior.
  - **Excepción, incluida en la pregunta que WD aprobó con "2.- si":** "si el bot lo había marcado como perdido (por ejemplo, sin cobertura) y vuelve a intentarlo, regresa a 'Calificando'".
  - Solo aplica a PERDIDO con motivo del bot (SIN_COBERTURA, SIN_NEGOCIO o NO_ACEPTO_AVISO). Un PERDIDO con motivo del panel no lo saca el bot.
- P2: con asesor, la etapa no cambia. La pestaña **"Asesor"** es un apartado propio para ver a quién darle atención de asesor; sale de `Conversation.stage === ASESOR`.
- P3: al marcar como perdido a mano se pueden usar los 6 motivos.
- P6: un cliente inactivo sigue siendo cliente. Se busca en ClienteCredito sin el filtro `activo` y sin duplicar la normalización. `findClienteCreditoByWaId` no se toca.

## IMPL LISTO A1 (2026-12-07): desviaciones revisadas por el Arquitecto
- **D1, aceptada:** el bot avanza desde cualquier etapa anterior a EN_ANALISIS, nunca regresa y puede mandar a PERDIDO desde esas etapas. Sin esto, "cita confirmada → CITA_AGENDADA" no puede partir de SOLICITUD_COMPLETA. Es lo que quiere decir "el bot solo avanza" (WD "2.- si"); mi frase "de NUEVO o CALIFICANDO" quedó corta.
- **D2, aceptada:** se extrae `clienteWaIdFilter` y `findClienteCreditoByWaId` lo usa sin cambiar su conducta (sigue con `activo: true`). `existsClienteCredito` es la función hermana, sin `activo`. Así se evita duplicar la normalización (§6). `findClienteCreditoByWaId` se evalúa completa.
- **Deuda:**
  - mover la etapa y escribir el historial son dos escrituras sin transacción;
  - cada mensaje hace 2 consultas extra;
  - los clientes cargados se muestran sin nombre, porque el nombre vive en Credit.
- **APROBADO POR WD (2026-12-07, "okay, estoy de acuerdo, apruebo"):** los textos de error del panel:
  - 404: "No encontramos a esa persona en el embudo."
  - 400: "Ese cambio de etapa no está permitido."
  - 409: "Alguien más ya cambió la etapa de esta persona. Recarga el tablero."
- **Mapeo del acomodo (decisión técnica del Arquitecto):** aplica la regla 3 de WD ("según lo que ya sabemos").
  - EN_CURSO → CALIFICANDO, porque ya estaba dentro de las preguntas;
  - POR_CONFIRMAR → SOLICITUD_COMPLETA;
  - CITA_CONFIRMADA → CITA_AGENDADA;
  - las salidas del bot → PERDIDO con su motivo y `stageBeforeLost = CALIFICANDO`, porque esas salidas solo ocurren durante las preguntas;
  - PASO_A_PERSONA → CALIFICANDO: queda donde estaba, en las preguntas. Pedir un asesor no cambia la etapa (P2).

  Antes de `--apply` en prod, WD ve el conteo en seco.

## Corrección después del NO PASA de A1 (2026-12-07)
- **H1, decisión técnica del Arquitecto, aplica la regla 2 y la regla 3 de WD:** a quien escribe sin lead pero ya tiene un `Prospect`, el bot no lo pone en NUEVO. Lo crea directamente en la etapa que le toca según su prospecto, con el mismo mapeo del acomodo (`funnelPlacementForOutcome`). El historial lo registra el BOT con `from: null`. Así el acomodo y la entrada dan siempre el mismo resultado, sin importar cuál ocurra primero. Para el usuario no cambia nada.
- **H2:** el comentario de `FunnelErrores.ts` cita la aprobación de WD (línea 171 de esta spec).
- **H3:** el mapeo del acomodo ya está escrito arriba, en "Mapeo del acomodo (decisión técnica del Arquitecto)".

## A1 ✅ PASA del Revisor (2026-12-07)
server 2838/2838 ×3. tsc, typecheck, ESLint y deps:check en 0. Sin dependencias nuevas. El script no se corrió.
- **Nota 1, decisión del Arquitecto:** `updatedAt ?? startedAt` se queda como defensa ante documentos viejos. Según el type no se alcanza, por eso no tiene test.
- **Nota 2:** en el historial, "from: null" quiere decir que el campo **no se guarda** en BD; el DTO lo muestra como `null`.
- **Antes de prod:** WD corre `npm run migrate:funnel` en seco y ve el conteo. `--apply` solo con su OK.

## A2: panel (despachada 2026-12-07)
WD: "okay, manda el siguiente paso entonces".
- **Pantalla nueva "Embudo"** con 4 pestañas: Prospectos, Clientes, Perdidos y Asesor. Usa `GET /api/funnel?tab=` y muestra el contador de cada pestaña.
- **Tablero:**
  - las columnas bajan de fila con CSS grid `auto-fill`, sin scroll horizontal;
  - cada columna muestra su contador y quién la mueve (Bot o Tú);
  - las tarjetas atoradas (`stale`) llevan fondo azul tenue, no borde naranja.
- **Tarjeta:**
  - nombre o número, días en la etapa y botón "Mover a…";
  - la campaña, si el DTO la trae. Si no la trae, el Implementador lo reporta: agregarla toca el servidor y se decide aparte.
- **Ficha:** `GET /api/funnel/:id`, con la etapa, cuánto tiempo lleva en ella y el historial.
- **Mover:**
  - con el botón "Mover a…" o arrastrando con @dnd-kit/core 6.3.1;
  - las dos formas abren el mismo `<dialog>` nativo de confirmación, y solo se ofrecen las etapas permitidas;
  - los motivos de Perdido se eligen ahí;
  - va por `POST /api/funnel/:id/move` y muestra los textos de error de WD (400, 404 y 409).
  - El mapa de transiciones manuales lo manda el servidor y el panel no lo vuelve a escribir. Si hace falta conocerlo en el panel, el Implementador propone cómo, sin duplicar la regla (§6).
- **Diseño:**
  - lo aprobado arriba, con Tailwind 4.3.5 + @tailwindcss/vite 4.3.5 **sin Preflight** y los tokens de color en el tema;
  - lucide-react 1.88.0;
  - solo en las pantallas nuevas; el CSS viejo no se toca;
  - en el celular, las columnas quedan una debajo de otra.
- **Reglas del panel (§25):**
  - los types van en `client/src/types/funnel.types.ts`;
  - el fetch y la validación con Zod de las respuestas van en `client/src/lib/` y `schemas/`;
  - `PanelPath` para la navegación;
  - componentes de 50 líneas o menos;
  - los límites (por ejemplo, la distancia mínima para empezar a arrastrar) van en `lib/limits.ts`.
- **Instalación:** con versión exacta, sin `^`, y `npm audit` limpio.
- **Servidor:** no se toca, salvo lo que el Implementador reporte y se apruebe.
- `client/` no tiene tests automáticos (decisión de WD). La verificación es con `tsc`, ESLint y el build, más la revisión del Revisor y la prueba manual de WD.

### Inventario A2 (Implementador, 2026-12-07) y decisiones
**Decidido por el Arquitecto (técnico):**
- **Tailwind 4.3.5, solo en las pantallas nuevas:**
  - sin Preflight, con `prefix(tw)` e `important`, porque el CSS viejo no tiene capa y le ganaría;
  - entra por `styles/funnel.css`, que solo importa la pantalla Embudo;
  - los tokens de la paleta aprobada van en `@theme`.
- **Ruta nueva** `/funnel` en `ADMIN_SCREENS`, con el ícono 🧭 en el menú (los iconos del legado son emoji). Adentro se usa lucide.
- **La pestaña se llama "Asesor"** (WD, P2).
- **Componentes** en `components/funnel/`, más `components/ui/Dialog.tsx` con `<dialog>` nativo.
  - No hay movimiento optimista: el tablero solo cambia cuando se confirma.
  - `PointerSensor` con distancia + `KeyboardSensor`; `FUNNEL_DRAG_ACTIVATION_DISTANCE_PX = 8` va en `lib/limits.ts`.
- **A2a, servidor, antes del panel.** Tests fija esta parte. Lo que agrega:
  - `allowedMoves`, calculado con la regla del servidor (`allowedManualMoves`), para no duplicar el mapa en el panel;
  - `movedBy` por columna;
  - `campaignKeyword` en la tarjeta. La lectura de CampaignTouch se saca a `campaignTouch.service` para que la compartan `prospectPanel.service` y el embudo (§6);
  - `tabCounts`: 4 conteos en `Promise.all`.

**Librerías (especialista, 2026-12-07), fuentes:**
- Se descarta el `<link>` a Google Fonts: manda la IP y la página del personal a Google desde un panel con PII.
- Se recomienda `@fontsource-variable/inter@5.3.1` y `@fontsource-variable/space-grotesk@5.3.1`: auto-hospedadas, 0 dependencias, 0 avisos, solo CSS y woff2. Su licencia es OFL-1.1: permisiva, pero no está en la lista de §13, así que WD tenía que aceptarla. Aceptada por WD ("si, instalalas").

**APROBADO POR WD (2026-12-07):** "1.- si, 2.- si, 3.- si, … 5.- si".
1. Los KPIs del diseño **salen de A2**. Van en una tarea chica después de B, cuando ya estén los montos.
2. El buscador filtra en el panel sobre lo que ya está cargado. No toca el servidor.
3. El detalle de la tarjeta y de la ficha **entra en A2a**: monto y plazo, zona, en qué pregunta va y la fecha de visita, todo leído del Prospect.
4. Fuentes: **aprobadas** (WD, después de la explicación: "si, instalalas"): `@fontsource-variable/inter@5.3.1` y `@fontsource-variable/space-grotesk@5.3.1`, con versión exacta y licencia OFL-1.1 aceptada por WD. Se importan una vez en `main.tsx`, con las fuentes del sistema de respaldo.
5. **Tarea propia, después del embudo:** resolver los 19 avisos de `npm audit` que ya tenía el panel.
- **A2a, pestaña Clientes, sin duplicados (decisión del Arquitecto, aplica la regla 6 de WD):** la pestaña cuenta y muestra **personas**. Alguien con CREDITO_COLOCADO que además está en ClienteCredito sale una sola vez, en la columna CREDITO_COLOCADO, y cuenta 1. La comparación es por waId, con la normalización que ya existe.

## A2a ✅ PASA del Revisor (2026-12-07)
server 2864/2864 ×3; toolchain en 0.
**Deuda:**
- cada carga del tablero hace 5 conteos y un `$lookup` sobre ClienteCredito;
- la exclusión del `$lookup` no se prueba sin una BD de prueba: WD la verifica en la prueba manual.

Sigue A2 (panel). El OK se da después de la nueva "foto lista" del Revisor, que incluye client y lock.

## A2 ✅ PASA del Revisor (2026-12-07). Tarea A completa en código.
- **Panel:** tsc 0, lint 0 y build OK. `npm audit` sin avisos nuevos frente a la base de 19. Versiones exactas; sin sortable.
- **Servidor intacto:** 2864/2864.
- **Nits:** `COMBINING_MARKS` se leería mejor con escapes; el mensaje crudo de error de red ya está en la deuda.
- **Falta lo de WD:**
  1. revisar los diffs en el IDE;
  2. deploy del servidor y el panel juntos;
  3. `npm run migrate:funnel` en seco y ver el conteo, y `--apply` solo con su OK;
  4. prueba manual: arrastrar y el botón abren el mismo diálogo; Cancelar y Esc no mueven nada; un 409 muestra su texto; las columnas bajan de fila y en el celular quedan una debajo de otra; las pantallas viejas se ven igual; Clientes sin duplicados.
- **Siguiente en el plan:** tarea de seguridad (WD), tarea B (cartera), los KPIs, tarea C (eventos a Meta) y quitar Bootstrap.
