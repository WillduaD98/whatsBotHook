# Estado actual del trabajo (punto de retorno después de `/clear`)

**Actualizado:** 2026-12-03 por el Arquitecto. Leer esto primero al retomar.

## Flujo de agentes
`1862 Arquitecto → 1863 Implementador → 1867 Tests → 1864 Revisor → 1862 Arquitecto (resumen a WD)`. Las sesiones se hablan por SendMessage; los nombres de sesión cambian al reiniciar: usar `ListAgents` y la terminal (PID del shell) como referencia. WD aprueba cada diff en el IDE; nadie commitea.

## Arranque obligatorio después de reiniciar (WD, 2026-12-03)
Antes de tocar nada, cada terminal lee **completos**: `CLAUDE.md`, este archivo, el spec en curso y su memoria de rol (`~/.claude/projects/-Users-willdua-Desktop-Inserex-whatsBotHook/memory/`):
- **Implementador (1863):** `implementer-role-learnings.md`, `types-only-in-types-files.md`, `scope-replaced-vs-kept-code.md`, `ide-diff-review.md`.
- **Tests (1867):** `tests-role-learnings.md`, `tsc-excludes-tests.md`.
- **Revisor (1864):** `reviewer-role-learnings.md`, `reviewer-hard-rules-blocking.md`, `reviewer-verify-wd-claims.md`, `reviewer-pasa-notify-architect.md`.
- **Todos:** `no-env-files.md`, `wd-owns-commits.md`, `explain-labels-plainly.md`, `library-specialist-flow.md`.
Después responde al Arquitecto con un **check de arranque** en sus palabras: su rol y a quién entrega, las reglas duras de abajo, la regla de librerías (§13) y qué está esperando. El Arquitecto no despacha trabajo hasta revisar ese check.

## Reglas duras que más se rompieron (ver CLAUDE.md completo)
1. Entrada de funciones = type `*Input` en su archivo de types, **sin excepciones** (§2). Cuentan objetos con type con nombre (`IncomingMessageContext`); handlers de Express y eventos de React si son delgados (§2, §25).
2. **Toda regex en `utils/`** (en el panel, `client/src/lib/`) como constante con nombre + función (§4).
3. **Buscar antes de crear**; duplicar función/type/bloque es **bloqueante** (§6).
4. Concepto del dominio = type con nombre (`WaId`, `CampaignKeyword`, `ClienteStage`…), nunca primitivo suelto.
5. Regla de alcance de WD: lo que el flujo nuevo va a **reemplazar** no se toca; lo que **se queda** se corrige **completo** (archivo tocado = archivo completo).
6. Decisiones de WD se escriben en el spec; nunca se atribuye a WD algo no escrito.
7. **Nadie instala librerías ni arma a mano piezas genéricas** (validar/leer datos de entrada, fechas, CSV, reintentos, logs…); **cada spec nuevo incluye la sección "Librerías evaluadas"** escrita por el Arquitecto. **Nadie instala librerías** (ni las arma a mano si cree que hace falta una): se detiene y avisa al Arquitecto, que consulta al especialista en librerías y decide con WD (§13, desde 2026-12-03).
8. **Todo límite numérico** vive en el archivo de límites de su lado (CLAUDE.md §4, WD 2026-12-03).
9. Nadie lee ni edita `.env`; nadie commitea; todo diff de producción pasa por el IDE de WD.

## Dónde vamos
- **spec-05 (módulo de clientes) — ✅ PASA ÚNICO (2026-12-02).** Cerrado.
- **spec-06 (palabras de campaña desde el panel) — ✅ PASA ÚNICO (2026-12-03).** Cerrado; prueba manual del panel hecha por WD.
- **spec-07 (el webhook procesa todos los mensajes de cada envío de Meta) — ✅ PASA (2026-12-03, ronda 2).** Cerrado.
- **spec-10 (flujo nuevo, tarea 1: cobertura configurable desde el panel)** — **✅ PASA del Revisor (2026-12-03)**: servidor 1735/1735 (aleatorio), cobertura 108/108, classifyCoverage 25/25, tsc/lint/deps 0; panel tsc/lint 0 y build OK; npm audit sin avisos nuevos. El bot actual no se tocó. **Pendiente de WD:** crear la llave de Google (restringida por dominio, solo Maps JavaScript API + Places API (New)) y agregar `VITE_GOOGLE_MAPS_API_KEY` a su .env y a Render; revisar el diff en el IDE; prueba manual (alta de estado, ciudad y un círculo de cada tipo; mover y agrandar; desactivar; ver el registro); deploy servidor + panel **juntos**. WD ya puso la llave y el mapa funciona (2026-12-04). Un solo `.env`: el panel lee `server/.env` (`envDir`, PASA). Se limpia `vite.config.ts` completo (proxy `/graphql` muerto + comentario), aprobado por WD 2026-12-04.
- **spec-08 (tarea 1: eliminar suscripción, consejos semanales y envío masivo)** — escrito 2026-12-03 con las decisiones de WD; todas las decisiones de WD escritas; **PASA único del Revisor (2026-12-03)**: servidor 1570/1570, tsc/lint/deps 0; panel tsc/lint 0 y build OK. **Pendiente de WD:** revisar en VS Code los cambios hechos con script y los borrados con `rm`; prueba manual (la del spec + pantalla de citas con filtro y "—" + un recordatorio de cada tipo); deploy servidor + panel **juntos**; desactivar la plantilla `consejo_semanal_v1` en Meta.

