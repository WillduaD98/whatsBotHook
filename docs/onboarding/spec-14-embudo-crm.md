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
- **Acomodo en prod (WD, 2026-12-07):** corrido en seco contra la BD de producción (WD: "si, fue con la de produccion"). Salida: total 1, clientes 1, sin nada que acomodar. No hace falta `--apply`. Los prospectos nuevos entran solos al embudo.

## A3: corrección del panel, el Embudo a pantalla completa (2026-12-07)
WD: "1 correccion, no me gusta que cuando abro 'embudo', los chats se siguen viendo a la izquierda, no los quiero ver si abro embudo. meteno en un casmbio para el spec."
- Al abrir **Embudo**, la lista de chats de la izquierda **no se muestra** y el Embudo ocupa todo el ancho.
- Al salir del Embudo (con "Volver" o el menú ☰), la lista de chats regresa como hoy.
- **Solo cambia la pantalla Embudo.** Las demás pantallas siguen igual, salvo que WD pida otra cosa.
- **Librerías:** ninguna; es un cambio de layout.
- `client/` no tiene tests: la verificación es con tsc, lint y build, la revisión del Revisor y la prueba de WD.
- **A3, decisiones técnicas del Arquitecto:**
  - la fila `/funnel` de `ADMIN_SCREENS` lleva `hidesChatList: true`, y `hidesChatList({path})` vive en `lib/routes.ts`;
  - App no muestra el Sidebar en esa pantalla;
  - "todo el ancho" incluye `tw:max-w-none` en el contenedor, solo en esa pantalla;
  - index.css no se toca.
  - Condición: si el polling del Sidebar alimenta algo más que la lista (aviso de mensajes nuevos, sonido, título), el Implementador se detiene y lo reporta antes de desmontarlo.
- **A3 ✅ PASA del Revisor (2026-12-07).** Solo App.tsx, lib/routes.ts y routes.types.ts. tsc 0, lint 0 y build OK. **Falta:** la prueba de WD y subirlo.

## A4: 333 conversaciones atascadas en ASESOR. APROBADO POR WD (2026-12-07)
**Diagnóstico (2026-12-07):**
- `ASESOR_STAGE` no tiene salida automática: el bot calla (`handleAsesorFlow`) hasta que la persona dice "menú" o saluda, o hasta que alguien la cambia a mano en el panel, chat por chat.
- La detección de "humano" en `router.service` es muy amplia: basta "persona", "atención", "soporte", "asesor", "humano", "ejecutivo" o "representante" sueltas. *Corrección (Tests, 2026-12-07): "hablar" sola NO cuenta; necesita "con asesor/persona/humano" o "quiero hablar con".*
- Un no-cliente que pide a una persona va al flujo de prospectos (E29), no a ASESOR.
- WD ve 333 conversaciones en la pestaña Asesor.

**Propuesta:**
1. Limpieza única de ASESOR con más de 48 h sin interacción → `start`, sin mandar mensaje. Primero en seco.
2. Salida automática de ASESOR a las 24 h sin respuesta humana.
3. Botón "Atendido / devolver al bot" en la pestaña Asesor.
4. Afinar la detección de humano para que solo cuenten frases claras y el botón.

**Decisión de WD (2026-12-07):** "1.- diria 24 horas, por que como quiera despues de 24 horas no le podemos mandar mensaje si no es plantilla. 2.- si, 3.- si, 4.- si, 5.- si".
1. **Limpieza única:** las conversaciones en ASESOR con **más de 24 h** sin interacción del usuario pasan a `start`. Se corre primero en seco y `--apply` solo con el OK de WD.
2. **Sin mensaje** al liberar.
3. **Salida automática de ASESOR a las 24 h** sin respuesta humana. La ventana de 24 h de Meta coincide: después de ese plazo solo se puede escribir con plantilla.
4. **Botón "Atendido / devolver al bot"** en la pestaña Asesor, con confirmación.
5. **Detección de humano:** solo frases claras ("hablar con un asesor", "quiero un asesor", etc.) y el botón. Una palabra suelta ("persona", "atención", "soporte") ya no basta. El texto exacto de las frases se le muestra a WD en el inventario.

**Librerías (especialista, 2026-12-07):** ninguna nueva.
- **Diseño recomendado, en dos partes:**
  - liberación al llegar el siguiente mensaje, con un `findOneAndUpdate` atómico; es la fuente de verdad;
  - más un barrido periódico con **node-cron, ya instalado**, con un `updateMany` idempotente cada 5–15 min, para que el panel y los conteos se vean bien sin esperar a que el cliente escriba.
- El filtro de vencido es un solo constructor, compartido por el bot, el barrido, el panel y el script (§6).
- El corte de 24 h se calcula con date-fns 4.4.0, ya instalada, a través de `utils/fecha.ts`.
- Las 24 h y el intervalo del barrido van en `limits.constants.ts`.
- **Descartados:** croner (duplica a node-cron), agenda (demasiado para esto) y bullmq (pide Redis).
- **PENDIENTE DE WD:** fijar `node-cron` en `4.6.0` exacta (hoy está como `^4.2.1`, contra §13). Quitar `@types/node-cron` v3 va como higiene aparte.
- **Aparte:** mongoose `^8.16.0` tiene avisos high y moderate (GHSA-25v4-hrwm-qj9f y GHSA-xfcm-rmv3-crmq). Ya está en la tarea de seguridad.

### Inventario A4 (Implementador, 2026-12-07) y decisiones
**Decidido por el Arquitecto (técnico):**
- **Marcas de tiempo:** dos campos opcionales en Conversation, `asesorSince` (lo escribe `enterAsesor`) y `lastPanelReplyAt` (lo escribe `sendPanelText`).
  - La referencia es el más reciente de los dos. Si falta `asesorSince` (conversación vieja), se usa `lastUserInteractionAt`.
  - `asesorExpired({conversation, now})` es pura. `ASESOR_IDLE_LIMIT_MS = 24 h` va en limits.
  - **Un solo constructor del filtro de vencido**, que comparten el bot, el barrido, el panel y el script (§6).
- **Diseño:** las dos partes del especialista.
  - **(a) Liberación al llegar el siguiente mensaje,** con un `findOneAndUpdate` atómico. El contexto en memoria se actualiza para los pasos que siguen.
  - **(b) Barrido periódico** con node-cron (ya instalado), con `updateMany` idempotente. El intervalo va en limits y el log solo lleva el conteo.
  - **Nombre:** "asesorSweep" / "barrido". La palabra "scheduler" no puede aparecer en archivo, función ni comentario, porque el grep de "scheduler" de spec-12 debe seguir en 0.
  - Con (b), la pestaña no necesita filtro, pero se filtra igual con el mismo constructor, por si un tick no corrió.
- **Conversation.ts se corrige completo:** es código que se queda (regla de WD 2026-12-01).
- **`enterAsesor`** escribe con una función nueva tipada del conversation service, sin tocar `context.service`.
- **Botón:** ruta nueva `POST /api/funnel/asesor/:conversationId/release`, con requireAuth y sin body.
  - Usa el `_id` de Conversation, validado con Zod como ObjectId, y **no el waId**, para que el teléfono no viaje en la URL ni quede en logs (§18/§22). Es el mismo criterio que A1 (corrección del Revisor, 2026-12-07).
  - Las tarjetas de la columna ASESOR del board agregan `conversationId`.
  - Responde 204, o 409 si ya no estaba en ASESOR.
  - No mueve el FunnelLead ni manda mensaje.
  - No se reusa el PATCH legado.
- **Script** `migrate:asesor`: usa el mismo filtro de vencido; en seco por defecto, con `--apply` hace `updateMany`, es idempotente y no manda mensajes.

**PENDIENTE DE WD:**
- fijar node-cron en 4.6.0;
- la lista de frases de humano, incluido "asesor" suelto;
- el texto del 409;
- detectIntent: reescribirla completa o poner un parche.
- si una frase clara le gana al saludo. Hoy "hola, quiero un asesor" da SALUDO, porque el saludo va primero.