- **spec-11 (flujo nuevo, tarea 2: bot de prospectos parte 1: entrada, filtro, cobertura, calculadora)** — **✅ PASA del Revisor (2026-12-04)**: 2099/2099 en orden aleatorio; tsc, deps y lint en 0. Se sube **junto con la parte 2** (WD, 2026-12-04). **Pendiente de WD:** revisar el diff en el IDE; poner el CAT al final (bloquea el deploy). Siguiente: spec-12 (parte 2); su **primer paso** es borrar completo el onboarding viejo.
- **spec-12 (parte 2: borrar el onboarding viejo, negocio, fotos, nombre, comprobante, cita confirmada desde el panel)** — aprobado y despachado 2026-12-04. Ya no hay spec-13 (INE en la visita, WD). Partes 1 y 2 se suben juntas. **Ronda 3 (prospectos) ✅ PASA del Revisor (2026-12-05)**: 2386/2386, tsc/deps/lint 0, candado 2 = 0. **En curso: ronda 4 = arrastre de `DomainError`** (sección "Arrastre de DomainError" de spec-12, WD: "Corregir ahora, no rompan nada…").
  - Tests ya fijó el comportamiento de piloto, media y errores (2432/2432).
  - El Revisor guardó una copia de antes del cambio para comparar.
  - **Ronda 4 ✅ PASA del Revisor (2026-12-05)**: 2472/2472, tsc/lint/deps 0. Sin cambio de comportamiento, salvo los 2 aprobados por WD: un dato raro en el body de plantilla da 400 DATOS_INVALIDOS, y ENOTDIR en prospectMedia cuenta como "no existe".
  - El Implementador ahora es la sesión `whatsbothook-cd`.
  - **Ronda 5a ✅ PASA del Revisor (2026-12-07)**: 2538/2538, tsc/lint/deps 0; único cambio de conducta ENOTDIR → "no hay imagen" (aprobado WD). `PlantillaBotonInput` queda en español (WD).
  - **Ronda 5b ✅ PASA del Revisor (2026-12-07)**: 2546/2546, tsc/lint/deps 0. Único cambio de conducta, aprobado por WD: una respuesta de error de Meta con forma rara pasa de 409 a 500 (Zod). `MetaErrorResponse` se borró y `whatsapp.types` se corrigió completo.
  - **Ronda 5c ✅ PASA del Revisor (2026-12-07)**: 2551/2551, tsc/lint/deps 0, sin cambio de conducta. La racha se corrigió completa (WD: "B, corregirlo de una vez") y las pausas pasaron a limits.constants.
  - **Ronda 5d ✅ PASA del Revisor (2026-12-07)**: 2565/2565, tsc/lint/deps 0, sin cambio de conducta alcanzable. Las llaves de BD y del DTO del panel quedaron idénticas.
  - **Ronda 5e ✅ PASA del Revisor (2026-12-07)**: `cliente.flow` corregido sin partir (WD "1.- A"); "Cliente" queda como palabra del dominio (WD "2.- si"). 2580/2580, sin cambio de conducta alcanzable.
  - **Ronda 6, CAT por plazo ✅ PASA (2026-12-07)**, con los valores reales de WD (764.8 / 724.4 / 683.9 / 647.6). Ya no bloquea el deploy. Sin gate automático (WD: "de momento no").
  - **✅ spec-12 PASA FINAL del Revisor (2026-12-07)**: rondas 3, 4, 5a–5e, 5f-1 y 5f-2. server: 2595/2595, typecheck, lint y deps en 0; client: tsc 0 y build OK; candado del onboarding viejo: grep 0. **Falta solo lo de WD** (prueba manual de recordatorios, fotos y flujo de prospectos, y deploy de spec-11 y 12 juntos).
  - Historial: ronda 5f. Antes: ronda 5e (partir `cliente.flow`) → 5f (SendOptions/_shared y llamadores; `sendTextAndSave` se une a `sendTextAndLog` y las respuestas del FAQ guardan el messageId de Meta). Aprobado por WD el 2026-12-07 ("si a las 3"). 5f partida en 5f-1 (mecánica) y 5f-2 (bot); el mensaje del asesor también guarda el messageId (WD 2026-12-07). PASA final de spec-12 al cerrar la 5f-2. Los nombres de archivo `renovacion*`/`RenovacionCita` quedan en español como deuda (WD). El especialista ya revisó la 5d (ninguna librería nueva; Zod en readRenovacionSlots), aprobado por WD. PlantillaBotonInput se queda en español; la palabra "Piloto" del dominio no se renombra por ahora (WD, deuda sin fecha).

- **spec-13 (frases de campaña exactas, 120 caracteres) ✅ PASA del Revisor (2026-12-07)**, con la corrección aprobada por WD ("si a las dos": quitar `acceptedPrivacy` y el placeholder corto). server 2651/2651 ×3, typecheck, lint y deps en 0; client tsc 0, lint 0 y build OK. Sin migración. La tarea de leer el `referral` de Meta la rechazó WD. **Falta lo de WD:** revisar el diff en el IDE, registrar la frase del anuncio en el panel, hacer la prueba manual y el deploy.

- **spec-14 (embudo de crédito / CRM): tarea A completa (A1, A2a y A2) ✅ PASA del Revisor (2026-12-07).** Falta lo de WD: IDE, deploy, conteo en seco de `migrate:funnel` y prueba manual. Antes: 2838/2838 ×3, toolchain en 0. El acomodo `migrate:funnel` no se ha corrido; WD ve primero el conteo en seco. Sigue A2 (panel: tablero con Tailwind 4.3.5, lucide-react 1.88.0 y @dnd-kit/core 6.3.1, aprobados). Después vienen B (cartera), C (eventos a Meta) y la tarea de quitar Bootstrap. **Deuda:** mover la etapa y escribir el historial van sin transacción; 2 consultas extra por mensaje; los clientes cargados salen sin nombre.
- **spec-15 (orden de los types) ✅ PASA FINAL (2026-12-08).** Todos los types del servidor viven en `types/`, ninguno en `shared/` (regla nueva de WD en CLAUDE.md §2/§4/§25), y la guardia `types:check` va encadenada a `deps:check`. Falta lo de WD: revisar en el IDE, subir y una prueba rápida. Siguiente: limpiar los 4 archivos legados (whatsapp.service, stats.controller, rateLimit, webhookWorker) y vaciar `APPROVED_DEBT`.
  - **Actualización 2026-12-07 (2):** A4 ya está en prod y migrate:asesor --apply se corrió; el orden de la lista se arregló con migrate:last-message. A5 (vista "Detalles del contacto": ficha + chat, Datos del prospecto, liberar sin mover el orden, "Motivo:" sin doble signo, sin @types/node-cron) ✅ PASA FINAL. Falta: WD decide si regresan "Va en:" y "Visita:", sube A5a+A5b juntos y prueba a mano.
  - **Actualización 2026-12-07:** A2, A3 (Embudo a pantalla completa) y A4 (Atención personalizada: A4a servidor y A4b panel) ✅ PASA FINAL. Falta lo de WD: revisar en el IDE y subir A4a+A4b juntos; `migrate:asesor` en seco con el conteo para WD y `--apply` con su OK; pruebas manuales en WhatsApp y en el panel. Pendientes de WD: el doble signo en "Motivo:" y quitar `@types/node-cron`. Deuda: stats cuenta "ASESOR", corrección completa de context.service, teléfono fijo en paymentReminderPreview.mapper, ChatInput solo en ASESOR, PATCH legado del stage.

- **Tarea de seguridad, después del embudo (spec-14 A completa).** Aprobada por WD (2026-12-07): "me parece bien hacer la tarea para despues de terminal este paso". La BD está en MongoDB Atlas, así que el disco ya va cifrado y la conexión por TLS. Alcance propuesto, que se confirma al escribir su spec:
  1. los 19 avisos de `npm audit` del panel y la vulnerabilidad de mongoose;
  2. fotos y comprobantes a un almacenamiento cifrado y permanente (S3 con SSE-KMS u otro), porque hoy se borran en cada deploy de Render;
  3. cifrado por campo de los datos más sensibles en Mongo (CSFLE o Queryable Encryption de Atlas, o en la app);
  4. límite general de peticiones y sesión más corta (hoy 12 h);
  5. timeouts en las llamadas a Meta;
  6. después, permisos por rol para fotos y comprobantes;
  7. una revisión de seguridad completa, con un agente dedicado.

## Pendiente de deploy (WD, todo junto, con prueba manual)
- spec-02 (reorganización de mensajes) + Fase 2b (arreglos de texto).
- spec-03 tarea 0 (palabras de campaña SURTIR/APLICAR/ASESOR).
- spec-03b (normalización), 2c (créditos servidor + panel, **juntos**).
- spec-06 (servidor + panel **juntos**): menú ☰, Campañas (agregar, repetida, reservada, activar/desactivar), una palabra nueva por WhatsApp.
- spec-07 (solo servidor): prueba manual mandando 3 mensajes muy rápido (texto, texto, foto) → el bot responde a los 3 en orden. **Una sola instancia del servidor.**
- spec-05 (servidor + panel de comprobantes **juntos**). Prueba manual: Soy cliente → Datos para pagar con 6 dígitos; 3 intentos fallidos (texto con horario); Ya pagué + foto; Reenviar + foto nueva (en el panel el anterior queda "regresado" y el nuevo "pendiente"); cliente del piloto: "Ya pagué" y foto directa; panel de comprobantes: listar, filtrar, validar con monto y rechazar (el cliente recibe aviso).

## Siguiente en el plan (`flujo-prospectos-v1.md`, aprobado por WD)
**spec-09 (límites en un solo archivo + borrar `scheduler.service`)** — aprobado y despachado 2026-12-03; **en pausa como deuda** por WD el mismo día (seguimos con el flujo nuevo, tareas 3–5). Login a Zod (+ regex de usuario en `auth.service`) también deuda. Antes: tarea propia (spec-09) para mover todos los límites numéricos a `server/src/shared/limits.constants.ts` y `client/src/lib/limits.ts` (WD, 2026-12-03: "me parece bien lo que propones"; regla ya en CLAUDE.md §4). La deuda de `npm audit` (server y client) va al final (WD).
Orden acordado con WD (2026-12-02): spec-06 ✅ → spec-07 ✅ → 1 (eliminar suscripción y consejos) → 3–5 (cobertura configurable + flujo nuevo; tiran el código viejo que reemplazan) → 2 (seguimiento de campañas), 6 (semáforo), 7 (borrado automático). Lo que se queda se rehace con pruebas primero, justo antes de que una tarea lo necesite.

## Deuda registrada
`normalizeText` → `*Input` con las tareas 3–5 · barrida de funciones de apoyo con parámetros sueltos en tests no tocados · limpieza del panel (21 errores de lint del legado) · `client/src/types.ts` monolítico · `@vitest/coverage-v8` · `WaId` en el resto del repo al tocarse · mensajes de error crudos en pantallas viejas del panel (Stats, Piloto; ChatWindow y PilotoTemplateModal se pagan en spec-08; BulkBroadcast y WeeklyTip se borran en spec-08) · `errorHandler` sin `res.headersSent` · `webhookWorker.readPayload` duplica lectores de utils · `Sidebar.tsx` (función de 99 líneas, `interface`, `as`, regex) · `updateMessageStatusByWamid` no es atómica (lee y luego guarda; dos avisos simultáneos podrían pisarse) — se corrige con `context.service.ts` completo cuando una tarea lo toque (WD, 2026-12-03); en ese momento `WebhookStatusUpdate.status` también pasa a type con nombre · **dato personal en logs:** `scheduleProcessing` (`webhookWorker.service.ts:84-88`) hace `console.error` con el teléfono del cliente (waId) cuando falla el procesamiento (§18/§22; Revisor, spec-07) · tipos con nombre para el id de mensaje de Meta y el `phoneNumberId` en el resto del repo al tocarse (como `WaId`) · `sendTemplateWeeklyTip` sin uso en `whatsapp.service.ts` (657 líneas, 38 errores de lint) — se borra cuando una tarea corrija ese archivo (WD, 2026-12-03) · de spec-08: `mainMenu.flow.ts` sigue escribiendo `subscriptionOfferPending` (se limpia en tareas 3–5), `sendTemplateConsejoSemanal` sin uso, `resolvePublicPath` sin uso en `config/paths.ts`, el PATCH de conversaciones no valida `stage`/`verificationStatus` · `client/src/types.ts`: `WeeklyTip*` y `Conversation.subscriptionStatus` sin uso hasta la tarea del monolito (WD, spec-08) · **`npm audit` en `server/` (WD, 2026-12-03: deuda al final, con lista y solución):** todo viene de herramientas de desarrollo, nada corre en producción. Críticos: `vitest` 3.2.7 (path traversal en `@vitest/mocker`) y su `tinypool` 1.1.1 (prototype pollution → ejecución de código) → solución: `vitest` 5.1.2 (**cambio mayor**: revisar config y tests); `cross-spawn` 7.0.6 vía `eslint` 9.39.5 (inyección de comandos solo en Windows) → solución: actualizar `eslint`/`cross-spawn` a la versión corregida. Moderados: `typescript-eslint` 8.72.2 y su cadena (`minimatch`) → solución: `typescript-eslint` 8.74.0 (cambio menor). Cada actualización pasa por el especialista en librerías y la aprobación de WD. **`mongoose` (alto, `sanitizeFilter` bypass) — dependencia de PRODUCCIÓN** (Revisor, 2026-12-04; ya estaba antes de spec-12). El audit del servidor bajó de 28 a 12 avisos con spec-12; ninguno viene de date-fns/date-holidays. **`npm audit` en `client/`:** 14 avisos previos (8 moderados, 5 altos, 1 crítico), ninguno de Zod (Implementador, 2026-12-03). Incluye `react-router` (alto, **dependencia de producción**), `follow-redirects` (vía `axios`), `cross-spawn` (crítico), `esbuild`, `brace-expansion`. **Hallazgo del Arquitecto (grep, 2026-12-03):** `react-router-dom`, `axios`, `@apollo/client`, `graphql`, `jwt-decode`, `bootstrap` y `@popperjs/core` están en `client/package.json` pero **ningún archivo del panel los usa** → quitarlos elimina varios avisos sin actualizar nada (decisión de WD, con el especialista) · `GET /api/conversations` manda todos los chats sin paginar (WD, spec-08) · 14 timeouts de `whatsapp.service.ts` se mueven a `limits.constants.ts` cuando se rehaga (spec-09) · límites fuera de spec-09 por cascada (WD, opción c): `BENEFICIO_MAX_CARACTERES`/`GANCHO_IMAGEN_MAX_BYTES` (piloto), 5 redirecciones de `media.service`, 200 de `mediaPath`, 8 KB de `fileSignature` → se mueven cuando su tarea toque esos archivos · rarezas de spec-09 (WD: todavía no): rate-limit compartido messages/credits, body grande/mal formado → 500 en vez de 413/400, token con el usuario sin recortar · contador `CoverageCounter` puede quedar 1 arriba si el proceso cae entre reservar y escribir (spec-10; se corrige recontando) · `followUpLevel` en `Conversation`/`context.service` sin uso tras borrar el scheduler (spec-09) · carrera con el tope casi lleno (spec-10): con 8 de 9 activos, dos personas activan el mismo elemento a la vez → la segunda recibe 409 en vez de 200; lo guardado queda bien (WD, 2026-12-04: deuda) · `whatsapp.service.ts` (657 líneas, 38 errores de lint): pasar todos sus envíos a `services/whatsappMessage.service.ts` (nace en spec-11) y borrarlo; hasta entonces el armado de la petición a WhatsApp vive en dos lugares (WD, 2026-12-04, opción C) · `router.service.ts` completo: unas 40 regex a `utils/`, `detectIntent`/`buildReply` partidas, `*Input`, type `Intent` a `types/`, cascada a faq/asesor flow; al hacerlo, "asesor" sale de la intención de pedir persona (WD, spec-11, 2026-12-04) · **archivos que se borran en cada deploy (WD lo confirmó, 2026-12-04):** comprobantes de pago, fotos y documentos de WhatsApp (`storage/private-media`) y lo que se sube desde el panel (`public/uploads`) viven en el disco de Render, que se borra en cada deploy. Solución recomendada: Disk de Render + variable con la ruta. WD: "de momento no hay disk, lo haremos despues" · **pendiente para el expediente del prospecto (tarea 4):** opción de cancelar una solicitud. No va como botón para el prospecto (un toque por error le haría perder fotos y comprobante); va en el panel, donde el equipo marca "canceló" con su motivo, incluido el caso de una visita ya confirmada (WD, 2026-12-04: "si, dejalo como pendiente para el expediente") · **PRIORIDAD ALTA (WD, 2026-12-05, especialista de librerías):** (1) timeouts en `getMediaUrl`/`downloadMedia` (§19/§24), tarea propia porque cambia el comportamiento; (2) fijar versión exacta de `axios` (1.20.0 instalada; todas las anteriores tienen avisos high), `express`, `mongoose` y `multer`, junto con la deuda de `npm audit` · **de la ronda 5a (Implementador, 2026-12-07):**
  - llamadas con parámetros sueltos a funciones no tocadas: `sendButtonsAndLog`, `sendTextAndLog`, `updateConversationState`, `sendFaqMenu` y `sendTemplate`; pasan a `*Input` cuando su tarea las toque;
  - nombres de archivo en español (`ganchoImagen.service`, `pilotoBoton.mapper`, `pilotoTemplates.constants`): van con el renombre del dominio "Piloto".
  - ~~ids `NAV_MENU`/`NAV_FAQ`/`MENU_FAQ` sueltos~~: cerrado en la 5e/5f-2.
  - de la 5f-2 (Implementador, 2026-12-07): `CLIENTE_SOY_BUTTON` sigue en `whatsapp.service` (va con su migración); `router.service.buildReply("SALUDO")` repite el texto del menú principal (va con la corrección de router.service); `stats.controller` tiene literales de stage e intención.
  - de la 5b (Implementador, 2026-12-07): `parseMonto`, `formatMiles` y `formatPesos` en `utils/money.ts` tienen nombres en español; `findClienteWithCredit` devuelve `{cliente, credit}` (dominio clienteCredito); (`MetaErrorResponse` se borra dentro de la 5b; ver spec-12).
 · **condición de despliegue: una sola instancia del servidor** (el worker usa un candado en memoria por teléfono).