### Respuestas de WD sobre A4 (2026-12-07)
WD: "1.- que es node-cron? es seguro/estable?, 2.- necesito ver la lista antes de aprobar. 3.- Si. 4.- A. 5.- te dije hace tiempo que la palabra 'asesor' iba a generar confusiones y bugs, que definieramos una palabra para uno y otro para el otro".
- **Texto del 409, aprobado:** "Esta conversación ya no está con asesor. Recarga el tablero." (se revisa si cambia el nombre de la pestaña, ver abajo).
- **detectIntent: opción A, aprobada.** Se reescribe completa como tabla de reglas, con las regex en utils/ y *Input, cambiando **solo** la conducta de humano. Las demás intenciones dan lo mismo que fijó Tests. Del resto de router.service solo se mueve esa pieza, como isClienteText en spec-13.
- **node-cron:** WD pide explicación antes de decidir el pin.
- **"asesor" (corrección de WD):** ya estaba decidido en spec-11 ("Palabra ASESOR y paso con una persona"): **ASESOR es solo palabra de campaña** y "asesor" sale de las palabras de humano. El inventario de A4 la proponía otra vez como entrada a humano. **Error del Arquitecto, corregido:**
  - las frases de humano **no llevan "asesor" en ninguna forma**;
  - la nueva lista se le presenta a WD para aprobarla.
- **WD (2026-12-07):** "1.- fijala. 2.- no me gusta la palabra persona / humano, no creo que alguien nunca jamas diga eso haha, buscame otro sinonimo que quede mejor. 5.- depende de lo que definamos en la 2".
  - **node-cron se fija en `4.6.0` exacta: aprobado.**
  - **Frases de humano:** WD rechaza "persona/humano". El Arquitecto propone otra palabra; pendiente.
  - **El saludo:** depende de la palabra que se elija.
- **WD (2026-12-07):** "vamos a dejarlo como 'atencion personalizada'" y "podemos definir el flujo para que en un punto muerto, o despues de tantos 'mensajes sin entender' le mande la opcion … busca el estandar REAL y optimizado de la industria".

#### Propuesta del Arquitecto: escalera de "no te entendí" (PENDIENTE DE WD)
**Lo que hace el bot hoy:**
- cada mensaje que no entiende fuera de un flujo recibe "Ups, no te entendí…" más el menú principal, una y otra vez, sin contador (`intents.step`);
- no hay una opción visible para pedir atención.

**Lo que dice la industria:**
- **Política de Meta:** con respuestas automáticas, el negocio debe tener una vía "prompt, clear and direct" a una persona (transferencia en el chat, teléfono o email).
- **Lo más usado:** escalar después de **2 "no entendí" seguidos** (3 como máximo).
- **Escalones:** primero aclarar, luego dar botones, y luego ofrecer a una persona.
- **Pedido explícito:** se escala de inmediato; nadie debería tener que pedirlo dos veces.

**Propuesta:**
1. **Primer "no entendí":** como hoy.
2. ~~**Segundo seguido:** "Parece que no te estoy entendiendo 🙏" con botones; a un cliente le sale el botón **"Atención personalizada"**.~~ **→ REEMPLAZADO:** WD ("2.- despues de 3") lo movió al **3.er** "no entendí". El 1.º y el 2.º quedan como hoy.
3. **El contador vuelve a 0** con cualquier mensaje entendido. Dentro de un flujo de preguntas (prospectos) no cuenta, porque ahí el paso vuelve a preguntar.
4. **"Atención personalizada" como frase y como opción fija en el menú principal para clientes:** cumple la vía clara que pide Meta.
5. **No cliente:** pendiente de WD.
- **WD (2026-12-07):** "si a los 5 puntos, 2.- despues de 3, 3.- despues de 3.-".
  - **Puntos 1 a 5: aprobados.** El escalón de ofrecer atención llega con el **3.er** "no entendí" seguido, no con el 2.º. El límite `MAX_CONSECUTIVE_UNKNOWN = 3` va en limits.
  - **No cliente:** también con el 3.er "no entendí" seguido. Le sale el botón "Quiero mi crédito" y el contacto de la oficina. **Falta que WD diga cuál es el teléfono o email y confirme lo que entendí.**
  - **La frase de entrada para clientes:** solo "atención personalizada" (sola o dentro del mensaje), además de la opción del menú y el botón del piloto. Nada más cuenta: ni "asesor", ni "ayuda", ni "persona", ni "hablar con alguien" (WD: "vamos a dejarlo como 'atencion personalizada'").
- **WD (2026-12-07):** "Al tercer, pasamos el numero (ese ya lo tenemos aqui en el repo si no estoy mal) y ademas damos una opcion de solicitar atencion personalizada. Donde deje su problema, su nombre, o algun dato para que cuando entre un 'asesor' a chatear con el, tenga el contexto".
  - **El número ya existe:** `CONTACTO_TEL` (config/env.ts) + `CLIENTE_CONTACT_HOURS` ("de lunes a viernes de 8:30 a.m. a 5:30 p.m."), los mismos de "Comunícate al …" de spec-05. Se reusan. *Ojo: `4777180504` está escrito a mano en paymentReminderPreview.mapper; es deuda aparte.*

#### Propuesta del Arquitecto: solicitud de atención personalizada con contexto (PENDIENTE DE WD)
Es lo estándar: antes de pasar con una persona, el bot junta los datos para que nadie tenga que volver a preguntar.
1. **Al 3.er "no entendí":** *(borrador; el texto literal aprobado es el de "A4: alcance final aprobado", punto 3)*. Botones: "Atención personalizada" y "Menú".
2. **Al pedir atención** (botón, frase, opción del menú, o "Necesito ayuda" del piloto):
   - el bot pregunta el **nombre**, salvo que ya lo tenga (cliente con crédito o prospecto con nombre);
   - luego pregunta: "Cuéntanos en un mensaje en qué te podemos ayudar";
   - confirma: "Listo ✅ Alguien del equipo te escribe por aquí {horario}";
   - solo entonces la conversación entra a la cola (ASESOR) y el bot calla.
3. **Panel:** la tarjeta de la pestaña "Atención personalizada" muestra el nombre, el motivo y cuánto lleva esperando.
4. **Datos:** se guardan en la conversación (nombre, motivo y fecha). No salen en logs. El motivo tiene tope de largo en limits.
- **WD (2026-12-07):** "meteria un paso en el 2 donde le pregunte, es todo o quieres agregar algo mas? por que las personas luego no escriben en un solo menszaje, escriben en varios".
  - **Propuesta del Arquitecto (pendiente de WD):**
    - después del primer mensaje del motivo, el bot responde **una sola vez** "¿Es todo o quieres agregar algo más?" con los botones "Es todo ✅" y "Agregar algo más";
    - cada mensaje extra se suma al motivo **sin que el bot vuelva a contestar**, para no repetir la pregunta en cada mensaje;
    - "Es todo" manda la confirmación final; "Agregar algo más" responde "Adelante, te leo 👂";
    - la solicitud aparece en el panel **desde el primer mensaje**, con la etiqueta "Escribiendo…" hasta que aprieta "Es todo". Así ninguna solicitud se pierde aunque nunca apriete el botón;
    - un tope de mensajes y de largo del motivo va en limits.
- **WD (2026-12-07), sobre el paso "¿es todo?":** "me parece bien" (después de ver el ejemplo del chat y la recomendación de dejar solo "Es todo ✅").
  - **Aprobado:**
    - "¿Es todo o quieres agregar algo más?" se manda una sola vez, después del primer mensaje del motivo, con **un solo botón: "Es todo ✅"**;
    - los mensajes extra se suman al motivo sin respuesta del bot;
    - "Es todo" manda la confirmación;
    - la solicitud está en el panel desde el primer mensaje, con la etiqueta "Escribiendo…".
  - **Siguen pendientes:** el flujo y los textos (3.er "no entendí" con el teléfono; nombre, motivo y confirmación), si los no clientes pueden pedir atención, y la etiqueta "Sin contestar" a las 24 h.
- **WD (2026-12-07):** "1.- si, 2.- si, 3.- si". Aprobados: el flujo y sus textos, la atención para no clientes y la etiqueta "Sin contestar".