- **spec-13, 2026-12-07:**
  - `router.service.ts`: perdió `isClienteText` y sus regex, que se movieron a `utils/textPatterns.ts`. Quedan 4 errores de ESLint del legado en `detectIntent`/`buildReply`. No se corrigen porque ese código lo reemplaza el flujo nuevo (WD 2026-12-01).
  - ~~La señal `acceptedPrivacy`~~: se quitó en la corrección de spec-13 (WD: "si a las dos").
- **spec-14 A6 + A6d ✅ PASA FINAL (2026-12-08).** Números tipo recibo, marca de "sin responder", resumen "Pidió / Después escribió" y botones sin el borde nativo. WD confirmó en local que se ve bien.
- **spec-16 (nombre del cliente del CSV) ✅ PASA FINAL (2026-12-08).** El título en todo el panel es el nombre del CSV o "+52…"; el nombre que dio la persona sale como "Dijo llamarse:". Falta que WD lo pruebe y haga el deploy, y después que vuelva a subir el CSV con NumeroWhatsapp. Siguiente: los 4 archivos legados de spec-15.
- **spec-17 C1 (LeadSubmitted a Meta) ✅ PASA FINAL (2026-12-08).** Falta lo de WD: las variables `META_CAPI_TOKEN`, `META_DATASET_ID` y `META_WABA_ID`, el deploy y verificar en el Administrador de eventos. Siguiente: C2.
- **spec-17 C1b (errores claros + renglón de Meta en la ficha) ✅ PASA FINAL (2026-12-08).** Falta el deploy de WD. Deuda: reenvío manual de eventos fallidos. En curso: borrador de spec-18 (cartera), pendiente de WD.
- **spec-18 B1 (Cartera del semanal) ✅ PASA FINAL (2026-12-08).** Falta lo de WD: deploy, volver a subir el CSV con "Fecha de pago" y "Monto", y las pruebas. **Siguiente:** spec-19 (comprobante rechazado con botón, despachado) y después spec-20 (ajustes de prospectos: fotos y fines de semana, borrador).
- **spec-19 (comprobante rechazado con botón "Atención personal") ✅ PASA FINAL (2026-12-08).** Incluye la corrección del doble punto en el aviso de la cola. **Siguiente:** spec-20 (ajustes de prospectos: días que abre y aviso de fotos), despachado.
- **spec-20 (prospectos: días que abre y aviso de fotos) ✅ PASA FINAL (2026-12-08).** Pendientes de WD: desplegar spec-18, spec-19 y spec-20, más las pruebas manuales. **No hay tarea en curso.**
- **spec-21 (número de crédito de 4 a 10 dígitos, Cartera y bot) — aprobado y despachado, urgente (2026-12-08).**
- **spec-21 ✅ PASA FINAL (2026-12-08).** Listo para subir junto con 18, 19 y 20.
- **spec-22 (Cartera: no deja bajar) — despachado (2026-12-08).**
- **spec-22 ✅ PASA FINAL (2026-12-08).** Se sube junto con 18-21.
- **spec-24 (orillas oscuras en el iPhone en el Embudo y la Cartera) — aprobado y despachado (2026-12-08), en paralelo con spec-23 paso 1.**
- **spec-24 ✅ PASA FINAL (2026-12-08).** Falta la prueba de WD en su iPhone.
- **spec-23 paso 1 ✅ PASA FINAL (2026-12-08).** WD corre el reporte; los pasos 2 a 5 esperan su OK.
- **spec-23 (IA en lugar de 'no te entendí', Anthropic Haiku 5.5) — aprobado y despachado (2026-12-08).**
- **spec-23 IA (Anthropic Haiku 5.5) ✅ PASA FINAL (2026-12-08).** Falta que WD ponga la llave y despliegue; revisión a la semana.
- **spec-23 IA en producción y funcionando (2026-12-08).** Revisión de destinos ~2026-12-15.
- **spec-25 (quitar logs con fugas): aprobado por WD y despachado (2026-12-08).**
- **spec-25 (quitar logs con fugas) ✅ PASA FINAL (2026-12-08).**
- **spec-26 (dependencias, fases 1 y 2): aprobado por WD y despachado (2026-12-08).** La Fase 3 queda para después.
- **spec-27 (recordatorios de la Cartera con plantillas del piloto): aprobado por WD y despachado (2026-12-08).**
- **spec-26 ✅ PASA FINAL (2026-12-08).** Fase 3 (vitest 5, vite 8, eslint del client y @types/node 26) pendiente.
- **Deuda (tests):** app.webhook.test y limits.app.test fallan por timeout (5 s) cuando la máquina está muy cargada; solos pasan. Revisar si conviene subir su timeout o aligerarlos (2026-12-08).
- **spec-27 (recordatorios de la Cartera con plantillas del piloto) ✅ PASA FINAL (2026-12-08).**
- **spec-28 (ubicación del negocio en el panel): aprobado por WD y despachado (2026-12-09).** Parte 1: link "Ver en mapa" y aviso "fuera de la ciudad que eligió" en la ficha del embudo. Parte 2: la ubicación del cliente se guarda y se ve en el chat. Alcance opción A (WD): de `context.service.ts` solo se corrige `saveIncomingMessage`; el resto del archivo sigue como deuda.
- **Deuda (spec-28):** `handleProspectLocation` recibe coordenadas de Meta sin validar (NaN) en el paso de ubicación; validarlas con Zod en la frontera (§17), en su propia tarea (2026-12-09).
- **spec-28 (ubicación del negocio en el panel) ✅ PASA FINAL (2026-12-09).** Deploy servidor + panel juntos; sin migración.
- **spec-29 (eventos a Meta: reenviar el rechazado al volver a "Solicitud completa" y guardar el motivo de Meta): aprobado por WD y despachado (2026-12-09).** Causa del código 100: META_DATASET_ID no era el conjunto de datos de WhatsApp; WD ya lo corrigió en Render.
- **spec-30 (quién mandó el último mensaje, en las tarjetas de "Solicitud completa" y "Cita agendada"): aprobado por WD (2026-12-09).** Se despacha cuando spec-29 tenga PASA.
- **spec-29 ✅ PASA FINAL (2026-12-09).** Deploy servidor + panel juntos; sin migración.
- **Deuda (spec-30):** constante compartida de dirección de mensaje ("incoming"/"outgoing"); hoy está privada en attentionPendingPipeline.ts y suelta en unknownReportPipeline.ts. Propuesta para WD: índice `{waId:1, createdAt:-1}` en Message para acelerar el último mensaje (tablero y lista de chats).
- **spec-31 (confirmar la cita desde el embudo, paso 1 de unificar con "Solicitudes por confirmar"): aprobado por WD (2026-12-09).** Se despacha cuando spec-30 tenga PASA. El paso 2 (quitar la pantalla vieja) va en otro spec cuando WD confirme que el paso 1 funciona.
- **Deuda (spec-30):** `client/src/lib/portfolio.ts:133` repite el formato "1 día / N días" que ahora vive en `daysText` (privada en `lib/funnelLabels.ts`). Unificar cuando una tarea toque portfolio.ts.
- **spec-30 ✅ PASA FINAL (2026-12-09).** Deploy servidor + panel juntos; sin migración.
- **spec-32 (ciudad y zona de cobertura con link "Ver en mapa" en la tarjeta del embudo): aprobado por WD (2026-12-09).** Se despacha cuando spec-31 tenga PASA. Después sigue la racha automática (spec-33), que espera la respuesta de WD sobre el caso de pagar 2 días hábiles tarde.
- **spec-33 (racha automática con los pagos de la Cartera): aprobado por WD (2026-12-09).** Se despacha cuando spec-32 tenga PASA.
- **spec-31 ✅ PASA FINAL (2026-12-09).** Deploy servidor + panel juntos. El paso 2 (quitar "Solicitudes por confirmar") va en un spec aparte. **spec-32 despachado.** Además, WD quiere el borrado de los chats de prospectos que nunca fueron clientes; falta que responda plazo, retención SOFOM, aviso y si se borran también los eventos del webhook.
- **Limpieza de prospectos (futuro spec-34), respuestas de WD (2026-12-09):** "1.- 30 dias para los que no son clientes. 2.- este no es en sistema de originacion, entonces no importa esa ley. 3.- si me parece bien [aviso antes de borrar]. 4.- si [eventos del webhook a 30 días]. 5.- necesito que se guarden para la data analisis los datos de los prospectos que nunca terminaron el embudo, pero no quiero guardar una card vacia". Falta que WD apruebe qué campos van al registro de análisis anónimo.
- **spec-34 (limpieza de prospectos inactivos con registro anónimo de análisis + TTL de 30 días a WebhookEvent): aprobado por WD (2026-12-09).** Se despacha cuando spec-33 tenga PASA.
- **Deuda (spec-32):** `client/src/lib/portfolio.ts:141` y `client/src/lib/conversation.ts:89` repiten el "unir partes con \" · \"" que spec-32 deja como función compartida. Unificar cuando una tarea toque esos archivos.
- **spec-32 ✅ PASA FINAL (2026-12-09).** Deploy servidor + panel juntos. **spec-33 despachado.**
- **Deuda (test intermitente, 2026-12-09):** `app.webhook` (y una vez `incomingMessage.funnel`) falla a veces en orden aleatorio y pasa al repetir. Lo vieron el Implementador en spec-32 y spec-33. Investigar en una tarea propia: probablemente es estado compartido entre tests.
- **spec-33 ✅ PASA FINAL (2026-12-09).** Deploy HOY, por la fecha de arranque 2026-12-09. **spec-34 despachado.**
- **Deuda (spec-33):**
  - el logger enmascara las corridas de dígitos dentro de los ObjectId (paymentId parcial en los logs); no enmascarar ids conocidos o loguearlos con prefijo;
  - el `.lean<Pick<CreditPaymentLean,"numeroCredito">[]>()` del barrido debería tener un type con nombre.
- **Idea de WD en evaluación: bloqueo de morosos y sospecha de fraude (futuro spec-35).** El Arquitecto propuso:
  - un botón "Bloquear" con motivo;
  - pasar a Perdido y cancelar la visita;
  - un mensaje neutro del bot;
  - no mandar el evento a Meta;
  - excluirlos del borrado de spec-34;
  - un sello en la tarjeta;
  - la detección automática por teléfono de los morosos de la Cartera.
  Espera 4 respuestas de WD.
- **spec-35 (bloqueo de morosos y sospecha de fraude): respuestas de WD (2026-12-09).** "1.- mensaje neutro. 2.- me gustan esas dos opciones. 3.- si. 4.- de forma manual. 5.- necesito poder modificar por que [...] si el aviso de meta hubiera entrado a ese prospecto que completo, le hubiera mandado a meta que mas clientes asi". Falta resolver con WD el punto 5: un evento ya enviado a Meta no se puede borrar.
- **spec-34:** WD aprobó la exclusión desde cita en adelante, que cuenten los mensajes del equipo y subirlo apagado. **OK de edición dado.** Para spec-35, WD también aprobó ("me parece bien") mandar a Meta los eventos "Aprobado" y "Crédito colocado".
- **Corrección (2026-12-09):** "mandar a Meta 'Aprobado' y 'Crédito colocado'" **no** va en spec-35. Ya es **C2 de spec-17**: `QualifiedLead` solo se mide y nunca se optimiza; `Purchase` es la meta para optimizar. WD pidió fundamentar todo lo de Meta. **No hay forma documentada de borrar un evento ya enviado** (búsqueda del 2026-12-09).
- **Deploy (2026-12-09, commit 62f04ec):** spec-29 a spec-33 subidos. Pendiente: que WD pruebe el reenvío del evento a Meta (y vea "Enviado" o el detalle del error). spec-34 empieza a editar sobre el árbol limpio.
- **Deuda (spec-34):** un `Prospect` o `FunnelLead` sin `Conversation` nunca entra al barrido de limpieza, porque el universo sale de `Conversation`. Revisar si existen huérfanos y cubrirlos en una tarea propia.
- **spec-34 ✅ PASA FINAL (2026-12-09).** Deploy servidor + panel juntos. El borrado sale apagado (`PROSPECT_PURGE_ENABLED`). Se pagó la deuda de spec-11: `whatsapp.service.ts` ya no existe.
- **Deuda (spec-34):**
  - **`npm audit`: 2 vulnerabilidades críticas en mongoose**, ya existentes. Hay que actualizar mongoose en una tarea propia, con el especialista en librerías y la aprobación de WD (§13);
  - el test intermitente `app.webhook` se demora 5 s bajo carga.