### A4: alcance final aprobado (2026-12-07)
Reemplaza en lo que choque a "Palabra ASESOR y paso con una persona" de spec-11 punto 3: **ya no son solo clientes**, ahora pueden pedir atención todos. Lo demás de spec-11 sigue: ASESOR es solo palabra de campaña y hay un solo flujo activo por conversación.

**A4a: servidor**
1. **Entradas a la atención personalizada:**
   - la frase "atención personalizada", sola o dentro del mensaje;
   - la opción fija "Atención personalizada" en el menú principal, para todos;
   - el botón del 3.er "no entendí";
   - el botón "Necesito ayuda" del piloto;
   - la salida de renovación, hoy `enterAsesor`.

   Ya **no** cuentan "asesor", "persona", "humano", "soporte", "atención" suelta, etc. `detectIntent` se reescribe completa (opción A): las demás intenciones dan lo mismo que fijó Tests, y "hola, quiero atención personalizada" pasa a atención.
2. **Solicitud con contexto (flujo nuevo con estados tipados, §16 regla 9):**
   - pregunta "¿Cuál es tu nombre?", salvo que ya se tenga (cliente con crédito o prospecto con nombre);
   - pregunta "Cuéntanos en qué te podemos ayudar";
   - después del 1.er mensaje del motivo, una sola vez: "¿Es todo o quieres agregar algo más?" con el botón "Es todo ✅";
   - los mensajes extra se suman sin respuesta;
   - "Es todo" responde "Listo ✅ Alguien del equipo te escribe por aquí {CLIENTE_CONTACT_HOURS}." y la conversación queda en la cola (ASESOR), con el bot callado.
   - Entrar cierra el Prospect abierto (PASO_A_PERSONA, regla existente).
   - Los datos (nombre, motivo, fechas y estado ESCRIBIENDO/COMPLETA) van en Conversation. Fuera de logs. Topes de largo y de cantidad de mensajes en limits.
3. **Escalera de "no entendí"** (fuera de flujos de preguntas):
   - 1.º y 2.º: como hoy;
   - 3.º seguido (`MAX_CONSECUTIVE_UNKNOWN = 3`): "Parece que no te estoy entendiendo 🙏 Puedes llamarnos al {CONTACTO_TEL} {CLIENTE_CONTACT_HOURS}, o pedir atención personalizada aquí mismo." con los botones "Atención personalizada" y "Menú". Si `CONTACTO_TEL` está vacío, se omite la parte del teléfono (patrón de spec-05);
   - el contador vuelve a 0 con cualquier mensaje entendido.
4. **Salida a las 24 h:** marcas `asesorSince` / `lastPanelReplyAt`; liberación al llegar el siguiente mensaje (atómica) + `asesorSweep` con node-cron (**4.6.0 exacta**, aprobado); un solo constructor del filtro de vencido. Al liberarse, la solicitud queda marcada como **"Sin contestar"** hasta que alguien aprieta "Atendido". No se manda mensaje.
5. **Botón "Atendido":** `POST /api/funnel/asesor/:conversationId/release`, con requireAuth. Saca de la cola y quita "Sin contestar". 409: "Esta conversación ya no está en atención personalizada. Recarga el tablero."
6. **Limpieza única** `migrate:asesor`: en seco por defecto; `--apply` solo con el OK de WD.
7. **Board:** la pestaña se llama "Atención personalizada". Cada tarjeta trae `conversationId`, nombre, motivo, cuánto lleva esperando y su estado (Escribiendo… / En espera / Sin contestar).

**A4b: panel**
- La pestaña renombrada.
- La tarjeta con nombre, motivo, tiempo y etiqueta.
- El botón "Atendido" con `<dialog>` de confirmación.

### Inventario A4a (Implementador, 2026-12-07) y decisiones
**Decidido por el Arquitecto (técnico):**
- Se aprueba el inventario: estados `ASKING_NAME/ASKING_REASON/WRITING/QUEUED` con tabla de transiciones pura, el subdocumento `Conversation.attention`, `attentionStep` (absorbe asesor.step) y `enterAttention` como único punto de entrada (reemplaza a `enterAsesor`).
- `detectIntent` se mueve a `mappers/intent.mapper.ts` como tabla; las regex van en `utils/intentPatterns.ts`; la regla de atención va antes de SALUDO. El intent `ASESOR` se reemplaza por `ATENCION`.
- **`buildReply` se corrige completo** en la ronda 1. Quitar el intent ASESOR obliga a tocarla, y no se deja un case muerto. Sus textos quedan **idénticos**, fijados por Tests.
- El contador `consecutiveUnknown` vuelve a 0 con cualquier paso que no sea UNKNOWN (`HANDLED_UNKNOWN`) y también después del 3.º, así que el 6.º vuelve a ofrecer. Es la misma regla de WD aplicada en ciclo.
- "Sin contestar" se marca solo si nadie del panel respondió después de `asesorSince`. Es la regla de WD: "si nadie le contesta en 24 horas".
- Se trabaja en **3 rondas de servidor + A4b**, como propuso el Implementador.

**PENDIENTE DE WD (límites de WhatsApp):**
- el texto del botón: 20 caracteres como máximo, y "Atención personalizada" tiene 22;
- el lugar de la opción fija: el menú principal ya tiene los 3 botones máximos;
- el saludo mientras escribe su motivo.
- **A4a ronda 1 ✅ PASA intermedio del Revisor (2026-12-07):** 2910/2910. detectIntent nuevo comparado con el viejo en 939 textos: 0 diferencias fuera de humano. Los textos de buildReply son idénticos.
  - **Condiciones para el PASA final:** AttentionStatus, los 4 límites, isAttentionRequest e INTENT_REPLIES.ATENCION quedan en uso o salen. `noCoverageLocation: any` sale de context.service en la ronda 2.
  - **⚠️ NO SE SUBE A PROD hasta que A4a esté completa:** hoy "quiero hablar con un asesor" recibe "no te entendí", y todavía no existen el menú ni la escalera.
- **WD (2026-12-07):** "1.- atencion personal, 2.- B, 3.- no me gusta detectar 'holas' siento es muy hardcodeado".
  - **Texto del botón:** "Atención personal". La frase escrita y la pestaña siguen siendo "atención personalizada".
  - **Opción fija, B:** el menú principal se queda con sus 3 botones. "Atención personal" se agrega como 3.er botón de `FAQ_AFTER_TOPIC_BUTTONS`, después de cada respuesta de "Tengo dudas", junto a "Tengo dudas 📌" y "Menú Inicial".
  - **Mientras escribe el motivo (WRITING):** no se detecta ninguna palabra. **Todo texto se suma al motivo**, también "hola" y "menú". Solo el botón "Es todo ✅" cambia el estado. En la cola (QUEUED) los escapes siguen como hoy.
- **A4a ronda 2, IMPL LISTO (2026-12-07). Decisiones del Arquitecto:**
  - **A. Un solo detector (§6).** La rama E29 de intents.step ya no se alcanza, porque attentionStep toma la frase antes. Se quita, y también la regla ATENCION de `INTENT_RULES`: la frase solo la detecta `isAttentionRequest`, en attentionStep. Si el type `Intent` pierde ATENCION, `ReplyIntent` deja de hacer falta.
  - **B. Texto sin teléfono:** "Parece que no te estoy entendiendo 🙏 Puedes pedir atención personalizada aquí mismo." Es el texto literal aprobado sin la parte del teléfono, con el patrón de spec-05 ya aprobado por WD.
  - **Desviaciones 1–7, aceptadas:**
    1. un solo stage `ATENCION` y el paso en `attention.status`;
    2. los textos en attentionMessages.constants, para evitar un ciclo;
    3. el waId normalizado;
    4. `lastIntent` "ATENCION";
    5. mientras pregunta, el texto es la respuesta y un botón sigue la escalera;
    6. en WRITING, la media y otros botones se ignoran;
    7. la carrera se suma al motivo.
  - **Deuda nueva:** stats.controller (legado) cuenta `lastIntent === "ASESOR"`; las conversaciones nuevas dicen "ATENCION". Va en su tarea.
  - **ASKING_NAME / ASKING_REASON (decisión del Arquitecto, aplicando el criterio de WD "no me gusta detectar 'holas' siento es muy hardcodeado"):** mientras el bot pregunta, **no se detecta ninguna palabra**. Todo texto es la respuesta. Solo un botón ("Menú", etc.) sale a la escalera. Se le informa a WD; si pide escapes por texto, se agregan reusando `wantsMainMenu`.
  - **Conductas que reportó Tests, con su fuente:**
    1. el contador vuelve a 0 después del 3.º → ya estaba en "Inventario A4a… decisiones" (el ciclo: el 6.º vuelve a ofrecer);
    2. entra a la cola con el 1.er mensaje del motivo → WD aprobó "la solicitud aparece en el panel desde el primer mensaje, con la etiqueta 'Escribiendo…'" (respuesta "me parece bien");
    3. desde el 11.º mensaje del motivo no se suma ni se avisa → **decisión del Arquitecto:** es el tope aprobado en limits, sin respuesta del bot para no repetir mensajes (el criterio de WD en el paso "¿es todo?"). Los mensajes completos siguen en el chat del panel.