- **spec-35 (bloqueo de morosos y fraude): escrito.** Tiene 2 confirmaciones pendientes de WD (el texto del mensaje neutro y que la detección automática actúe solo en una solicitud nueva). Se despacha después del commit de spec-34.
- **spec-34 commiteado. spec-35 despachado.**
- **spec-35: WD respondió las 2 preguntas pendientes (el mensaje neutro una vez cada 24 h y se avisa al cancelar una visita confirmada). OK de edición dado.**
- **Pendiente para WD:** ¿usa más de un número de WhatsApp Business? Si sí, hace falta una tarea para que los envíos del panel salgan por el número con el que habló el cliente (hoy salen por el número por omisión).
- **spec-35: PASA del Revisor (ronda 2).** NO se sube hasta que WD decida los textos, el rebloqueo automático y los días mínimos de atraso. Deuda: `prospectVisitConfirmation.flow.ts:57` debe usar `panelActor`.
- **Meta (2026-12-09):** WD: "ya se debugeo". La falla era `META_WABA_ID` (subcódigo 2804115). Falta que confirme que la tarjeta dice "Enviado". **Nuevo pedido de WD:** integrar "Solicitudes por confirmar" al embudo (spec-31 paso 2) y ver los comprobantes de pago acumulados desde la Cartera. Se le propuso; espera su aprobación.
- **spec-36 ("Por confirmar" en el embudo y quitar la pantalla vieja) y spec-37 (comprobantes en la Cartera y quitar la pantalla vieja): aprobados por WD (2026-12-09).** Orden: cerrar spec-35 (preguntas a WD; "Conexión Remote Desktop en Mac" NO es su agente móvil y el móvil no aparece sin Remote Control) → spec-36 → spec-37. WD: "cualquier pregunta, se la mandas a mi agente mobile".
- **spec-35 ronda 3 (2026-12-10):** el desbloqueo manual gana y, si sigue con atraso y pide crédito, queda una marca de atención (WD). Los días de atraso se quedan con la pestaña "Atrasados" (ya aprobado). Los textos del bloqueo y de spec-36 se le mostraron completos a WD, porque no los había visto.
- **Textos de spec-35 y spec-36 aprobados por WD (2026-12-10).** spec-35 espera el PASA del Revisor en la ronda 3. **spec-38** (motivo de perdido "No cumplió condiciones") está escrito; va después del commit de spec-35, junto con spec-36 o en una tarea propia.
- **spec-35: ✅ PASA FINAL (2026-12-10).** Listo para el commit y el deploy de WD (servidor y panel juntos). **Deuda nueva:** el flake de `app.webhook` sale más seguido (de 2 a 3 veces en 3 corridas). Tests prepara una propuesta de solo lectura y va como tarea aparte con WD.
- **Flake de app.webhook, diagnóstico de Tests (2026-12-10):** cada uno de los 29 casos vuelve a importar toda la app (resetModules), y la app creció. No es un bug de producción. Propuesta: importar una vez por ambiente con beforeAll (4 imports en vez de 29), solo en el test y sin cambiar esperados. Espera la aprobación de WD.
- **Flake (2026-12-10):** WD decidió dejarlo como está. En la corrida del Arquitecto también se cayó por timeout de 5 s el PRIMER caso de `incomingMessage.funnel.test.ts` (5276 ms). Es el mismo patrón de carga en frío; se le informó a WD.
- **2026-12-10:** WD hará un solo commit con todo, más adelante: "hay imágenes que están llegando a prod y al subirlo se van a borrar". **spec-36 y spec-38 con OK DE EDICIÓN**, encima de spec-35 sin commit. **Riesgo para WD:** los medios que se borran al desplegar significan que el disco de Render no es persistente; los comprobantes se pierden en cada deploy. Va como tarea aparte. Pendiente de WD: el scroll de columnas largas en el embudo.
- **spec-36 + spec-38 + columnas largas: ✅ PASA FINAL (2026-12-10).** Van en el commit único de WD, junto con spec-35. **spec-37 con OK DE EDICIÓN.**
- **Deuda spec-37:** `readScopedProofs` (unlinked) lee todos los comprobantes al abrir "Sin crédito ligado" (`proofLink.service.ts:110`). Hoy está bien; si crece, va en una tarea aparte.
- **spec-37: ✅ PASA del código (2026-12-10).** Faltan los textos de WD. Va en el commit único con spec-35, spec-36 y spec-38. Deuda: `proofOwnerFilter` con dos ramas; la lectura completa de "Sin crédito ligado".
- **spec-37: textos aprobados por WD (2026-12-10).** Queda listo para el commit único de WD con spec-35, spec-36, spec-37 y spec-38.
- **Pendiente viejo de spec-19:** WD aprobó el botón "Atención personalizada" (22 caracteres), pero Meta permite como máximo 20, así que el código usa "Atención personal", marcado como pendiente de WD (`shared/paymentProof.constants.ts:25`). Se le preguntó a WD el 2026-12-10.
- **spec-37: ✅ PASA FINAL (2026-12-10).** spec-35, spec-36, spec-37 y spec-38 están listos para el commit único de WD.
- **spec-19, botón:** WD confirma "Atención personal" (2026-12-10). Solo se actualizó el comentario de `shared/paymentProof.constants.ts:25`.
- **2026-12-10, WD prioriza actualizar mongoose ("siento es prioridad").** `npm audit`: 4 críticas y 1 moderada. En producción: mongoose 8.24.13 / mongodb 6.20.0, con SRV GHSA-qmhq-mh7j-xr7c (<7.8.0) y timeout GHSA-77w5-j825-v4qm (<6.22.0); npm propone mongoose 9.13.4 (salto de versión mayor). Solo en desarrollo: vitest y tinypool (npm propone vitest 5.1.2, también mayor). Se consultó al especialista en librerías; nada se instala sin WD.
- **spec-39 (mongoose 9.13.4 y vitest 4.1.12) escrito (2026-12-10).** Espera la aprobación de WD para instalar. Va en un commit propio, después del de spec-35 a spec-38.
- **spec-39 APROBADO por WD (2026-12-10).** Su URI es `mongodb+srv://`, así que el crítico de SRV aplica; Atlas 8.0.4. Fase de solo lectura despachada; la edición espera el commit de spec-35 a spec-38, para que la actualización vaya en un commit propio.
- **Commit d3e5737 de WD (2026-12-10):** spec-35 a spec-38. El árbol quedó limpio, salvo docs. **spec-39 con OK DE EDICIÓN e instalación** sobre d3e5737.
- **spec-39: ✅ PASA FINAL (2026-12-10).** `npm audit` en 0. Listo para que WD lo suba en un commit propio. Deuda: nota de vitest 4 sobre `restoreAllMocks` en la guía de Tests.
- **Nuevo pedido de WD (2026-12-10):**
  - (1) los errores exactos al mandar un recordatorio;
  - (2) el teléfono en la tarjeta de la Cartera;
  - (3) el número de pago y el saldo, y un apartado de Renovaciones;
  - (4) volver a subir el CSV marca como atrasados pagos ya cubiertos.

  Hallazgos del Arquitecto:
  - (1) el webhook lee `statuses` solo como `{wamid, status}` y NO lee `errors[]`; el panel muestra el fallback genérico de `useDialogSubmit`;
  - (4) spec-18 regla 1: un CSV con otra fecha cierra el pago abierto con `closedBy: CSV` y abre uno nuevo, así que una fecha vieja reabre un pago ya cubierto.

  Plan propuesto a WD; espera sus respuestas.
- **WD (2026-12-10):**
  - **Recordatorios:** quiere ver si el recordatorio que manda desde la Cartera llegó o no, porque nunca abre el chat.
  - **Teléfono:** "okay", editable desde la tarjeta.
  - **Pagos, saldo y Renovaciones:** "me parece bien la propuesta", con las columnas Pagos totales, Pagos realizados y Saldo, y Renovaciones con 2 pagos restantes o menos.
  - **CSV que no regresa pagos ya cubiertos:** "me parece bien".
  - **Nuevos pedidos:** reparar los pagos que borró el CSV sin mandar la confirmación; los comprobantes viejos pendientes, sin mandar mensajes; eliminar un comprobante sin el aviso de rechazo, con doble confirmación.
  - **Hallazgo del Arquitecto:** "Pago físico" (`registerPhysicalPayment`) no le manda nada al cliente, así que sirve para reparar hoy.