- **A4a ronda 2: NO PASA del Revisor por un solo hallazgo.** Se tocó context.service (quitar `noCoverageLocation: any`) sin corregirlo completo, contra la regla de WD de estado-actual.md:75. **Decisión del Arquitecto: opción (a).** Se revierte esa línea: context.service queda sin tocar, y la llave muerta en el type legado no tiene efecto. Corregir context.service completo sigue en su tarea, con updateMessageStatusByWamid atómica y WebhookStatusUpdate.status con nombre.
  - **Punto 2 del Revisor:** manda el punto 7, como aprobó WD ("Escribiendo…" desde el 1.er mensaje). "Queda en la cola" en el punto 2 se lee como el paso a QUEUED.
  - **Punto 3:** ya está escrito arriba, en "Conductas que reportó Tests".
- **A4a ronda 2 ✅ PASA intermedio (2026-12-07):** 2968/2968, y context.service sin tocar. Sigue la ronda 3 (salida a las 24 h, asesorSweep, Atendido, board y migrate:asesor).
- **Ronda 3, arranque (decisión del Arquitecto):**
  - el orden pasa a connectDB → seedCampaignKeywords → startWebhookWorker → **startAsesorSweep** → createApp → listen;
  - si el barrido falla al arrancar, se trata igual que el worker: no escucha y `process.exit(1)`;
  - **no** se agregan manejadores de SIGTERM/SIGINT en esta ronda (hoy no existen). El barrido es idempotente: si Render corta a la mitad, el siguiente tick lo completa;
  - el tick de arranque hace la primera pasada. La limpieza de los 333 sigue siendo `migrate:asesor`, con el OK de WD.
- **Ronda 3, node-cron:** fijado en 4.6.0 exacta; el lock ya resolvía a 4.6.0. Ningún aviso nuevo de audit. `@types/node-cron` 3.0.11 sobra (TS usa los tipos propios de v4): **PENDIENTE DE WD** quitarlo.
- **A4a ronda 3, IMPL LISTO (2026-12-07). Decisiones del Arquitecto:**
  - **A. Aceptada.** asesorSweep solo toca solicitudes del flujo nuevo (`onlyRequests`). La cola vieja (~333) solo sale con `migrate:asesor`, con el OK de WD; así el deploy no libera nada por su cuenta. Mismo constructor, con un parámetro.
    - Efecto aceptado: la cola vieja no se libera al llegar un mensaje, porque `lastUserInteractionAt` se actualiza antes. Hasta migrate:asesor sale como hoy ("menú" o saludo).
  - **B. Aceptada:** `lastPanelReplyAt` se escribe aparte, en paralelo, porque context.service no se toca.
  - **C. Aceptada:** el tablero usa el filtro de la pestaña sin recalcular el vencido. El barrido cada 10 min lo mantiene al día; un desfase de 10 min como máximo es aceptable. Reemplaza el "se filtra igual" del inventario anterior.
  - **D. El orden:** se mantiene.
  - **E. Aceptada:** "Atendido" sobre la cola borra la solicitud (el chat completo sigue en el panel). Sobre "Sin contestar" solo quita la marca.
- **Hallazgos del Revisor, ronda 3:**
  - **H1 (§6):** el id de "Atendido" se valida con `isValidObjectId` de mongoose, como en A1. Salen `OBJECT_ID_HEX_PATTERN` e `isObjectIdHex`.
  - **P2 (decisión del Arquitecto): opción (i).** La liberación al llegar el mensaje también usa `onlyRequests: true`. La cola vieja **solo** sale con `migrate:asesor` (OK de WD), con "Atendido" o con sus escapes de hoy. Ya era así en la práctica (su referencia es `lastUserInteractionAt`, que se actualiza antes), y ahora queda explícito. Si después del primer `--apply` quedan conversaciones viejas en la cola, se puede volver a correr (es idempotente).
- **Barrido cada 10 min (decisión del Arquitecto):** `ASESOR_SWEEP_EVERY_MINUTES = 10`, dentro del rango de 5–15 min que recomendó el especialista.
- **migrate:asesor sin test propio (aceptado):** se conecta a Mongo al importarse, igual que `migrate:funnel`. Sus piezas (filtro, actualización y conteo) están cubiertas. WD lo verifica con la corrida en seco.
- **A4a ✅ PASA FINAL del Revisor (2026-12-07):** 3001/3001. **No sube a prod sin A4b.** Antes de prod: `migrate:asesor` en seco, contarle a WD y correr `--apply` con su OK. (`migrate:funnel` ya está hecho: WD lo corrió en prod, sin nada que acomodar.)

### Inventario A4b (Implementador, 2026-12-07)
- **Decidido por el Arquitecto (técnico):**
  - se aprueba el inventario, con el id interno `asesor` y el label "Atención personalizada" en la pestaña y en la columna;
  - el motivo va cortado a 2 líneas con tooltip, y completo en el diálogo de "Atendido" (en el celular no hay hover, y los clientes no tienen ficha);
  - `waitingLabel` es propio, con `DAY_MS` (pocas líneas, mismo patrón que `daysInStageLabel`; sin librería);
  - FunnelCard se parte (FunnelCardHeader).
- **Riesgo fuera de alcance (deuda, no se toca en A4b):** ChatInput solo deja escribir en stage ASESOR. Una "Sin contestar" ya está en `start`; ponerla a mano en ASESOR la vuelve a meter en la cola sin `attention`, y el barrido no la libera.
  - En la práctica, pasadas 24 h la ventana de Meta ya cerró y solo se puede escribir con plantilla. Si la persona vuelve a escribir, el bot la atiende y puede pedir atención otra vez.
  - Va como deuda, junto con el PATCH legado del stage.
- **Textos del panel A4b, aprobados por WD (2026-12-07, "apruebo"):**
  - pestaña y columna: "Atención personalizada";
  - tarjeta: nombre (o número si no dio nombre); etiqueta "Escribiendo…" / "En espera" / "Sin contestar"; tiempo "Esperando 5 min" / "Esperando 3 h" / "Esperando 2 días"; motivo cortado a 2 líneas; botón "Atendido";
  - diálogo: título "Marcar como atendido"; cuerpo "**{nombre}** sale de Atención personalizada y el bot vuelve a contestarle. Motivo: {motivo completo}."; variante Sin contestar: "**{nombre}** deja de aparecer como Sin contestar."; botones "Cancelar" / "Atendido"; mientras guarda "Guardando…";
  - 409: el texto del servidor, "Esta conversación ya no está en atención personalizada. Recarga el tablero."
- **A4b ronda 1: NO PASA del Revisor (2026-12-07).** Hallazgos: (1) la tarjeta no usa `attention.name`; (2) botones duplicados con FunnelMoveDialog (§6); (3) envío duplicado entre useFunnelAttended y useFunnelMove (§6).
  - **Decidido por el Arquitecto (1):** el nombre se elige en este orden: `attention.name` (el que la persona acaba de dar), luego el nombre del prospecto y al final el número. Es lo que dice el texto aprobado por WD. El mismo orden aplica a la tarjeta y al diálogo.
  - Pendiente de WD (no bloquea): evitar el doble signo en "Motivo: {motivo}." cuando el motivo ya termina en signo.
- **PENDIENTE DE WD:** quitar `@types/node-cron` (no entra en A4b hasta que WD lo confirme).
- **A4b ✅ PASA FINAL del Revisor (2026-12-07).** Corrigió los 3 hallazgos:
  - `cardTitle` es la única función para el nombre;
  - `ui/DialogActions.tsx` es la pieza de botones que comparten los dos diálogos;
  - `ui/useDialogSubmit.ts` es la pieza de envío que comparten los dos hooks.
  - Toolchain: tsc limpio, lint 0 en los 19 archivos y build ok.
  - Sin cambios en el servidor ni en las dependencias.
  - Deuda para una barrida: `FunnelMoveOutcome` y `FunnelAttendedOutcome` pueden ser alias de `DialogSubmitOutcome<T>`.
  - **A4a + A4b suben juntos.** Antes de prod: `migrate:asesor` en seco, conteo a WD y `--apply` con su OK. Después, las pruebas manuales de WD en el panel y en WhatsApp.
- **2026-12-07: WD subió A4a + A4b a prod** (commit hecho; probó todo antes a mano). Los cambios de UI/UX van después, en una ronda aparte con su lista. Falta: `migrate:asesor -- --apply` (el conteo en seco dio 326) y revisar prod.
- **2026-12-07: WD corrió `migrate:asesor -- --apply` en prod.** Después, en la lista de chats, los liberados (con mensajes desde abril) quedaron arriba de los de hoy.
  - **Diagnóstico del Arquitecto (por confirmar):** la lista ordena por `$ifNull[lastMessageAt, updatedAt]` (conversationListPipeline.ts:11). Mongoose pone `updatedAt` = ahora en el `updateMany` (timestamps). Los chats sin `lastMessageAt` suben. No se perdió nada.
  - **Propuesta a WD:**
    1. confirmar en Atlas `{ lastMessageAt: { $exists: false } }`;
    2. `npm run migrate:last-message` (script legado, sin modo en seco; se recomienda (a): correrlo así);
    3. ronda chica para que la liberación no mueva el orden y todo chat tenga `lastMessageAt`.
  - Espera el OK de WD.
- **Ronda UI/UX después del deploy (WD, 2026-12-07, desde su sesión de mensajes):**
  - **Aprobado:** "Sí: aprueba la vista de dos columnas (ficha + chat) en lugar del botón 'Abrir chat'". Se abre desde la tarjeta, sin salir del tablero, y reutiliza FunnelLeadDetail y ChatWindow.
  - **Para después:** etiquetas editables y configurar el pase a humano.
  - **En discusión:** resaltar estado, ciudad y tipo de negocio.
  - **Pendientes de WD:** la ronda chica del orden de la lista, el punto doble en "Motivo:", `@types/node-cron` y si hay más cambios.

### A5: ronda de UI/UX después del deploy (aprobada por WD, 2026-12-07)

**OK final de WD (desde su sesión de mensajes):**
> "1. Sí al bloque 'Datos del prospecto' en la ficha: que muestre lo que el prospecto contestó, como resumen para no leer todo el chat. 2. No resaltar la frase de campaña en el chat. 3. Sí a la ronda chica: que liberar la cola no mueva el orden de la lista. 4. Sí a quitar el punto doble en 'Motivo:'. 5. Sí a quitar `@types/node-cron`. 6. No hay más cambios por ahora. […] que la vista nueva (ficha + chat en dos columnas y el bloque de datos) se vea más amigable, con el estilo nuevo que estamos metiendo en el panel."

Antes había aprobado: "Sí: aprueba la vista de dos columnas (ficha + chat) en lugar del botón 'Abrir chat'". Etiquetas editables y configurar el pase a humano quedan para después.

**A5a: servidor**
1. **Liberar no mueve el orden de la lista de chats.** Las escrituras de la cola de atención no cambian `updatedAt`:
   - `releaseExpiredAttention`, `releaseExpiredQueue` (el barrido y `migrate:asesor`) y `markAttended`.
   - Opción preferida: `{ timestamps: false }` en esas escrituras. El Implementador confirma en el inventario que Mongoose 8 la respeta con updates de pipeline.
   - La lista ya ordena por `lastMessageAt`. Lo que llega de mensajes reales (context.service) no se toca; queda fuera de alcance, es la deuda de corrección completa.
2. **Datos del prospecto en la ficha.** El detalle de `GET /api/funnel/:id` agrega lo que el prospecto contestó:
   - estado y ciudad (nombre del catálogo de cobertura, o el texto de "otro");
   - si tiene negocio, a qué se dedica, antigüedad del negocio, si es su actividad principal, días que abre;
   - monto, plazo y pago semanal;
   - tipo de cobertura.
   - **Minimización (§18 y §23):** el bloque nuevo no agrega nombre completo, ubicación (lat/lng), fotos, comprobante de domicilio ni flags internos. El `displayName` que ya mandan la tarjeta y la ficha desde A1/A2a se queda como está: es el título de la tarjeta (`cardTitle`) y no se repite en el bloque. (Aclarado por el Arquitecto, 2026-12-07, a pregunta de Tests.)
   - Va un DTO propio (`*Dto`), con su mapper y sus tests.
   - Lo que falte sale como `null`, y el panel muestra "Sin dato".
3. **La conversación para la columna del chat.** El panel necesita el `ConversationDto` de esa persona, y el Implementador propone en el inventario la forma más corta. Reglas:
   - `requireAuth`;
   - sin waId en la URL (decisión de A4);
   - se reutiliza el mapper de `ConversationDto`, sin duplicarlo;
   - una ruta nueva nace privada (§23).
4. `npm uninstall @types/node-cron` en server/. El Revisor verifica package.json y lock, que tsc siga limpio y que `npm audit` no empeore.

**A5b: panel**
1. **Vista "Detalles del contacto"** dentro del Embudo, sin salir del tablero. Reemplaza la ventana actual de la ficha para todas las tarjetas.
   - Escritorio: dos columnas. A la izquierda va la ficha (etapa, "Datos del prospecto", campaña, historial, "Mover a…" y, si está en atención, nombre, motivo, "Esperando" y "Atendido"). A la derecha va el chat (se reutiliza ChatWindow).
   - Celular: se apila, o va en pestañas "Ficha" / "Chat".
   - Flecha ← para volver al tablero.
   - Se reutilizan FunnelLeadDetail y FunnelCardDetail y las piezas de ui/ (§6).
2. **Bloque "Datos del prospecto":** el resumen de lo que contestó, con "Sin dato" en lo que falte.
3. **"Motivo:" sin doble signo.** Si el motivo ya termina en `.`, `?`, `!` (o `…`), no se agrega el punto. La regex va en `lib/` (§4).
4. **Estilo nuevo del panel** (Tailwind 4 con `tw:`, los tokens y lucide-react que ya están). Más aire, jerarquía clara y nada de Bootstrap nuevo.

**Textos (los propone el Implementador en el inventario y los aprueba WD antes de editar):**
- el título "Detalles del contacto";
- el título del bloque "Datos del prospecto";
- la etiqueta de cada campo;
- "Sin dato";
- las pestañas del celular.

**Fuera de alcance:** etiquetas, configurar el pase a humano, resaltar palabras, ChatInput fuera de ASESOR, el PATCH legado del stage y context.service.

**Orden:**
1. Tests fija lo actual: escrituras de la cola y `updatedAt`, detalle de `/api/funnel/:id` y orden de la lista.
2. El Revisor manda "foto lista".
3. El Implementador manda el inventario y los textos.
4. WD aprueba los textos.
5. El Arquitecto da el OK de edición.
6. IMPL LISTO → TESTS LISTOS → veredicto del Revisor.