- **spec-40, spec-41 y spec-42 escritos y aprobados por WD (2026-12-10:** "1.- descartar. 2.- sí, 3.- ok"). En ese orden. spec-40 despachado a solo lectura. WD debe subir spec-39 en un commit propio.
- **spec-39 subido por WD (commit d50e49f).** **spec-40 con OK DE EDICIÓN y textos aprobados.**
- **spec-43 (horarios sin huecos y prospectos cerrados) escrito y aprobado por WD (2026-12-10).** El horario sale de `CLIENTE_CONTACT_HOURS`. Va después de spec-40.
- **spec-42 suma "🔥 Racha N" en la Cartera** (aprobado por WD 2026-12-10).
- **spec-40 PASA FINAL (2026-12-10).** Sigue spec-41. Hay un segundo flake (incomingMessage.funnel) junto al de app.webhook.
- **spec-41:** WD decidió 1A (el 409 solo con otro nombre), 2A (lo editado a mano gana sobre el CSV) y aprobó los textos. spec-40 y spec-41 se suben en un solo commit.
- **spec-41 PASA FINAL (2026-12-10).** WD sube spec-40 y spec-41 en un solo commit. Sigue spec-42 (con la racha en la Cartera).
- **spec-44 (aviso por "No cumplió condiciones") escrito y aprobado por WD (2026-12-10).** Va después de spec-42 y spec-43. El texto del reporte de spec-42 lo eligió el Arquitecto (WD: "no sé").
- **spec-42 PASA FINAL (2026-12-10).** spec-40, 41 y 42 pendientes del commit de WD. Sigue spec-43.
- **spec-43 PASA FINAL (2026-12-10).** Sigue spec-44.
- **spec-44 PASA FINAL (2026-12-10).** spec-40 a 44 tienen PASA y esperan el commit de WD. Cola vacía; lo siguiente que se recomienda es el disco de Render.
- **spec-45 (regresar una cita y Reagendar) escrito como propuesta (2026-12-10)**, a partir del bug que reportó WD. Espera la aprobación de WD.
- **spec-45 aprobado por WD (2026-12-10).** Va al inventario y a la foto.
- **spec-45: OK DE EDICIÓN (2026-12-10).** Script de datos atorados → spec-45b.
- **spec-46 (monto y frecuencia al colocar) aprobado por WD (2026-12-10).** En cola después de spec-45.
- **spec-45 PASA FINAL (2026-12-10).** Siguen spec-45b (el script) y luego spec-46.
- **spec-45b PASA FINAL (2026-12-10).** Sigue spec-46.
- **spec-46: OK DE EDICIÓN (2026-12-10).**
- **spec-46 PASA FINAL (2026-12-10).** spec-45, 45b y 46 esperan el commit de WD. Cola vacía; lo siguiente que se recomienda es el disco de Render.
- spec-45b: WD decidió no correrlo; se queda en el código.
- **spec-47 (auditoría de seguridad, solo lectura): plan escrito (2026-12-10).** Pendiente de enseñárselo a WD.
- **spec-47 aprobado por WD con el agregado 14 y despachado al Revisor (2026-12-10).**
- **spec-47: el reporte de la auditoría llegó (2026-12-10):** 4 altos, 8 medios, 14 bajos. Pendiente de que WD decida.
- **spec-48 (arreglos de seguridad 1: A4, A3, M4 y M6): plan escrito (2026-12-10).**
- 2026-12-10 spec-48 APROBADO por WD (A4 + A3 + M4 + tope diario de 300 MB por número); despachado: inventario del Implementador y foto del Revisor. Pendiente de WD: el texto del aviso con RATE_LIMITED.
- 2026-12-10 spec-48 PASA (A4 + A3 + M4 + tope diario de 300 MB por número). 4632/4632. Pendiente: el texto de WD para el 429 de plantillas; deploy de servidor y panel juntos; WD revisa TRUST_PROXY=1 en Render.
- 2026-12-10 spec-48 PASA FINAL: WD aprobó el texto del 429 de plantillas. Listo para deploy (servidor y panel juntos; TRUST_PROXY=1).
- 2026-12-11 spec-49 APROBADO por WD (sesión fija de 1 h; botón que cierra las sesiones de todos; chat como WhatsApp, de 50 en 50; tope del bot de 20 mensajes por minuto por número). Despachado.
- 2026-12-11 spec-49 PASA FINAL (sesión fija de 1 h + botón que cierra las sesiones de todos; chat de 50 en 50; estadísticas con tope de 500; tope del bot de 20 mensajes por minuto). 4680/4680. Deploy junto con spec-48.
- 2026-12-11 WD confirmó TRUST_PROXY=1 en Render ("agregue el proxy en env con valor 1") y que el login funciona.
- 2026-12-11 spec-52 APROBADO por WD (el bot ya no revela cuántos dígitos tiene un número de crédito; el largo equivocado cuenta como intento). Despachado.
- 2026-12-11 spec-52 PASA FINAL (el bot ya no revela cuántos dígitos tiene un número de crédito). 4689/4689. Deploy: solo el servidor. TRUST_PROXY ya confirmado por WD.
- 2026-12-11 spec-53 APROBADO por WD (2 recordatorios a prospectos atorados en Calificando: a las 3 h y a las 23 h). Despachado.
- 2026-12-11 spec-51 APROBADO por WD: corregir todos los usos de la opción obsoleta `new` (no solo callar el aviso). Va después de spec-53.
- 2026-12-11 spec-54 (alta de clientes por asesor) diseñado: QR + reenvío del asesor, sin usuarios de panel. WD: "lo dejamos como tarea proxima". Faltan 3 respuestas de WD.
- 2026-12-11 spec-53 PASA FINAL (recordatorios a prospectos atorados: 3 h y 23 h). 4807/4807. Deploy: solo el servidor. Sigue spec-51.
- Backlog: sacar `ClaimedEvent` (webhookWorker) a types/ con su type lean o hidratado; es la deuda que queda en APPROVED_DEBT.
- 2026-12-11 spec-51 PASA FINAL (se corrigieron los 23 usos de la opción obsoleta `new` de Mongoose; 0 avisos). Deploy: solo el servidor.
- 2026-12-11 spec-50 (recordatorios automáticos de pago) con las respuestas de WD; faltan 7 aclaraciones. spec-54 (alta por asesor) va después, por decisión de WD.
- 2026-12-11 spec-50 (recordatorios automáticos de pago) APROBADO por WD; despachado a inventario.
- 2026-12-11 spec-50 E1 PASA FINAL (calendario único y Días inhábiles, 4860/4860). E2 en edición.
- 2026-12-11 spec-50 E2 PASA FINAL (4916/4916). E3 en edición.
- 2026-12-11 spec-50 E3 PASA FINAL (barrido automático, bitácora, reporte; 5041/5041). E4 (pestaña Atrasados en días hábiles) a inventario.
- 2026-12-12 spec-50 E4 PASA FINAL ("Atrasados", días de atraso y bloqueo de moroso en días hábiles; 5063/5063). spec-50 completo. spec-54 en pausa por decisión de WD.
- Backlog: el texto "Vencido el…" del panel usa el reloj del navegador (client/src/lib/portfolio.ts:195); pasar el dato en el DTO del renglón.
- 2026-12-12 WD aprueba spec-50 E4 ("Me parecen bien"); él hace commit y deploy. Nada nuevo despachado; spec-54 en pausa.
- 2026-12-14 spec-55 (niveles y gancho de renovación) APROBADO por WD; E1 (catálogo de niveles) con OK DE EDICIÓN.
- 2026-12-14 spec-55 E1 PASA FINAL (catálogo de niveles en el panel; 5180/5180). Sigue E2 (gancho automático).
- 2026-12-14 spec-55 E2 PASA FINAL (gancho de renovación automático; 5243/5243). Sigue E3 (estados de la cita y subida de nivel); falta el nombre del estado de control.
- 2026-12-14 spec-55 E3a PASA FINAL (estados de la cita y subida de nivel; 5292/5292). E3c en edición.
- Backlog: 5 copias viejas de REJECTION_STATUSES en client/src/lib/ → readRejectableSchemaResponse (spec-55 E3c) cuando se toquen.
- 2026-12-14 spec-55 E3c PASA FINAL (cita abierta en el bot, "Cambiar fecha", reagendar en el panel con aviso; 5333/5333). Sigue E3b (captura del crédito nuevo; falta reformular con WD qué fuente manda). Propuesta a WD pendiente: recordatorio de visita de prospectos (no-shows).
- **Prospectos que no llegan a la visita (2026-12-14):** WD: "no, de momento no ahgamos nada al respecto. sigamos con lo que estabamos haciendo". La investigación quedó entregada en el chat. Hipótesis de WD pendiente de revisar: prospectos del fin de semana que se enfrían para el lunes.
- 2026-12-14 spec-56 (Número de cliente) en BORRADOR, con el inventario del Implementador; esperando decisiones de WD. spec-55 E3b va después de spec-56.
- 2026-12-15 spec-56 APROBADO por WD ("mandalo"). E1 (número de cliente y la primera carga con vista previa) despachada: foto del Revisor y luego edición.
- **2026-12-15, PUNTO DE RETORNO (WD hace /clear a todas las terminales):** el detalle está en spec-56, secciones "Formato del CSV nuevo" y "Punto de retorno".
  - spec-56 E1a (vista previa del número de cliente): IMPL LISTO R1; faltan TESTS LISTOS R1, la revisión R2 y que WD apruebe sus textos y la tabla de columnas del CSV nuevo.
  - Después siguen E1b, E1c, E2 y E3 de spec-56, y luego spec-55 E3b.
  - Sesiones: Arquitecto `whatsbothook-be`, Implementador `whatsbothook-cd`, Tests `whatsbothook-fe`, Revisor `whatsbothook-ed`.
  - Protocolo: foto del Revisor + inventario → decisiones y textos a WD → OK DE EDICIÓN → IMPL LISTO → TESTS LISTOS → PASA → reporte a WD.