#### Inventario A5 (Implementador, 2026-12-07): decisiones del Arquitecto
- **A5a.1:** se aprueba `QUEUE_WRITE_OPTIONS = { timestamps: false } as const`, privada con TSDoc, en asesorQueue.service, y se usa en releaseExpiredAttention, releaseExpiredQueue y markAttended. Va `timestamps: false` completo, porque con updates de pipeline Mongoose 8.24.8 ignora `{ updatedAt: false }`; Tests lo fija con un test.
- **A5a.2:** se aprueba `FunnelProspectAnswersDto`.
  - **Cambio:** cuando no hay prospecto, `answers` es `null` (no un objeto todo en null), y el panel no muestra el bloque. Un cliente sin prospecto no ve un bloque lleno de "Sin dato".
  - Se aprueba sacar `stateNameOf`, `cityNameOf` y `namesById` a `mappers/coverageNames.mapper.ts`, y las lecturas a `services/coverageNames.service.ts` (§6). prospectPanel.mapper y prospectPanel.service se corrigen completos.
- **A5a.3:** se aprueba `conversation: ConversationDto | null` dentro del mismo `GET /api/funnel/:id`, sin ruta nueva, reutilizando toConversationDto.
- **A5a.4:** se aprueba (WD ya lo aprobó).
- **A5b, la pregunta de las tarjetas sin leadId:** se decide **(b)**. La opción (a) dejaría fuera justo lo que WD pidió: abrir el chat desde "Atención personalizada", donde hay clientes sin persona del embudo.
  - El Implementador manda un anexo con la forma más corta: una ruta privada nueva por `conversationId` (`requireAuth`, Zod con `isValidObjectId`, 404 de dominio) que regresa la misma forma de detalle, o el mismo endpoint aceptando los dos ids.
  - También dice qué tarjetas no tienen ni leadId ni conversationId.
  - Una ruta nueva y privada es decisión técnica (§23); se le avisa a WD.
- **A5b, el resto:** se aprueban los archivos que se crean y se tocan, ChatWindow tal cual, `withClosingPeriod` en lib/text.ts (con su `TextInput` en un archivo de types) y el estilo con `tw:` y los tokens existentes.
- **Textos:** pendientes de WD. También queda pendiente con WD la vista del celular: pestañas (recomendado) o apilado.
- **Anexo A5 (b), decisiones del Arquitecto:**
  - **Ruta privada nueva:** `GET /api/funnel/conversation/:conversationId` con `requireAuth`. Responde la misma forma de detalle `{ card, history, answers, conversation }`.
  - **Renombres genéricos (§6):** `funnelConversationParamsSchema` y `toConversationIdParams`, compartidos con "Atendido". Tests ajusta los imports.
  - **Error nuevo:** `CONVERSACION_NO_ENCONTRADA`, 404. Su texto queda pendiente de WD.
  - **Un solo armador**, `readContactDetail`, en el nuevo `services/funnelDetail.service.ts`.
  - **readCardSupport se mueve** a `services/funnelCardSupport.service.ts`, para evitar un ciclo.
  - **Atención en la ficha:** se lee con `ATTENTION_TAB_FILTER` y `ATTENTION_CONVERSATION_PROJECTION`, y sale null si no está en la cola.
  - **Clientes cargados:** `FunnelCardDto` gana `conversationId: string | null` en todas las tarjetas, con una lectura `$in` en readCardSupport. Así se cumple "todas las tarjetas" de lo aprobado. Un cliente que nunca escribió sigue sin abrir. `attention.conversationId` se conserva, porque es contrato de A4b.
- **WD, 2026-12-07:** "Celular: aprueba tu recomendación, dos pestañas 'Ficha' / 'Chat'". "Textos: aprueba todos, incluido 'No encontramos esa conversación. Recarga el tablero.'" Diseño: "pide pulirlo más… algo más producido, fácil de entender de un vistazo y con la UX optimizada, dentro del estilo nuevo del panel".
  - **A5a (servidor): OK de edición del Arquitecto.**
  - **A5b (panel): espera** a que WD apruebe la propuesta de diseño (jerarquía y subtítulos nuevos).
- **Diseño de A5b, aprobado por WD (2026-12-07):** "WD aprueba la propuesta de diseño completa: 1) la jerarquía tal como la propusiste; 2) los subtítulos 'Ubicación', 'Negocio', 'Historial' y 'Campaña:'; 3) los colores (azul/gris/rojo para atención; verde/ámbar/rojo para cobertura). Luz verde al panel."
  - **Barra superior:** "← Detalles del contacto". A la derecha, "Mover a…" y "Atendido" (este último solo si está en atención), siempre visibles en escritorio. En celular, "Atendido" va como botón grande al final de la ficha, y la barra lleva las pestañas fijas "Ficha" / "Chat".
  - **Columnas:** ficha 40 % y chat 60 %, cada una con su propio scroll.
  - **Encabezado de la ficha:** avatar con iniciales (sin fotos), `cardTitle`, número, la pastilla de etapa y "lleva N días" (las etiquetas que ya existen).
  - **Recuadro de atención**, primero si está en atención: etiqueta y "Esperando N", más el motivo. Colores: azul "En espera", gris "Escribiendo…", rojo "Sin contestar".
  - **3 cuadros:** "Monto", "Plazo" y "Pago semanal" (los textos aprobados), con el número grande.
  - **"Ubicación"** (MapPin): Estado, Ciudad y la cobertura como etiqueta verde/ámbar/rojo. Se reutilizan las etiquetas y colores de lib/coverage.ts.
  - **"Negocio"** (Store): "¿Tiene negocio?", "A qué se dedica", "Antigüedad del negocio", "¿Es su actividad principal?" y "Días que abre". "Sin dato" va en gris suave.
  - **"Campaña:"** como chip.
  - **"Historial"** como línea de tiempo.
  - **Cargando:** siluetas grises (skeleton).
  - Sin `answers` (cliente sin prospecto), no se muestran los cuadros, Ubicación ni Negocio.
  - **Accesibilidad:** objetivos de toque de 44 px como mínimo (`min-h-11`), aria-label en los íconos y foco visible.
  - **A5b: OK de edición del Arquitecto**, después de A5a.
- **Desvíos de A5b (IMPL LISTO), decisiones del Arquitecto:**
  - (1) Se aprueba pasar `onBack` a ChatWindow: en el celular, regresa a la pestaña "Ficha".
  - (2) "Va en:" y "Visita:" ya no salen en la ficha. **Pendiente de WD**: mi propuesta de jerarquía los omitió sin querer, y WD la aprobó sin saberlo. Recomendación: volver a ponerlos como líneas pequeñas en el encabezado.
  - (3) Se aceptan las etiquetas de antigüedad del negocio repetidas en el panel. Servidor y panel se construyen por separado, y es el mismo patrón que los días que abre. Queda como deuda: que el servidor mande las etiquetas.
  - (4) **A5a y A5b se despliegan juntos**, porque el schema del panel exige los campos nuevos.
- **TESTS LISTOS A5a (3056/3056 ×3).** Decisiones del Arquitecto sobre lo que no tenía fuente:
  - Si el estado o la ciudad elegidos del catálogo se borraron después, sale "Sin dato" y no cae al texto de "Otro". Es igual que en "Solicitudes por confirmar"; se queda así.
  - Con "Otro" en los dos, findCoverageNames hace dos lecturas `$in: []`. Es deuda menor, para una barrida: saltar la lectura si la lista va vacía.
  - Deuda (nota del Revisor): la ficha lee la conversación dos veces (completa y con el filtro de atención). Se pueden juntar en una barrida.
- **A5 ✅ PASA FINAL del Revisor (2026-12-07)**, servidor y panel, contra la foto ronda14a5-antes. vitest 3056/3056 ×3; tsc, typecheck, lint, deps y gate en 0; @types/node-cron fuera; `npm audit` sin cambio.
  - **Para subir:** A5a y A5b van juntos. A4 ya está en prod y `migrate:asesor --apply` ya se corrió.
  - **Pendientes:** la decisión de WD sobre "Va en:" y "Visita:"; las pruebas manuales de WD.
- **A5c, corrección chica (WD, 2026-12-08: "Si a las dos, hazlo"):** "Va en:" y "Visita:" regresan como dos líneas pequeñas en el encabezado de la ficha, debajo del nombre.
  - Se reutilizan `stepLine` y `visitLine` de lib/funnelLabels.ts, con sus textos de siempre.
  - Cada línea sale solo si hay dato.
  - Solo panel. Sin tests de client: foto del Revisor → edición → veredicto. Sube junto con A5a y A5b.
- **A5c ✅ PASA del Revisor (2026-12-08).** Cambió un solo archivo (FunnelContactHeader.tsx). Nota que no bloquea: si el patrón de "líneas opcionales" aparece una tercera vez, se saca un componente común. **A5a + A5b + A5c listos para subir juntos.**
- **A5d, bug que reportó WD (2026-12-08), en la columna del chat de "Detalles del contacto":** "las letras se ven transparentes (como grises y no se alcanza a anotar) y no puedo hacer scroll abajo para ver toda la conversacion y poder llegar al input".
  - **Diagnóstico probable del Arquitecto:**
    - (1) el wrapper de la columna (`tw:min-h-0` en FunnelContactView) no es flex ni tiene alto, así que `.chat-window` (flex: 1) crece sin tope y el historial no hace scroll propio;
    - (2) el chat legado (fondo claro #efeae2) hereda el color de texto claro del tema nuevo del Embudo, y las burbujas sin color propio salen grises sobre fondo claro.
  - **Arreglo:**
    - la columna del chat es un contenedor flex con alto completo y overflow oculto, y el historial hace scroll dentro;
    - la caja para escribir siempre queda visible abajo;
    - el chat recupera sus colores legibles, igual que en la pantalla de Chats.
    - Solo panel. Sin cambiar ChatWindow por fuera de lo necesario, y la pantalla de Chats tiene que seguir igual.
  - **Lección:** A5b se entregó sin probarlo en el navegador ("No lo probé en el navegador"). Desde ahora, todo cambio visual del panel se verifica en el navegador antes de IMPL LISTO.
- **A5d ✅ PASA FINAL del Revisor (2026-12-08).**
  - Cambiaron solo FunnelContactView y FunnelChatColumn; la pantalla de Chats no cambió.
  - Lo verificaron en headless con el CSS real. **Falta que WD lo confirme en el panel real** (escritorio y celular).
  - Todo A5 (a, b, c, d) más spec-15 sube junto.

### A6: números de la ficha y "mensajes sin responder" (WD, 2026-12-08)
- WD: "no me gusta como se ven los numeros con ese background… recuerda que tiene que ser algo moderno". También: "necesito que me marque cuando un cliente haya mandado mensaje y que nosotros no lo hayamos revisado (los de atencion personalizada unicamente)".
- **WD ya subió a prod todo A5 y spec-15**: "ya subi todos los cambios anteriores, ahorita necesito hacer esas correcciones para de una vez validar".
- **Aprobado:**
  - probar otro diseño para los números ("1.- okay, vamos a intentarlo");
  - la opción (A) "Sin responder" ("2.- ok"): se marca cuando el último mensaje del chat es del cliente y nadie del equipo le ha contestado desde entonces, y la marca se quita al responderle.
- **Pendiente de WD:** elegir una de las 3 opciones de la maqueta (https://claude.ai/artifact/TiQqNrzGd3UpznWn2THZEa: 1 Franja, 2 Número protagonista, 3 Lista tipo recibo) y aprobar los textos: "N mensajes sin responder" / "1 mensaje sin responder" · "hace N", el contador en la pestaña y "primero las sin responder".
- **WD, 2026-12-08:** "me gusta la opcion 3 de lista tipo recibo. y la opcion de atencion personalziada de los avisos me parece bien. recuerda que tienen que traer el resumen para no revisar el chat completo por fa".
  - **A6a, números:** la opción 3 de la maqueta, "Lista tipo recibo". Etiqueta a la izquierda en muted, valor a la derecha en tabular-nums y semibold, líneas finas `border-line` entre filas. Sin caja, sin borde exterior y sin fondo. "Sin dato" en gris suave.
  - **A6b, sin responder (aprobado con sus textos):**
    - **Regla (decisión técnica del Arquitecto, sobre la definición que aprobó WD):** son pendientes los mensajes **entrantes** de la conversación posteriores a `max(attention.asesorSince, attention.lastPanelReplyAt)`. Las respuestas automáticas del bot no cuentan como respuesta; solo cuenta lo que contesta el equipo desde el panel.
    - Para la cola vieja sin `attention`, el Implementador propone una referencia en el inventario.
    - **Tarjeta:**
      - punto azul con un parpadeo suave (apagado con prefers-reduced-motion) y raya azul a la izquierda;
      - texto "N mensajes sin responder" / "1 mensaje sin responder" · "hace N", con N contado desde el más viejo de los pendientes;
      - "Respondido" en gris si hay 0.
    - **Columna:** primero las que tienen pendientes, de la espera más vieja a la más nueva; luego las demás, en su orden actual.
    - **Pestaña:** el contador muestra cuántas tienen pendientes.
  - **A6c, resumen ("para no revisar el chat completo"):** la forma la propone el Arquitecto y está pendiente de confirmación de WD:
    - la tarjeta muestra el último mensaje pendiente (2 líneas) debajo del motivo;
    - el recuadro de atención de la ficha lista los mensajes pendientes (hasta 5, con hora), para leerlos sin abrir el chat.
- **A6b, precisiones del Arquitecto (preguntas de Tests):**
  - (a) El `count` de la **columna** sigue siendo el total de tarjetas. Solo el contador de la **pestaña** pasa a ser cuántas tienen pendientes (lo que aprobó WD).
  - (b) **Borde:** es pendiente el entrante con `createdAt` **estrictamente mayor** (`>`) que `max(asesorSince, lastPanelReplyAt)`. Uno con la misma fecha no cuenta.
  - (c) La referencia de la cola vieja sin `attention` la propone el Implementador en su inventario y la decide el Arquitecto. Tests fija ese caso cuando quede escrita aquí.
- **Inventario A6 (Implementador): decisiones del Arquitecto.**
  - **A6a:** se aprueba `FunnelLoanReceipt` con `<dl>` (`.rcpt`); se borran FunnelLoanTile y su prop type, y `loanTiles` se renombra a `loanRows`.
  - **A6b:**
    - Se aprueba el pipeline puro `services/attentionPendingPipeline.ts` (una sola agregación con `$or` por conversación), `readPendingByWaId`, el mapper `pendingReference` y `sortAttentionCards`, estable.
    - Lo de la tarjeta de atención pasa a `mappers/attentionCardDto.mapper.ts`, y los types de pendientes a `types/attention.types.ts`.
    - (1) **Índice** `{ waId: 1, direction: 1, createdAt: 1 }` en Message: **sí**. Atlas lo crea en segundo plano; se le avisa a WD.
    - (2) **Contador de la pestaña:** sobre todas las conversaciones de la pestaña. Son pocas (expiran en 24 h), así que el costo se acepta.
    - (3) **Columna:** como ya se leen todas para el contador, primero se ordena por pendientes sobre todas y **después** se corta a 200. Una con pendientes no queda fuera.
    - (4) **Plantillas, recordatorios y el video del comprobante** mandados desde el panel **no** cuentan como respuesta por ahora. Solo cuenta el texto libre del equipo, como ya decidió A4 con `markPanelReply`. Queda como deuda, para que WD decida si deben contar.
    - **Cola vieja sin `attention`:** opción (a). La referencia es el último mensaje saliente; si nunca hubo uno, todos sus entrantes cuentan.
  - **A6c (pendiente de WD):** se aprueba técnicamente lo propuesto: `$push`/`$slice` en la misma agregación, `lastText` en el tablero, `messages` (hasta 5) en la ficha, y los límites en limits.constants y lib/limits. Para lo que no es texto, se reutilizan las etiquetas que ya existen en el panel (`LAST_MESSAGE_LABELS` de lib/conversation.ts: "📷 Foto", "🎤 Audio"…), sin crear nuevas (§6). No se construye sin el OK de WD.
  - **A6b: forma exacta (para los esperados de Tests):**
    - `FunnelAttentionCardDto.pending: { count: number; oldestAt: string } | null`;
    - `count` es la cantidad de entrantes pendientes (≥1);
    - `oldestAt` es el `createdAt` ISO del pendiente más viejo;
    - el campo es `null` cuando hay 0 pendientes.
    - **Orden de la columna:** las tarjetas con `pending ≠ null` primero, por `oldestAt` ascendente (la espera más vieja arriba); después las de `pending: null`, en su orden actual. El sort es estable.
- **A6c, redefinido y aprobado por WD (2026-12-08).** WD explicó el resumen: "si es de alguna parte del funnel, que traiga el resumen del funnel, si trae atencion personalizada… es el resumen de lo que el dijo despues de atencion personalizada… no me gustaria tener que pasar por todo el chat cada vez". Sobre la maqueta (https://claude.ai/artifact/TiQqNrzGd3UpznWn2THZEa, versión 2): "me parece bien de momento. mandalo".
  - **Tarjeta de Atención personalizada:**
    - debajo de la marca de sin responder, **"Pidió:"** con el motivo de la solicitud (`attention.reason`, 3 líneas);
    - **"Después escribió:"** con el último mensaje pendiente (2 líneas, con una raya gris a la izquierda), solo si hay pendientes;
    - sin pendientes, la tarjeta dice "Respondido" y solo muestra "Pidió:";
    - en la cola vieja sin motivo, solo "Después escribió:".
  - **Tarjeta de prospecto del embudo:** una línea con lo que contestó al bot: monto · plazo · ciudad · a qué se dedica, con tabular-nums. Lo que falte se omite, sin "Sin dato".
  - **Ficha, recuadro de atención**, primero:
    - la marca de sin responder;
    - "Pidió" con el motivo completo;
    - "Después escribió" con la lista de pendientes (hasta 5, con hora). Lo que no es texto usa `LAST_MESSAGE_LABELS`.
    - Debajo, "Datos del prospecto" en formato recibo (A6a). El chat completo queda a la derecha, sin cambios.
  - **Textos aprobados:** "Pidió:" y "Después escribió:".
  - **Técnico:** se aprueba lo del inventario: `$push`/`$slice` en la misma agregación, `pending.lastText` en el tablero, `pending.messages` (`{ text, at }[]`, hasta 5) en la ficha, `MAX_PENDING_MESSAGES_LISTED` y `MAX_PENDING_MESSAGES_SHOWN` en los archivos de límites. Si la línea del prospecto necesita campos que la tarjeta no tiene (ciudad, a qué se dedica), se agregan al DTO de la tarjeta con la misma minimización de A5a. §24: todo se pinta como texto de React.
  - **A6c, forma exacta (decisión del Arquitecto, a pregunta de Tests):**
    - `pending.messages: { type: string; text: string | null; at: string }[]`, en **orden cronológico** (del más viejo al más nuevo, como en la maqueta). Con más de 5 pendientes se quedan los **5 más nuevos**.
    - En el tablero, en lugar de `lastText`, va `pending.last: { type: string; text: string | null }`, el pendiente más nuevo.
    - `text` es el texto del mensaje o el caption si lo trae; es `null` si no hay ninguno (foto sin caption, audio, ubicación).
    - El servidor nunca inventa etiquetas. El panel muestra `text`, o `LAST_MESSAGE_LABELS[type]` si `text` es null. Si el `type` no está en la lista, muestra "Mensaje".
- **IMPL LISTO A6: desviaciones aprobadas por el Arquitecto.**
  - (1) La raya azul de la tarjeta usa `border-l-3 border-l-accent`, porque sin Preflight el box-shadow salía "none" (medido).
  - (2) `sortAttentionCards` se llama `sortAttentionConversations`, porque ordena antes del corte.
  - (3) En el recuadro de la ficha se omite "Pidió" si no hay motivo, como en la maqueta (cola vieja). El diálogo de "Atendido" no cambia.
  - **Deuda anotada:** las plantillas, recordatorios y el video enviados desde el panel no quitan la marca de "sin responder".
- **NO PASA A6 (2 hallazgos del Revisor): decisiones del Arquitecto.**
  - **(1) La referencia de la cola vieja, escrita aquí como fuente única.** La opción (a) ya estaba decidida en "Inventario A6", y se escribe completa:
    - Para conversaciones en la pestaña **sin** `attention`, la referencia es el **último mensaje saliente de cualquier tipo**. Si nunca hubo uno, cuentan todos sus entrantes dentro de la ventana del punto (2).
    - **Excepción explícita a "las respuestas automáticas del bot no cuentan":** en la cola vieja la conversación está en stage ASESOR y el bot no contesta. Lo único saliente es lo que manda el equipo desde el panel (texto, plantilla, recordatorio) o el aviso de entrada a la cola. Por eso ahí cualquier saliente sirve de referencia.
    - La regla general de A6b (`max(asesorSince, lastPanelReplyAt)`, donde el bot no cuenta) sigue igual para las que tienen `attention`.
  - **(2) Topes de lectura** (los dos con nombre y TSDoc en `shared/limits.constants.ts`):
    - `MAX_ATTENTION_TAB_READ = 500`: tope de conversaciones de la pestaña que se leen para el contador, el orden y los pendientes. Si se llega al tope, el contador y el orden cubren solo esas 500, ordenadas por `lastUserInteractionAt` descendente.
    - `LEGACY_PENDING_WINDOW_MS = 7 días`: en la cola vieja, el `$match` de Message lleva además `createdAt >= ahora − 7 días`. Nunca se agrupa el historial completo.
    - **Contexto:** WD corrió `migrate:asesor --apply` en prod el 2026-12-07 (se liberaron ~326 y quedaron ~7 de la cola vieja). Aun así, los topes quedan para que el costo no dependa de eso.
  - **Bordes de A6c (fijados por Tests, aprobados por el Arquitecto):** un texto con solo espacios cuenta como sin texto (`text: null`, y el panel muestra la etiqueta del tipo). Un mensaje sin tipo guardado cuenta como `"text"`, que es el default de `Message.type`.
- **A6 ✅ PASA FINAL del Revisor (2026-12-08):** A6a, A6b y A6c, servidor y panel. 3106/3106 ×3; tsc, typecheck, deps, types y build en 0.
  - **Falta:** que WD lo confirme en el panel real (escritorio y celular) y lo suba. Al desplegar, Atlas crea el índice nuevo de Message.
  - **Deuda:** las plantillas, recordatorios y el video del panel no quitan la marca de "sin responder".
- **A6d, bug visual que reportó WD (2026-12-08):** "donde esta el numero de telefono 52XXXXXXXXXX, ahi eso trae como un cuadro raro como 2d que se ve horrible".
  - **Causa (Arquitecto):** el título de la tarjeta (`cardTitle`, con el número cuando no hay nombre) es un `<button>`, y el Embudo usa Tailwind sin Preflight. El botón conserva el borde nativo del navegador (outset), que se nota más cuando está `disabled`.
  - El mismo riesgo existe en otros `<button>` del Embudo sin reset de borde: FunnelCardHeader (el título y el asa), FunnelMoveButton y FunnelAttendedButton.
  - **Arreglo:** todo `<button>` de `components/funnel` y `components/ui` queda sin borde, fondo ni apariencia nativa, con una sola pieza compartida (§6, sin repetir clases sueltas en cada botón).
    - Un estado `disabled` legible: texto en muted y sin cursor de clic.
    - El chat legado (ChatWindow) no se toca.
    - Se verifica en el navegador con un título con número y con uno deshabilitado.
- **IMPL LISTO A6d:** la pieza compartida es `lib/buttons.ts` (`BUTTON_BASE_CLASS`, `BUTTON_BORDERLESS_CLASS` y `BUTTON_FILLED_CLASS`), y la usan los 11 botones de funnel/ y ui/. **Desvío aprobado por el Arquitecto:** el botón relleno de confirmar, deshabilitado, conserva su opacidad en vez del texto gris, porque sobre azul no se leía.
- **A6d ✅ PASA FINAL del Revisor (2026-12-08).** Los 11 botones de funnel/ y ui/ parten de `lib/buttons.ts`. El chat legado y el servidor no cambian. Falta que WD lo confirme en el panel real y lo suba junto con A6.