- 2026-12-15 spec-56 E1a PASA FINAL (vista previa del número de cliente; 5389/5389). No se despliega sola. Sigue E1b.
- 2026-12-15 spec-56 E1b-2 TESTS LISTOS (5412), espera al Revisor. WD aprobó el candado in-house y los textos de Aplicar. Sigue E1b-1 (candado), después E1b-3 (panel).
- 2026-12-15 spec-56 E1b-2 PASA (aplicar en el servidor; 5412). Sigue E1b-1 (candado) y después E1b-3 (panel).
- 2026-12-15 spec-56 E1b-1 PASA (candado; 5483). Sigue E1b-3 (panel). Pendiente de WD: cómo cuenta "Se actualizaron".
- Backlog (tarea propia después de spec-56): ~15 pantallas del panel muestran "Failed to fetch" si se cae la red; pasarlas a ApiResponseError + errorMessage de la pantalla.
- 2026-12-15 spec-56 E1b-3 PASA: E1b completa (5483). Sigue E1c; deploy E1a+E1b+E1c juntos. Pendiente de WD: conteo de "Se actualizaron".
- 2026-12-15 spec-56 E1c-1 PASA (traducción en el servidor; 5512). Sigue E1c-2 (panel). Backlog: partir portfolio.mapper (349 líneas en crudo, ESLint 0).
- 2026-12-15 WD aprobó los textos NumeroCredito/NumeroCliente en todo el panel. E2: el bot reconoce por WhatsApp en "Soy cliente" y pide el NumeroCliente solo si el WhatsApp no está registrado.
- 2026-12-15 spec-56 E1 COMPLETA (E1a+E1b+E1c PASA; 5523). Lista para deploy junto con lo pendiente. Sigue E2.
- 2026-12-15 WD aprobó los textos de spec-56 E2 ("número de cliente" en el bot; mensaje de crédito no activo). E3b: el crédito viejo siempre liquidado antes de renovar.
- 2026-12-15 spec-56 E2 PASA (bot reconoce por WhatsApp; 5543). Deploy E1+E2 juntos. Siguen E3 y spec-55 E3b.
- 2026-12-15 spec-56 E3 descartada: nivel y racha ya son por persona. spec-55 E3b: inventario listo, 5 preguntas a WD.
- 2026-12-15 WD aprobó spec-55 E3b completa (captura al marcar Renovado; protecciones; textos). Despachada.
- 2026-12-15 spec-55 E3b-1 PASA (protección 2 + racha por persona; 5552). Sigue E3b-2.
- 2026-12-15 spec-55 E3b-2 PASA (captura en el servidor + cotización; 5587). Sigue E3b-3 (panel). Pendiente de WD: freno de cotización A/B.
- 2026-12-15 spec-55 E3b COMPLETA (E3b-1/2/3 PASA; 5589). Listo para deploy junto con spec-56 E1+E2.
- 2026-12-15 spec-57 (partir archivos grandes) en BORRADOR por pedido de WD; inventario despachado. Edición después del commit de WD.
- Corrección (spec-57): la nota del backlog "partir portfolio.mapper (349)" era del archivo de test; el mapper tiene 250 líneas y ya está partido. Se cierra esa nota.
- 2026-12-15 spec-57 = limpieza de los 19 errores legados de lint:all del servidor (WD: "dale"). Archivos al borde: se parten cuando se toquen.
- 2026-12-15 spec-57 PASA (limpieza legada: lint:all del servidor en 0; scripts viejos borrados; 5591). Deploy: solo el servidor, sin pasos especiales.
- 2026-12-15 spec-58 (limpieza del panel) abierto por WD; inventario despachado.
- 2026-12-15 spec-58 cerrado sin cambios (panel limpio; WD no quiere reglas nuevas en la config). Se mide la deuda legada del servidor.
- 2026-12-15 spec-59 (últimos restos de deuda legada): medido; propuesta a WD.
- 2026-12-15 WD: spec-59 solo con ClaimedEvent + borrar server.ts; los 2 límites a backlog. Luego, ningún trabajo nuevo.
- 2026-12-15 spec-59 reducido por WD (B): solo borrar server.ts + 3 referencias. Backlog: webhookWorker completo (ClaimedEvent, *Input, Zod en readPayload, el cron de 5 s) y los 2 límites sueltos.
- 2026-12-15 spec-59 PASA. Fin de la tanda: WD sube spec-57 + spec-59 y deja esta versión corriendo. No hay nada en curso.
- 2026-12-16 WD sube el CSV nuevo sin Saldo. Quedan en backlog, si WD los pide: (1) que una celda Saldo vacía conserve el saldo del sistema (WD: "de momento no"); (2) que nivel y renovaciones del CSV solo apliquen a clientes nuevos (pendiente de que WD elija A/B).
- 2026-12-16 spec-60 (confirmar "mismo cliente" en la vista previa del CSV) APROBADO por WD. Inventario despachado. WD no aplica el CSV hasta tenerlo.
- 2026-12-16 spec-60 E1 PASA (servidor; 5612). Sigue E2 (panel).
- 2026-12-16 spec-60 COMPLETA (E1+E2 PASA). Deploy servidor+panel; luego WD aplica el CSV. Backlog: casillas durante "Aplicando...", "Fila n" vs renglón de Excel.
- 2026-12-16 spec-61 (disco de Render, opción A) aprobado por WD; inventario despachado; WD hace el setup de Render en paralelo.
- 2026-12-16 spec-61 PASA (disco de Render). Deploy del servidor después de tener el disco y MEDIA_ROOT en Render.
- 2026-12-17 spec-62 ("número de concepto") aprobado por WD; inventario despachado. WD edita las 5 plantillas en Meta.
- 2026-12-17 spec-62 PASA. WD: primero edita las 5 plantillas en Meta, luego sube el servidor. Panel pendiente.
- 2026-12-17 spec-63 (panel "número de concepto") aprobado por WD; inventario despachado.
- 2026-12-17 spec-63 PASA. Deploy junto con spec-62 (servidor + panel). Pendiente: WD confirma "Concepto" con mayúscula o minúscula en Meta.
