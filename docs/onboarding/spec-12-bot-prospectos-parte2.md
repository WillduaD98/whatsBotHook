# spec-12 — Bot de prospectos, parte 2: borrar el onboarding viejo, conocer el negocio, fotos, nombre, comprobante y cita confirmada desde el panel

**Estado:** ✅ APROBADO por WD (2026-12-04) y despachado. C1-finde y C-espera aprobados por WD (2026-12-04).
**Viene de:** `flujo-prospectos-v1.md` (etapas 3–5) y de las decisiones de WD del 2026-12-04 escritas abajo. Empieza cuando el prospecto toca "Seguir" en T10 (spec-11).
**Deploy:** junto con spec-11 (WD: "todo junto"); ya no hay spec-13. El CAT lo pone WD al final.

## Decisiones de WD (2026-12-04)
1. **Fotos, todas juntas:** "las suelen mandar todas juntas … no esperarnos a que nos manden una y luego otra".
2. **Comprobante de domicilio obligatorio:** "el comprobante es obligatorio".
3. **Sin código de visita; el bot no confirma la cita.** "unicamente confirmamos la cita cuando el panel lo confirme como 'cita confirmada'". En el panel se captura para cuándo es la visita: "En el panel poner para cuando quedo confirmada la cita mejor y ya que el bot de esa respuesta en cuando la den".
4. **Solo el día, sin hora:** "solo dia confirmado, la hora de momento no".
5. **24 horas y fin de semana:** "las respuestas van a ser en 24 horas, eso no pasaria en fines de semana, si cae fin de semana decirle al cliente que vuelva a escribir el lunes (dia habil)".
6. **Lo demás aprobado ("apruebo lo demas"):**
   - la INE iba en una parte 3 (spec-13); **reemplazado**: ya no se pide por WhatsApp (ver Grupo C, punto 4);
   - fotos y comprobante se guardan como los comprobantes de pago: en el servidor, solo con sesión del panel, y se borran a los 7 días con la tarea de borrado;
   - el texto C1.
7. **Se quitan** la pregunta Hoy/Mañana, el recordatorio de las 8 am y "reagendar". Ya no aplican porque el día lo pone el equipo. Las decisiones de WD sobre el recordatorio (8 am, dentro de 24 h) quedan sin efecto.
8. **Nunca dos onboardings activos** (`flujo-prospectos-v1.md`): el paso 1 borra el viejo.

## Paso 1 (primero, antes de construir nada): borrar completo el onboarding viejo
Se borra:
- `flows/preSolicitud.flow.ts` y el botón "Pre-solicitud" del menú (`preSolicitudButtons`, `MENU_PRE`, E24);
- la intención `PRE_SOLICITUD` y sus entradas;
- el aviso viejo (`CONSENT_BODY_TEXT`, `CONSENT_BUTTONS`, `sendConsentButtons`);
- `flows/location.flow.ts`;
- las cajas de `services/geo.service.ts` y las listas de `services/coverage.service.ts`;
- la bandera `PRE_SOLICITUD_ENABLED` en `config/env.ts` (WD la quita de su `.env`/Render; nadie toca `.env`);
- `scripts/migrate-pre-solicitud.ts`;
- `services/scheduler.service.ts` completo, con su arranque en `index.ts` (WD, spec-09);
- `followUpLevel`;
- los usos en stats y router.

**Cascada:** si borrar algo obliga a corregir completo un archivo con deuda (`whatsapp.service.ts`, `router.service.ts`, `Conversation.ts`, `stats.controller.ts`…), el Implementador **se detiene y avisa** con la lista antes de tocarlo. El Arquitecto lo decide con WD.
**Candado 2:** el Revisor no da PASA si el grep encuentra cualquier rastro: `PRE_SOLICITUD`, `ENGAGE`, `preSolicitud`, `MENU_PRE`, `scheduler`, `classifyCoords` o `PUEBLA_COVERAGE_COLONIAS`.

## Grupo C del borrado: decisiones de WD (2026-12-04: "me parece bien las 5")
1. **Excepción en archivos con deuda:** en `whatsapp.service.ts`, `router.service.ts`, `stats.controller.ts`, `context.service.ts`, `webhookWorker.service.ts` y `models/Conversation.ts` **solo se borran los pedazos del onboarding viejo**, sin corregir el archivo completo. Su corrección completa sigue como deuda anotada.
2. **"solicitud", "aplicar", "verificación"…:** la intención `PRE_SOLICITUD` se renombra (que no quede el nombre viejo) y lleva a la bienvenida del flujo nuevo si no es cliente; si es cliente, al menú principal. Se quita su texto viejo de `buildReply`.
3. **Estadísticas:** se quitan las métricas de PRE_SOLICITUD/ENGAGE de `stats.controller.ts` y, en el panel, la tarjeta "Pre-solicitud completa" y la tabla por etapa (`StatsPanel.tsx`, `client/src/types.ts`). En el panel también se quitan la opción "PRE-SOLICITUD COMPLETA" (`AdvisorPanel.tsx`), su insignia (`ConversationBadges.tsx`) y los stages `PRE_SOLICITUD:*` (`client/src/lib/conversation.ts`). Los valores viejos en BD se dejan: el bot los atiende como conversación normal y no hace falta script.
4. **INE:** no se pide por WhatsApp por ahora; el asesor la revisa en persona. **No hay parte 3 (spec-13).**
5. **Menú principal:** se agrega el botón **"Quiero un crédito"** → bienvenida del flujo nuevo. El menú queda con "Tengo dudas 📌", "Soy cliente" y "Quiero un crédito".

## Recorrido del bot (después de "Seguir")
1. **N1 · Qué vende:** texto libre, con tope `MAX_PROSPECT_BUSINESS_DESCRIPTION_LENGTH` = **300** en `limits.constants.ts`; lo que pase se recorta en silencio (WD 2026-12-04, segunda decisión que reemplaza a la primera: "me parece bien lo que me dijiste de meter los limites que mencionaste estan bien, los limites de caracteres").
2. **N2 · Días que abre:** lista con una sola opción.
3. **F1 · 3 fotos, todas juntas y en cualquier orden:**
   - Cada imagen suma 1, con una escritura atómica condicional (tope 3). Las fotos que llegan juntas se procesan en orden por teléfono (spec-07).
   - Al llegar la 3ª se pasa a D1. No se responde a cada foto.
   - Texto u otra cosa antes de completar → F-faltan.
   - Una 4ª foto se ignora: queda en el historial y no avanza.
   - De cada foto se guarda una huella (sha256). Si la misma imagen ya está en otra solicitud, se marca `FOTO_REPETIDA`; no se rechaza.
   - **La misma foto dos veces en la misma solicitud no cuenta dos veces** (misma huella): se ignora en silencio. Si después escribe, F-faltan muestra el conteo real. WD pidió 3 fotos distintas: fachada, adentro y mostrador (Arquitecto, 2026-12-04).
4. **D1 · Nombre completo** como aparece en la INE: texto libre, con tope `MAX_PROSPECT_FULL_NAME_LENGTH` = **120**; lo que pase se recorta en silencio (misma decisión de WD). El tope de 60 de "Otro estado/Otra ciudad" (spec-11) se queda igual.
5. **D2 · Comprobante de domicilio, obligatorio:** imagen o PDF, validado con `fileSignature`. No avanza sin él.
6. **C1 · Solicitud recibida:** el `Prospect` queda `POR_CONFIRMAR`.
   - **Si C1 sale sábado o domingo** (hora del centro de México) se manda **C1-finde**.
   - Si el prospecto escribe mientras está `POR_CONFIRMAR`, recibe C-espera. Eso además reabre sus 24 horas.
7. **En el panel**, el equipo confirma con el día → el bot manda **C2**. `outcome` = `CITA_CONFIRMADA`.

"menú" y "regresar", la palabra de campaña, los botones de otros flujos y el paso con una persona siguen las reglas de spec-11 (un solo flujo activo).

## Textos aprobados
- **N1:** "Cuéntanos de tu negocio: ¿qué vendes o a qué te dedicas?"
- **N2** (lista, botón "Elegir días"): "¿Qué días abre tu negocio?"
  - Todos los días
  - Lunes a sábado
  - Lunes a viernes
  - Otros días
- **F1:**
  > 📸 Ahora mándanos *3 fotos* de tu negocio:
  > 1. La *fachada* (por fuera, que se vea la entrada).
  > 2. *Adentro* de tu negocio.
  > 3. *Desde detrás del mostrador*, donde atiendes.
  >
  > Puedes mandarlas todas juntas.
- **F-faltan:** "Llevamos {n} de 3 fotos 📸. Mándanos las que faltan para seguir."
- **D1:** "¿Cuál es tu nombre completo, como aparece en tu INE?"
- **D2:** "Envíanos una foto o PDF de tu *comprobante de domicilio* (luz, agua, teléfono o predial)."
- **D2-otra-cosa:** "Para seguir necesitamos tu comprobante de domicilio 📄."
- **C1:** "✅ ¡Gracias, {nombre}! Recibimos tu solicitud. La revisamos y te confirmamos tu visita por aquí."
- **C2:** "✅ Tu visita está confirmada para el *{día}*. Te visitaremos en tu negocio ese día."
  - El día va escrito en español, por ejemplo "jueves 10 de diciembre".

## Textos propuestos por el Arquitecto (regla aprobada por WD; redacción pendiente de su visto bueno)
- **C1-finde — APROBADO por WD (2026-12-04: "Si al texto"):** "✅ ¡Gracias, {nombre}! Recibimos tu solicitud. Nuestro equipo confirma visitas en días hábiles: escríbenos el *{próximo día hábil}* por aquí y te confirmamos tu visita." El día va con nombre y fecha, p.ej. *martes 17 de noviembre*. Aplica cuando el prospecto termina en día no hábil (fin de semana o festivo).
- **C-espera — APROBADO por WD (2026-12-04: "me parece bien el texto"):** "Ya tenemos tu solicitud ✅. Te confirmamos tu visita por aquí."
- **Panel, 404 al confirmar (id inexistente o mal formado) — APROBADO por WD (2026-12-04: "acepto recomendacion"):** "No encontramos esa solicitud."
- **Sin opción de cancelar en la parte 2** (WD, 2026-12-04): queda pendiente para el expediente del prospecto (tarea 4), como acción del equipo en el panel.

## Decisiones de WD sobre los hallazgos del Revisor (2026-12-04: "sí a los 4")
1. **Si C2 no sale al confirmar desde el panel:**
   - **Orden:** `confirmProspectVisitAndNotify` en `flows/prospectVisitConfirmation.flow.ts`; el handler queda delgado (§7).
     - (a) escritura condicional POR_CONFIRMAR→CITA_CONFIRMADA;
     - (b) mandar C2;
     - (c) solo si C2 salió, soltar la conversación (stage PROSPECTO → start).
   - **Si C2 falla:** `revertConfirmedVisit` (en `prospectPanel.service`).
     - Escritura condicional (`updateOne`, cuenta `modifiedCount === 1`) con filtro `{_id, step: "DONE", outcome: "CITA_CONFIRMADA", confirmedAt}` (solo revierte su propia confirmación; WD 2026-12-05: "Me parece bien lo que recomiendas en la pregunta 2") y regresa a `step: AWAITING_VISIT` y `outcome: POR_CONFIRMAR`, quitando `visitDate`, `confirmedBy` y `confirmedAt`.
     - La reversa DONE→AWAITING_VISIT es una **transición explícita en la tabla** (§16).
     - ~~Después se relanza el error original: 500~~ → **reemplazado por la precisión de abajo, aprobada por WD (2026-12-05: "Opcion A").**
   - **Texto del panel (aprobado), solo con code `PROSPECT_NOTIFY_FAILED`:** "No pudimos avisarle al cliente por WhatsApp. La solicitud sigue pendiente; intenta confirmar de nuevo."
   - **Riesgo aceptado por WD:** si Meta entregó pero la respuesta falló (timeout), un reintento manda C2 dos veces.
   - **Precisión del Arquitecto (2026-12-04, ronda 2) — APROBADA por WD (2026-12-05: "Opcion A"):** el texto "No pudimos avisarle al cliente… sigue pendiente" sale **solo** cuando la reversa sí ocurrió. No sale ante cualquier 5xx: si lo que falla es soltar la conversación **después** de que C2 salió, la cita ya está confirmada y ese texto mentiría.
     - Por eso, cuando C2 falla y la reversa funcionó, se relanza un `DomainError` propio (`ProspectNotifyFailedError`, en `errors/`, status 502, code `PROSPECT_NOTIFY_FAILED`, con ese texto como mensaje seguro). Es una conversión explícita de una falla externa ya resuelta en un desenlace de dominio (§9).
     - El panel muestra el texto **solo** con ese code. Cualquier otro 5xx muestra el error genérico que ya usa el panel.
     - Si la reversa misma falla, sube el error original (500).
     - Si falla soltar la conversación después de C2, sube 500 genérico: la cita quedó confirmada y el prospecto avisado. Al recargar, la solicitud ya no está en pendientes.
     - Antes de convertir, el error de Meta se registra en logs sin PII.
     - **Arrastre por la regla "no excepciones" (WD 2026-12-04):** `errors/DomainError.ts` se toca (status 502), así que se corrige **completo**. Su constructor de 3 parámetros sueltos pasa a `*Input`, y se corrigen completos los archivos de `errors/` que dependen de él (Coverage, Media, Piloto, ProspectPanel), con todos sus `throw new …` en el repo.
2. **Lista de pendientes:** `MAX_PENDING_PROSPECTS_LISTED` = **200**, las más viejas primero. Si hay más, arriba se ve el total.
   - Redacción del total, **APROBADA por WD (2026-12-05)**: "Mostrando 200 de {total} solicitudes, las más antiguas primero."
   - Va en `limits.constants.ts`.
3. **Cuenta regresiva de las 24 h:** se actualiza cada minuto, `PROSPECT_COUNTDOWN_REFRESH_MS` = **60 000** en `client/src/lib/limits.ts`.
4. **Saludo de C1 y C1-finde:** `{nombre}` es el **primer nombre** del prospecto ("¡Gracias, Ana!"), igual que las plantillas de recordatorio.

## Arrastre de `DomainError` (WD, 2026-12-05: opción 1)
WD: "Corregir ahora, no rompan nada, mantengan las reglas muy bien respetadas y respetando la forma en que estamos organizsando la arquitectura del codigo".

**Orden:**
1. **Ronda 3 (prospectos):** el Revisor da su veredicto sobre lo de prospectos (502, reversa, total, primer nombre) con el código actual.
2. **Ronda 4 (arrastre):** se corrigen completos, contra todas las reglas duras y la organización del repo (§2, §4, §5, §11):
   - `errors/DomainError.ts` y `errors/` Coverage, Media, Piloto, ProspectPanel: constructores a `*Input`.
   - Los 12 archivos con los 33 `throw new`: coverageRequest.mapper, coverageArea.service, coverageCircle.service, coverageCounter.service, media.controller, media.service, piloto.controller, pilotoTemplate.mapper, renovacionCita.mapper, pilotoTemplates.service, prospectPanel.mapper, prospectPanel.service.
   - `PilotoErrorCode` pasa a `types/piloto.types.ts`, junto con su arrastre a metaTemplateError.mapper.
   - Las constantes de PilotoErrores llevan TSDoc y nombres en inglés.
   - `media.controller`: `isMissingFileError` se borra y se reutiliza `utils/fsErrors.ts` (§6); `locateMediaFile` pasa a `*Input`.
   - `media.service`: getMediaUrl, downloadMedia, createRedirectGuard, logDownloadFailure y writeStreamToFile a `*Input`, con su arrastre a `incomingMedia.service`. La allowlist SSRF (§24) queda **intacta en su comportamiento**.
   - `pilotoTemplate.mapper`: las 7 funciones a `*Input` y nombres en inglés, con su arrastre a pilotoRequest.mapper y pilotoTemplates.service.
   - Todo archivo que el arrastre toque se corrige completo. Si aparece un archivo fuera de esta lista, el Implementador avisa al Arquitecto con la lista **antes** de tocarlo.

**"No rompan nada":**
- Cero cambios de comportamiento. Los recordatorios de cobranza (textos, variables, nombres de plantilla de Meta) y la descarga de media (allowlist, redirects, rutas, logs sin PII) hacen exactamente lo mismo.
- Los tests existentes de piloto, media y cobertura **no cambian su esperado**. Solo cambia la forma de llamar las funciones. Si un esperado tiene que cambiar, es un hallazgo y se reporta.
- Antes de la ronda 4, Tests revisa que haya pruebas que fijen lo que hoy mandan las plantillas de cobranza y lo que hace la descarga de media (allowlist y redirect fuera de la lista). Las que falten se escriben **antes** del cambio, contra el código actual.
- **El Revisor:** compara el comportamiento (mismos textos y mismas llamadas a Meta), aplica las reglas duras a cada archivo tocado y corre deps:check para la frontera de capas.
- **WD:** prueba a mano recordatorios y fotos antes del deploy.
- **Ninguna librería nueva.**

## Ronda 4: librerías y decisiones de WD sobre el inventario (2026-12-05)
WD: "A, hacerlo. Por pasos, para que no sea una tarea tan grande. B, si, acepto la recomendacion. C.- dejemos la mas etable o completa unicamente. D, me parece bien ,a recomendacion. Librerias ninguna."

### Librerías evaluadas (especialista, 2026-12-05)
| Pieza | Candidatas revisadas | Decisión de WD |
|---|---|---|
| Errores de dominio + errorHandler | http-errors 2.0.1, ts-custom-error 3.3.1 | Código propio: lógica del negocio en pocas líneas; http-errors cambia el JSON y pierde el status cerrado. |
| Descarga de media con allowlist de orígenes de Meta | request-filtering-agent 3.3.1, ssrf-req-filter 1.1.1, ssrf-agent-guard 0.1.14 | Código propio: esas librerías bloquean IPs privadas, no hacen allowlist de orígenes exactos (§24). Seguir redirects y streaming ya lo hacen axios y follow-redirects. |
| "Archivo no encontrado" | no hay librería madura | Código propio (`utils/fsErrors.ts`). |
| Armado de plantillas de cobranza | @kapso/whatsapp-cloud-api 0.4.0 (vendor, posible salida de PII), @great-detail/whatsapp 9.2.0, whatsapp (Meta, abandonado), whatsapp-cloud-api (GPL) | Código propio: regla del negocio, que ningún SDK cubre. |

### Lo que la regla ya decide (sin pregunta)
- `server/src/shared/domainError.types.ts` nuevo, con `DomainErrorInput`. `DomainErrorStatus` se mueve ahí: los types solo viven en *.types.ts.
- Cada `*Input` de error va al archivo de types de su dominio: coverage.types, media.types, prospectPanel.types y piloto.types. Cada uno se corrige completo, salvo `piloto.types.ts`, que va por pasos (ver A).
- Las regex de pilotoTemplate.mapper pasan a `utils/textPatterns.ts` como `collapseRepeatedSpaces({text})` y `hasLineBreakOrTab({text})` (ajuste del Arquitecto, 2026-12-05).
  - El primer nombre reusa `splitWords` de normalize.ts, que solo se importa, no se toca.
  - Comportamiento idéntico: se compactan solo espacios repetidos, no tabs.
  - **Por qué textPatterns y no normalize:** son reglas del texto que se manda como parámetro de plantilla a Meta (Meta no acepta saltos de línea, tabs ni espacios repetidos), no normalización para comparar textos. `textPatterns.ts` es el archivo de "reglas de texto del bot" y ya cumple todas las reglas.
  - La corrección completa de `normalize.ts` sigue en su deuda anotada: `normalizeText` y `normalizeTo` a `*Input`, unos 15 archivos.
- `MAX_MEDIA_REDIRECTS` (5) pasa a `shared/limits.constants.ts` en la ronda 4, con el mismo valor.
- `BENEFICIO_MAX_CARACTERES` (60) y `GANCHO_IMAGEN_MAX_BYTES` (5 MB) se mueven en la **ronda 5a** (ajuste del Arquitecto, 2026-12-05). Moverlos obliga a tocar `shared/pilotoTemplates.constants.ts`, y corregir ese archivo completo arrastra los types y la función del piloto. Por eso va entero en 5a:
  - `PilotoTemplateName`, `PilotoPagoBoton` y `GanchoImagenMimeType` pasan a piloto.types;
  - `isGanchoImagenMimeType` pasa a `*Input` y a su lugar;
  - TSDoc en todo lo exportado.
  El Revisor no bloquea la ronda 4 porque pilotoTemplate.mapper siga importando el límite desde ahí.
- El tipo de retorno inline de `createRedirectGuard` pasa a media.types.

### A. `piloto.types.ts` completo, por pasos
Cada paso cumple lo mismo:
- Tests fija antes el comportamiento actual de lo que se toca;
- el Implementador corrige;
- el Revisor da su veredicto;
- y solo entonces sigue el siguiente paso.

Los pasos:
- **Ronda 4:** solo entra `PilotoErrorCode` y `PilotoErrorInput`. El Revisor no bloquea la ronda 4 por el resto de piloto.types, porque WD lo repartió en pasos.
- **Ronda 5a:** types de armado de plantillas (`PilotoTemplateInput`, `PilotoTemplateArmada`, `PlantillaBotonInput`) a inglés y TSDoc, con sus usuarios Además, `shared/pilotoTemplates.constants.ts` completo (ver arriba).
- **Ronda 5b:** `PilotoErrorDeMeta` y `PilotoClienteDatos` a inglés y TSDoc, con sus usuarios.
  - **Alcance según el inventario del Implementador (2026-12-07):**
    - archivos: `types/piloto.types.ts`, `mappers/metaTemplateError.mapper.ts`, `mappers/pilotoTemplate.mapper.ts` y `services/pilotoTemplates.service.ts`;
    - nombres nuevos: `PilotoMetaRejection {code, detail}` y `PilotoClientData {name, streak, level, limit}`;
    - los campos de BD (`Credit.nombre`, `ClienteCredito.racha`…) no se renombran porque son del modelo;
    - no toca nada de la 5c ni de la 5d (comprobado con grep), y no cambia comportamiento.
  - **Respuesta de error de Meta en `sendToMeta`. APROBADO por WD (2026-12-07: "okay, esta bien, mandalo, haganlo con zod"):** Tests fija el caso nuevo de un body raro, que pasa a 500 genérico con el detalle en el log. hoy se lee con `axios.isAxiosError<MetaErrorResponse>`, que afirma el tipo sin validarlo. Como el service se toca, §17 pide pasarla por Zod.
    - Propuesta: un schema en `src/schemas/metaErrorResponse.schema.ts` y `safeParse` en `toPilotoErrorFromMeta`.
    - Librería: Zod, que ya está instalado y aprobado.
    - Cambio de comportamiento si Meta manda un error con forma rara: hoy el panel muestra ~~502~~ **409** (`META_RECHAZO`, errors/PilotoErrores.ts) "Meta rechazó…" con un detalle sin sentido; con el cambio saldría 500 genérico y el detalle iría al log.
      - *Corrección del Arquitecto (2026-12-07, la detectó el Revisor):* a WD se le explicó con "502", que estaba mal. El número real es 409. La dirección del cambio es la misma y WD lo aprobó sobre esa dirección; se le avisa del dato correcto.
    - Qué cuenta como "forma rara": solo un tipo equivocado (p.ej. `code` como texto, o `error` que no es objeto).
    - Siguen siendo normales, igual que hoy y como Tests ya las fijó:
      - sin `code` → "#?";
      - sin `message` → "sin descripción";
      - `error_data` sin `details` → usa `message`.
    - Sin `response.error` (red o timeout) sigue saliendo 500, igual que hoy.
    - El type que sale del schema (`z.infer`) va en un `*.types.ts`, no en el archivo del schema.
  - **`MetaErrorResponse` en `types/whatsapp.types.ts` (decidido por regla, Arquitecto 2026-12-07; lo detectó el Revisor):**
    - Quedó sin usuarios por la 5b y repite la forma del schema nuevo. Es código muerto y duplicado que creó esta ronda, así que no puede quedar como deuda. Una excepción iría contra el "no excepciones" de WD.
    - Se **borra**. Borrarlo toca el archivo, así que `whatsapp.types.ts` (51 líneas) se corrige **completo**:
      - los comentarios `//` pasan a TSDoc;
      - los types inline no triviales de `WhatsAppTemplateComponent` y `WhatsAppListInteractive` se extraen a types con nombre, con la misma forma.
    - No se renombra ningún type exportado, así que sus importadores no cambian. Sin cambio de comportamiento.
    - Librerías: ninguna, son solo types.
- **Ronda 5c:** `ComprobanteAutomaticoInput` y los conceptos sueltos:
  - `stage`, `type`, `mediaUrl` y `mimeType` reciben type con nombre;
  - `senderPhoneNumberId` pasa a `BusinessPhoneNumberId`;
  - `slots` pasa al type de `shared/slots.types`.

  Se corrigen también sus usuarios: flows de piloto, pilotoRacha, reconocimiento de botones, comprobante automático.

  **Alcance de la 5c según el inventario del Implementador (2026-12-07):**
  - **Archivos:** `types/piloto.types.ts`, `shared/slots.types.ts`, `mappers/pilotoBoton.mapper.ts`, `services/incomingSteps/specialButtons.step.ts` y `flows/pilotoPago.flow.ts`.
  - **Types nuevos:**
    - `ComprobanteAutomaticoInput` pasa a `AutomaticReceiptInput`, y su campo `stageComprobantePendiente` a `pendingReceiptStage`;
    - `LinkedReceiptInput` y `PilotoPaymentButtonInput` usan types con nombre;
    - todos llevan TSDoc.
  - **Types con nombre que ya existían:**
    - `stage` → `ConversationStage`;
    - `senderPhoneNumberId` → `BusinessPhoneNumberId`;
    - `slots` → nuevo `ConversationSlots` en `shared/slots.types`, que se corrige completo (7 líneas) y también lo usa `SlotRemovalInput`.
  - **`type`, `mimeType` y `mediaUrl` (decisión técnica del Arquitecto):** se derivan del contrato que ya existe con acceso indexado (`IncomingContent["type"]`, `IncomingContent["mimeType"]`, `IncomingMessageContext["mediaUrl"]`). Hay precedente en `prospect.types`. Queda una sola fuente y no se toca `incomingMessage.types`.
  - **`SendOpts`:** `pilotoPago.flow` lo importa de `flows/_shared`, pero se muda en la **5d**, como ya está escrito (lo usan también asesor, cliente, prospect y renovación). La 5c no lo mueve.
  - **Sin cambio de comportamiento.** No toca la 5d ni `PlantillaBotonInput`.
  - **Racha: `pilotoRacha.flow`, `rachaMensajes.mapper` y las dos pausas de `pilotoPago.constants`. APROBADO por WD (2026-12-07: "B, corregirlo de una vez"):**
    - `pilotoRacha.flow` se corrige completo: `explainRacha` pasa a `explainStreak`.
    - Además, `rachaMensajes.mapper` pasa a `buildStreakExplanation` con `*Input` y textos idénticos. Las dos pausas (4000 y 2500 ms) se mueven a `limits.constants.ts` con los mismos valores, y `pilotoPago.constants` se corrige completo.
    - Ninguna de las dos cambia comportamiento.

- **`PlantillaBotonInput` (WD 2026-12-07: "Dejemoslo con el idioma que esta ahorita ese tipado, no afecta en nada"):**
  - No se renombra en la 5a: conserva su nombre en español y la 5a cierra así.
  - Motivo: lo importa `renovacion.types.ts`. Renombrarlo obligaría a corregir ese archivo completo y arrastraría el flujo de renovación a la 5a.
  - En la 5d, `renovacion.types.ts` se corrige completo. Antes de empezar la 5d, el Arquitecto confirma con WD si este nombre se queda como está o pasa a inglés.
- **Guard de formato del gancho (técnico, 2026-12-07):** `isHookImageMimeType` revisa las llaves propias de `HOOK_IMAGE_FORMATS` (`hasOwnProperty`) en vez de una lista `as const` con `.some`. Así `HOOK_IMAGE_FORMATS` queda como fuente única: el type, el guard y el orden de búsqueda salen de ahí. El hueco de "constructor"/"toString" queda cerrado igual.
- **Ids de navegación "NAV_MENU" y "NAV_FAQ" (decidido por regla, Arquitecto 2026-12-07):** `navigation.step.ts` se toca en la 5a, así que se corrige completo. Un concepto repetido como `string` suelto debe tener nombre (§2/§6, sin excepciones por WD). Por eso en la 5a:
  - se crean las constantes de esos dos botones en `shared/`. Va un archivo nuevo de navegación porque los usan varios dominios. Antes se hace grep por si ya existen;
  - `navigation.step` las usa;
  - `faq.flow`, `asesor.flow` (incluido `MENU_FAQ`), `intents.step` y `keywords.step` no se tocan en esta ronda: siguen con el literal y quedan como deuda escrita, para pasarse a la constante cuando su tarea los toque. Los textos e ids de los botones quedan idénticos.
- **Deuda de la 5a:** llamadas con parámetros sueltos a funciones que esta ronda no toca: `sendFaqMenu`, `sendButtonsAndLog`, `sendTextAndLog`, `updateConversationState` y `sendTemplate`. Detalle en estado-actual.md.
- **Ronda 5d (WD 2026-12-07: "vueltas chicas me parece bien"):** el flujo de renovación (botón "Calcular mi próximo crédito"). `renovacion.types.ts` se corrige completo: nombres en inglés, TSDoc y `*Input`. Deja de importar `SendOpts` de `flows/_shared`; ese type pasa a su archivo de types. Se corrigen también sus usuarios. Antes de empezar, Tests fija cómo se comporta hoy el flujo y el especialista en librerías revisa la vuelta.
  - **Base de Tests:** `renovacion.flow.test.ts`, 39 casos (2026-12-07).
  - **`PlantillaBotonInput` en la 5d (WD 2026-12-07: "2.- dejarlo en espanol"):** se queda con su nombre en español aunque `renovacion.types.ts` se corrija completo. El Revisor no lo bloquea.
  - **Palabra "Piloto" como nombre del dominio (WD 2026-12-07: "considero que solo por cambiar la palabra de espanol a ingles no es necesario de momento hacer ese refactor gigante"):**
    - No se renombra por ahora: queda como deuda escrita, sin fecha.
    - Abarca unos 46 archivos del servidor, 24 del panel, 29 de pruebas y las rutas `/api/piloto/*`.
    - Mientras tanto, el Revisor no bloquea la palabra "Piloto" en identificadores, archivos ni rutas. Todo lo demás del nombre va en inglés (p.ej. `PilotoClientData`).
  - **Inventario de la 5d (Implementador, 2026-12-07):**
    - **`SendOpts`. APROBADO por WD (2026-12-07: "1 si"), va en la ronda 5e:** sacarlo de `flows/_shared.ts` obliga a corregir ese archivo completo. Sus 3 envíos pasan a `*Input`, lo que suma 57 llamadas en 9 archivos que también se corrigen completos: cliente.flow (359 líneas), los 4 flows de prospectos, paymentProof.service, pilotoPago.flow, pilotoRacha.flow y renovacion.flow. Además, `faq.flow` tiene su propia copia duplicada de SendOpts.
      - **Propuesta:** una ronda **5e** propia, justo después de la 5d y antes del deploy, para SendOpts y esos archivos.
      - Mientras tanto, la 5d no mueve SendOpts y sus llamadas posicionales siguen hasta la 5e.
    - **Lo guardado y el contrato con el panel no cambian (decisión técnica del Arquitecto, mismo criterio que el body del piloto en la 5a):**
      - las llaves que se guardan en BD: `slots.renovacion` `{monto, plazoSemanas}`, los campos de `RenovacionCita` y `ClienteCredito`, y los valores de stage `"RENOVACION:*"` y de status;
      - las llaves de `RenovacionCitaDto` que lee el panel en `/api/piloto/citas`.

      Los types y los campos internos sí pasan a inglés. El schema Zod de los slots lee las llaves de hoy y al guardar se escriben las mismas. Sin migración y sin cambio de comportamiento.
    - **Nombres de archivo en español (`renovacion.*`, `renovacionCita.*`, `models/RenovacionCita`):** quedan como deuda escrita. **Es decisión del Arquitecto, por analogía con el criterio que WD dio sobre la palabra "Piloto"** (2026-12-07: "solo por cambiar la palabra de espanol a ingles no es necesario de momento"). WD lo confirmó (2026-12-07: "2.- si").
    - **Por regla, entran completos:**
      - `renovacion.types`, `renovacion.constants` (sus 2 types se mudan a renovacion.types; los valores quedan idénticos), `RenovacionCita` y `renovacionCita.schema` (solo imports y nombres);
      - `cuota.mapper`, que arrastra `prospect.mapper`;
      - `renovacion.mapper` (readRenovacionSlots pasa a Zod; MontoValidacion pasa a `*Outcome`);
      - `renovacionMensajes.mapper` (`RenovacionBoton` se borra y se reusa `MenuButton`; textos, ids y títulos idénticos);
      - `renovacionCita.mapper`, `renovacionCita.service` (`MAX_CITAS_PANEL` = 200 pasa a limits.constants) y `renovacion.flow`;
      - los usuarios: `piloto.controller`, `specialButtons.step`, `navigation.step`, `activeFlows.step` (el prefijo "RENOVACION:" pasa a constante) y `pilotoBoton.mapper`.
    - **No se tocan:** `utils/money.ts`, `PlazoSemanas` (dominio clienteCredito), `findClienteWithCredit`, `PlantillaBotonInput` (WD) y el upsert.
  - **Inventario previo de la 5e (Implementador, 2026-12-07). APROBADO por WD (2026-12-07: "si a las 3"): orden 5e/5f, unir los envíos y ninguna librería:**
    - **Orden de las vueltas:**
      - Problema: al cambiar los envíos de `_shared` a `*Input` hay que tocar `cliente.flow`, que tiene 13 llamadas y 359 líneas (unas 325 sin comentarios). Supera el tope de 300 por archivo, así que no se puede corregir completo sin partirlo.
      - Propuesta del Arquitecto: **5e** = partir y corregir `cliente.flow`, manteniendo por ahora sus llamadas a los envíos tal como están (son llamadas a una función que no se toca, igual que la deuda de la 5a). **5f** = `SendOptions` en `shared/whatsapp.types`, `_shared` completo, `faq.flow` con sus 3 llamadores (navigation, menuShortcuts y asesor.step), los 4 types (asesor, cliente, prospect y renovacion), los flows de prospectos y piloto, `renovacion.flow`, `paymentProof.service` y `stepHelpers`.
      - El PASA final de spec-12 pasaría a la 5f. Si `prospectQuestions.flow` sale grande, se propone partirlo aparte.
      - Notas técnicas del Implementador para la 5e (2026-12-07):
        - `cliente.flow.ts` queda como punto de entrada, con las mismas exportaciones, y sus piezas pasan a archivos nuevos de cliente. Así ningún llamador cambia de import y el arrastre en tests es mínimo.
        - `cliente.types.ts` (135 líneas) se corrige completo si se toca: `senderPhoneNumberId?: string` pasa a `BusinessPhoneNumberId`. Su import de SendOpts se queda hasta la 5f.
    - **`sendTextAndSave` (stepHelpers) duplica `sendTextAndLog`:**
      - La diferencia: `sendTextAndSave` no guarda el id del mensaje de Meta. Por eso, en el chat del panel, esos mensajes se quedan con una sola palomita (✓) y nunca muestran ✓✓ (entregado o leído) ni ⚠ (falló).
      - Lo usan 4 respuestas: la respuesta por intención, el "no te entendí", "usa los botones" y "vamos a retomarlo".
      - Unirlas cambia el comportamiento: esas respuestas mostrarían su estado real en el panel.
      - **Aprobado (WD, "si a las 3"):** se borra `sendTextAndSave` y esas respuestas pasan por `sendTextAndLog`. Lo mismo aplica a la respuesta de cada tema de `faq.flow`, que hoy se guarda con un id propio "out-…" (lo detectó Tests): pasa a guardarse con el messageId de Meta. Va en la 5f.
    - **`whatsapp.service.ts`** (~360 líneas) no se toca: sigue como deuda (migración a `whatsappMessage.service`). `_shared` le pasa `SendOptions`, que es compatible.
    - **Bloqueante de la 5d ya corregido:** nuevo `shared/credit.types.ts` con `CreditNumber`. El resto de los dominios queda como deuda en su TSDoc.
  - **Inventario formal de la 5e (Implementador, 2026-12-07):**
    - **Corrección de un dato. APROBADO por WD (2026-12-07: "1.- A"): se corrige en el mismo archivo, sin partirlo.** `cliente.flow.ts` **no** pasa el tope. Tiene 271 líneas sin comentarios ni blancos; el tope es 300 y ESLint sale en 0. El "359" del inventario previo contaba los comentarios. WD aprobó partirlo con ese dato equivocado, así que se le vuelve a preguntar:
      - (A) corregirlo completo en el mismo archivo, sin partirlo (lo recomiendan el Implementador y el Arquitecto);
      - (B) partirlo de todos modos en `cliente.flow` (entrada), `clienteVerification.flow` y `clienteReceipt.flow`.
    - **La palabra "Cliente" en los types (`ClienteSlots`, `ClienteContext`…). APROBADO por WD (2026-12-07: "2.- si"): se queda como palabra del dominio, como deuda igual que "Piloto". El Revisor no la bloquea; el resto de cada nombre va en inglés.** pasarla a `Client*` arrastra 6 archivos más, todos a corregir completos. La propuesta es tratarla como "Piloto": palabra del dominio que se queda como deuda.
    - **Decidido por regla (Arquitecto, 2026-12-07):**
      - Las funciones privadas y exportadas de `cliente.flow` pasan a inglés (§11, archivo tocado = archivo corregido completo; mismo criterio que la 5d). Se corrigen sus llamadores: `pilotoPago.flow`, `navigation.step`, `activeFlows.step` y `keywords.step`; este último se corrige completo.
      - `ClienteFlowResult` se borra y se usa `FlowStepResult` (§6, duplicado).
      - Los primitivos sueltos de `cliente.types` pasan a types con nombre: `ConversationStage`, `IncomingContent[...]`, `ButtonId`, `BusinessPhoneNumberId`, `ConversationSlots` y `CreditNumber`. `ClienteContext` se deriva de `ClienteFlowInput`.
      - `CLIENTE_PURPOSES` pasa a objeto con llaves y los mismos valores, igual que `RENEWAL_APPOINTMENT_STATUS`. Así se quitan los literales "comprobante" y "datos_pago".
      - El botón de reenviar comprobante que se arma 2 veces pasa a una constante en `cliente.constants`.
      - "Es foto o PDF", que está 3 veces (§6): se crea una función pura con `*Input` en un mapper. En la 5e se usa en `cliente.flow` y `pilotoBoton.mapper`; `prospectApplication.flow` la adopta en la 5f, porque esa ronda ya lo toca. No queda ninguna copia al cerrar spec-12.
      - Las llamadas posicionales a `_shared` se quedan hasta la 5f.
      - Sin cambio de comportamiento.
      - Arrastres de estas decisiones (Implementador, 2026-12-07):
        - `cliente.mapper.ts` (65 líneas) usa `CLIENTE_PURPOSES`, así que entra completo.
        - `pilotoPago.flow` cambia su literal `purpose: "comprobante"` por la constante.
        - `keywords.step` se corrige completo: "NAV_MENU" pasa a `NAV_MENU_BUTTON_ID`; los nombres pasan a inglés con TSDoc; sus textos pasan a constantes con el mismo texto; y "retomar"/"menu" usan una constante si ya existe, o se les crea. `sendTextAndSave`/`sendButtonsAndSave` se quedan hasta la 5f.
        - **`shared/cliente.constants.ts` (119 líneas), decidido por regla (Arquitecto, 2026-12-07):** se toca por `CLIENTE_PURPOSES` y por el botón de reenviar, así que se corrige completo. Sus identificadores pasan a inglés, incluidas las llaves de `CLIENTE_STAGES` y `CLIENTE_BUTTON_IDS`; el prefijo "CLIENTE_" se queda por decisión de WD. Los **valores** no cambian: stages guardados, ids de botón y textos.
          - Arrastra, completos: `clienteMessages.mapper.ts` (`tel` pasa a `phone`) y `clienteConversation.service.ts`.
          - Excepción de orden, no deuda abierta: la exportación `releaseComprobantePendiente` cambia a `releasePendingReceipt` en la **5f**, junto con su único llamador, `paymentProof.service`, que la 5f ya toca. Así ese archivo se toca una sola vez. Queda cerrado antes del PASA final de spec-12, con el mismo criterio que "es foto o PDF" en `prospectApplication.flow`.
          - `specialButtons.step` solo cambia de nombre.
          - Dejar los nombres en español sería una excepción, contra el "no excepciones" de WD.
        - `keywords.step`: "retomar" y "menu" pasan a constantes nuevas (`RESUME_KEYWORD` y `MENU_KEYWORD`) en `shared/navigation.constants`, con el mismo valor.
  - **Inventario formal de la 5f (Implementador, 2026-12-07):** unos 22 archivos de producción y unas 70 llamadas.
    - **Orden. APROBADO por WD (2026-12-07: "2.- si"): 5f-1 y 5f-2.**
      - **5f-1 (mecánica, sin cambio de conducta):**
        - `SendOptions` y `_shared` con `*Input`;
        - las llamadas en los 9 flujos y en `paymentProof.service` (`releasePendingReceipt`);
        - los 4 types;
        - `stepHelpers.sendOpts`;
        - `prospectApplication` con `isFileMessageType`.
      - **5f-2 (lo del bot):**
        - `faq.flow` y sus llamadores;
        - borrar `sendTextAndSave` y `sendButtonsAndSave`;
        - `incomingMessage.types` completo;
        - las constantes de navegación y de texto;
        - `asesor.step`, y `asesor.flow` si WD aprueba el punto H2.

        Aquí van los cambios de messageId.
      - El PASA final de spec-12 pasaría a la 5f-2.
    - **H2. Mensaje de bienvenida del asesor. APROBADO por WD (2026-12-07: "1.- si"):** entra a la 5f-2.
      - `enterAsesor` (asesor.flow) manda su texto y lo guarda sin el messageId de Meta. Es el mismo caso de `sendTextAndSave` que WD ya aprobó.
      - Si se une a `sendTextAndLog`, ese mensaje mostraría ✓✓ o ⚠ en el panel.
      - `asesor.flow` entraría completo: sus literales NAV_*/MENU_FAQ, "menu", "regres" y "ASESOR" pasan a constantes.
    - **Decidido por regla (Arquitecto, 2026-12-07):**
      - **H1:** `sendButtonsAndSave` (mainMenu.flow) es una copia de `sendButtonsAndLog` (§6). Se borra y sus usuarios pasan a `sendButtonsAndLog`, que usa un solo `formatInteractive`. Los dos guardan lo mismo, así que no cambia la conducta.
      - **H3:** `incomingMessage.types` entra completo porque quedan types muertos.
      - **H4:** "MENU_FAQ" pasa a `MENU_FAQ_BUTTON_ID`, y "¿Qué quieres hacer ahora?" y los demás textos repetidos pasan a constantes.
      - El tope `menuCandidate.length <= 4` (menuShortcuts) pasa a `limits.constants`.
      - Los literales "start"/"SALUDO" se repiten en mainMenu.flow, renovacion.flow y prospectQuestions.flow, y los tres se tocan en la 5f. Pasan a una constante común (§2, un concepto no va como string suelto).
      - **Notas de la 5f-1 (Implementador, 2026-12-07):**
        - El formato del texto interactivo vive en un mapper nuevo, `mappers/interactiveText.mapper.ts` (`toInteractiveHistoryText`), y lo usa `_shared`. En la 5f-2, `mainMenu.flow` y `faq.flow` borran sus copias y usan ese mapper.
        - "start"/"SALUDO" quedan en `shared/conversation.constants.ts` (`CONVERSATION_START_STAGE`/`CONVERSATION_START_INTENT`), en lugar de `CLIENTE_EXIT_*`, con los mismos valores.
        - **`prospectPanel.service.ts:144` (decidido por regla, Arquitecto):** también escribe esos valores. Es código nuevo de spec-12, y WD pidió que lo nuevo no tenga excepciones. Entra a la 5f-2, completo, con la constante.
        - Los "SALUDO" de `stats.controller`, `asesor.flow` e `intents.step` son la intención detectada, otro concepto: no usan esta constante.
        - `prospectPanel.service` en la 5f-2 (Revisor, 2026-12-07): `FilterQuery<ProspectLean>` en la línea 73 y la corrección del comentario de la 141. Los `throw new Error` de las líneas 107 y 123 cuidan transiciones internas, así que cumplen §9 y se quedan, sin catch y con el mismo texto.
        - **Estado de la 5f-1:** el Revisor confirma la conducta idéntica (12 flujos, sin llamadas posicionales y ninguna prueba cambió). El veredicto sale junto con la 5f-2.
      - El `throw new Error` de `prospectQuestions.askResult` **cumple §9 y se queda (Revisor, 2026-12-07)**. Es un dato corrupto nuestro: sube como 500, sin envolverlo, sin catch y con el mismo texto.
  - **Librerías evaluadas para la 5e y 5f (especialista, 2026-12-07). APROBADO por WD (2026-12-07: "si a las 3"):** no hace falta instalar nada.

    | Pieza | Candidatas revisadas | Recomendación |
    |---|---|---|
    | `SendOpts` a un archivo de types | — | Es un type nuestro. Antes se hace grep, porque `PostWhatsAppMessageInput` ya trae `senderPhoneNumberId`. La copia de `faq.flow` se borra. |
    | Mandar y guardar en el historial (`*AndLog`) | — | Es regla nuestra. `faq.flow` deja su envío y su `formatInteractiveForLog` hechos a mano y usa `sendButtonsAndLog`/`sendTextAndLog`, sin cambiar lo que se manda ni lo que se guarda. |
    | Cliente o SDK de WhatsApp | `whatsapp` 0.0.5-Alpha (oficial de Meta, archivado desde 2023, licencia propia), `whatsapp-api-js` 6.4.0 (MIT, ~9k/sem) y `whatsapp-cloud-api` 0.3.1 (GPL-3.0, abandonado) | Se queda el nuestro (`postWhatsAppMessage`). Un SDK cambiaría el comportamiento y tocaría mensajes de clientes. Se reabre, si acaso, en la deuda de `whatsapp.service`. |
    | Paginación del menú FAQ | `utils/pagination.ts` (es para el panel) | Código propio: son 2 páginas fijas. |
    | Reintentos al enviar | `axios-retry` 4.5.0 | No: hoy no hay reintentos, y agregarlos podría mandar dos veces el mismo mensaje al cliente. |
    | Logs | `utils/logger.ts` (ya existe) | Se reusa. |
  - **Librerías evaluadas para la 5d (especialista, 2026-12-07). APROBADO por WD (2026-12-07: "1.- si"):** no hace falta instalar nada.

    | Pieza | Candidatas revisadas | Recomendación |
    |---|---|---|
    | Leer un monto escrito ("$8,000") con `parseMonto` | currency.js 2.0.4 y Zod | Se queda el código propio: son 3 líneas, y currency.js convierte la basura en 0, lo que cambiaría el comportamiento. Si la 5d toca `money.ts`, sus 2 regex reciben nombre (§4). |
    | Formato de pesos (`formatMiles`, `formatPesos`) | `Intl.NumberFormat` nativo (ya en uso), dinero.js 2.0.2 y currency.js | Se queda `Intl` nativo. dinero.js obliga a trabajar en centavos y cambiaría los textos. |
    | Redondeo de la cuota (`round2`) | decimal.js 10.6.0 y big.js 7.0.1 | Código propio: es una cuota estimada que confirma un asesor. Se reabre con decimal.js solo si algún día se calcula amortización o saldo real. |
    | Cálculo de la cuota flat (2.5% semanal), límite y plazos | — | In-house por regla: es lógica del negocio. |
    | "Mañana en hora de México" | date-fns + @date-fns/tz (instalados) | Ya resuelto en `utils/fecha.ts`; se reusa. |
    | Guardar la cita sin duplicarla (upsert) | Mongoose (instalado) | Nada nuevo. Un índice único volvería atómica la idempotencia, pero cambia el modelo: queda como deuda, fuera de este refactor. |
    | Leer `conv.slots.renovacion` (`readRenovacionSlots`, hoy validado a mano) | Zod 4.6.7 (instalado) y unknownReaders | **Zod, por §17.** Schema en `src/schemas/`, validado campo por campo y tolerante como hoy: si el plazo viene mal, se conserva el monto válido. Sin cambio de comportamiento; Tests fija ese caso. |
  - **Comportamientos sin fuente escrita, confirmados por WD (2026-12-07: "2.- si. 3.- si"):**
    - Límite 0: el bot manda el texto de NO RENOVACIÓN ("Debido a tu historial crediticio, no tienes opciones de renovación prontas. Vuelve a intentarlo un tiempo después.") y cierra el flujo **sin** pasar a asesor. Esto resuelve el "por definir" de PILOTO_DROGA_DEL_PAGO §8.2.
    - "Otro día": el bot manda "Va 👌 Un asesor te va a contactar para agendar tu renovación otro día. Cuando quieras, también puedes escribir *renovar*." y guarda la cita sin fecha (`pendiente_fecha`).

Spec-12 no tiene PASA final hasta cerrar ~~5d~~ ~~5e~~ ~~5f~~ la **5f-2** (WD 2026-12-07: "1 si", "si a las 3" y "2.- si").

**Alcance de la 5a, completado con el inventario del Implementador (2026-12-07):**
- **Por regla, entran:** `pilotoBoton.mapper` y sus dos usuarios, `specialButtons.step` y `navigation.step`. `ComprobanteAutomaticoInput` se queda para la 5c.
- **Imagen del gancho (WD 2026-12-07: "corregir como recomiendas"):** `ganchoImagen.service.ts` se corrige completo:
  - se quita el `as`;
  - se borra su copia de "archivo no encontrado" y se reusa `utils/fsErrors.isFileNotFoundError`.

  Cambio de comportamiento aceptado: un ENOTDIR (pedir una ruta que es carpeta) responde "no hay imagen" en vez de 500, igual que en las fotos de prospectos.
- **Renombres por regla (inglés):** `PILOTO_PAYMENT_BUTTONS`, `PILOTO_STREAK_BUTTON`, `PILOTO_HOOK_BUTTON`, `PILOTO_SEND_RECEIPT_BUTTON` y `HOOK_IMAGE_FORMATS`.
- **`isGanchoImagenMimeType`:** pasa a ser guard de frontera (`value: unknown`). Revisa una lista `["image/jpeg","image/png"] as const` con `.some`, lo que cierra el hueco inalcanzable de "constructor"/"toString".

**Librerías evaluadas para 5a, 5b y 5c (especialista, 2026-12-05). WD: "sí, ninguna librería, que empiece la 5a".**
| Pieza | Candidatas revisadas | Decisión |
|---|---|---|
| Formatos y tope de la imagen del gancho | multer (ya instalado, aplica `limits.fileSize`) | Código propio: es regla de Meta. El límite pasa a limits.constants en la 5a. |
| Revisión de los primeros bytes del archivo (`fileSignature.ts`) | file-type 22.3.0, magic-bytes.js 1.13.1 | Código propio. Una librería cambia la clasificación (ftyp, HEIC/MOV), y file-type exige Node 22 o más. Ninguna ronda toca este archivo. |
| Limpieza del texto de botones (`toSpacelessKey`) | @sindresorhus/slugify 4.0.1, any-ascii 0.3.3 | Código propio. Esas librerías transliteran los emojis en vez de quitarlos, y botones de cobranza dejarían de reconocerse. |
| Envío y rechazo de Meta | axios (instalado) | Nada nuevo. No hay reintentos: una plantilla reenviada se cobra dos veces. |
| Comprobante automático | — | Regla del negocio. El body del panel ya va con Zod. |
- Para la 5c: los campos `type`, `stage` y `stageComprobantePendiente` de `ComprobanteAutomaticoInput` reciben un type con nombre. Antes se hace grep por si ya existe.
- `multer` con rango `^` ya está en la deuda alta D (fijar versiones).

**Nombres en español que quedan para después (Arquitecto, 2026-12-05):**
- `sendPilotoTemplateToCliente` pasa a inglés en la **5a**, con sus usuarios.
- La palabra **"Piloto"** como nombre del dominio (`PilotoError`, `piloto.types`, `piloto.controller`, rutas…) está en todo el módulo. Renombrarla es una tarea por sí sola: se lleva a WD al cerrar la 5c. Hasta entonces el Revisor no la bloquea.

### B. Zod (aprobado)
- El body de crear plantilla del panel (`pilotoRequest.mapper`) se valida con un schema Zod en `src/schemas/pilotoTemplate.schema.ts`. Cambio aceptado por WD: un tipo raro en el body da 400, en vez de convertirse con `String()`.
- La respuesta de Meta en `getMediaUrl` también se valida con Zod en `src/schemas/`. Sin cambio de comportamiento: si no viene url, devuelve null.

- **Texto del 400 por datos inválidos en el piloto — APROBADO por WD (2026-12-05: "1, si"):** code `DATOS_INVALIDOS`, status 400, mensaje "Revisa los datos e intenta de nuevo." (el mismo de cobertura y prospectos).
- **Botón de `due_date_action` (WD, 2026-12-05: "pasame los datos de pago"):** en Meta el botón dice "Pásame los datos de pago", igual que el código (`PILOTO_PAGO_BOTONES.DATOS_PAGO`). No hay falla. El que está desactualizado es `PILOTO_DROGA_DEL_PAGO.md` §2.2.

- **Sin duplicar "datos inválidos" (Revisor, §6; hogar elegido por el Arquitecto, 2026-12-05):** el code `DATOS_INVALIDOS`, el status 400 y el mensaje "Revisa los datos e intenta de nuevo." quedan **una sola vez**, como constantes con nombre y TSDoc en `errors/DomainError.ts`, el archivo genérico de errores (§4). CoverageErrores, ProspectPanelErrores y PilotoErrores los importan. Mismo texto y mismo status: sin cambio de comportamiento.

### C. "Archivo no encontrado": una sola función, la más completa
- `utils/fsErrors.isFileNotFoundError` acepta **ENOENT y ENOTDIR**.
- `isMissingFileError` se borra de media.controller.
- Efecto aceptado: en `prospectMedia.service`, un ENOTDIR pasa a tratarse como "no existe".

### D. Deuda con prioridad alta (fuera de esta tarea)
- Timeouts en `getMediaUrl` y `downloadMedia`, porque §19 y §24 los piden. Es tarea propia porque cambia el comportamiento.
- Fijar versiones exactas de axios (1.20.0 instalada), express, mongoose y multer, junto con la deuda de `npm audit`.

## Panel de Estadísticas: corrección completa, sin excepción (WD, 2026-12-04)
WD: "Vamos con B, corregir, no excepsiones, y si sale otro arreglo, lo hacemos, vamos a dejar corriendo el arreglo hasta que quede bien muy importante que lo supervisen con las reglas duras."
- La excepción 1 del grupo C (borrar solo lo viejo) **no** se extiende al panel. `client/src/components/StatsPanel.tsx` y `client/src/types.ts` se corrigen **completos** contra las reglas duras.
- **`StatsPanel.tsx`:**
  - se parte en subcomponentes de ≤50 líneas (§25, §8);
  - la respuesta del servidor se valida con un schema **Zod** (ya instalado en client, 4.6.7) en `client/src/schemas/` (la carpeta del panel para schemas desde spec-10; corrección del Arquitecto, 2026-12-04), sin `as`;
  - `type` en vez de `interface`;
  - `onNavigate` con `PanelPath`;
  - funciones con `*Input`, TSDoc y límites en `client/src/lib/limits.ts`.
- **`client/src/types.ts` (el archivo único viejo):** se parte por dominio en `client/src/types/<dominio>.types.ts`, cada uno solo con `type`.
  - Las funciones y constantes (`API_BASE_URL`, `buildApiUrl`, `apiFetch`) van a `client/src/lib/`, reusando lo que ya exista en `lib/api.ts` (sin duplicar).
  - Lo que ya no use nadie (p.ej. los types de la pantalla de tips semanales, que se borró) se elimina.
  - Al final, `client/src/types.ts` desaparece y todos los imports apuntan al archivo nuevo.
- **Si al corregir aparece otro arreglo necesario,** se hace dentro de esta misma tarea y se avisa al Arquitecto. Cualquier pieza genérica nueva se consulta antes (§13).
- **El Revisor da NO PASA** mientras alguno de estos archivos, o un archivo que se toque por el cambio de imports, falle una regla dura. Cada archivo tocado se corrige completo.
- **Aviso de proceso:** el borrado en `stats.controller.ts` se hizo con un script, no con Edit, así que WD lo revisa en `git diff`. De aquí en adelante, todo cambio de producción va con Edit/Write para que pase por el IDE.

## Panel: "Solicitudes por confirmar" (versión sencilla; el expediente completo con semáforo es la tarea 4)
- **Pantalla nueva en el menú.** Lista los `Prospect` `POR_CONFIRMAR`, los más viejos primero. Cada uno muestra:
  - nombre, teléfono, campaña, estado y ciudad, tipo de cobertura y marcas;
  - qué vende, días, monto y plazo, pago estimado;
  - las 3 fotos y el comprobante (con sesión);
  - **cuánto tiempo le queda** de sus 24 horas, contado desde `lastUserInteractionAt`.
- **Botón "Cita confirmada"** con un selector de **día**, desde hoy en adelante.
  - Si ya pasaron las 24 horas, el botón se ve deshabilitado con el aviso: "Pasaron 24 horas desde su último mensaje: WhatsApp no deja escribirle. Espera a que vuelva a escribir."
- **Servidor** (todas con `requireAuth`, cuerpo con Zod):
  - `GET /api/prospects/pending`;
  - `POST /api/prospects/:id/confirm` con `{ visitDate }` (fecha ISO, solo día).
    - Escritura condicional a `POR_CONFIRMAR`: dos confirmaciones al mismo tiempo no mandan dos mensajes.
    - Valida las 24 h en el servidor → 409 "Pasaron 24 horas desde su último mensaje; WhatsApp no deja escribirle."
    - Si el día ya pasó → 400 "Elige un día de hoy en adelante."
    - Si ya no está `POR_CONFIRMAR` → 409 "Esta solicitud ya fue atendida."
  - Se guardan quién confirmó (`req.authUser`) y cuándo. DTO sin `_id` ni `__v`.
- **Media:** los archivos del prospecto se registran para que `findRegisteredMedia` los sirva solo con sesión, sin estáticos públicos (§23). Si eso toca un archivo con cascada, el Implementador avisa.

## Datos (en `Prospect`, no en `Conversation`)
- `businessDescription` (tope 300), `openDays` y `fullName` (tope 120);
- `businessPhotos` (hasta 3: `mediaUrl` y huella);
- `addressProof` (`mediaUrl` y tipo);
- `submittedAt`;
- `visitDate`, `confirmedBy` y `confirmedAt`;
- marca `FOTO_REPETIDA`;
- pasos nuevos en la lista cerrada con transiciones explícitas;
- outcomes nuevos: `POR_CONFIRMAR` y `CITA_CONFIRMADA`.

## Reglas técnicas
- **Entrada desde T10** solo si `closeProspect` de verdad cerró (carrera de spec-11). Tests lo prueba aquí.
- **Fechas:** `utils/fecha.ts` sobre **date-fns + @date-fns/tz + date-holidays** (ver "Fechas: librería"), zona `America/Mexico_City`. "Día no hábil", "próximo día hábil" y el día en español van como funciones con nombre en `utils/fecha.ts`; se busca antes de crear (§6).
- **Huella:** `crypto` (sha256) de Node.
- **Descarga de media:** se reutiliza `downloadIncomingMedia`.
- Sin PII en logs: ni nombre, ni teléfono, ni rutas.
- Límites en `limits.constants.ts`, incluido `PROSPECT_CONFIRM_WINDOW_MS` = 24 h; en el panel, `lib/limits.ts`.
- Reglas duras de siempre. Panel con tsc, lint y build en 0.

## Precisiones del Arquitecto sobre el diseño del Implementador (2026-12-04)
1. **"Seguir" en T10** mueve el paso RESULT → BUSINESS_DESCRIPTION con escritura condicional `{ waId, step: "RESULT", outcome: "EN_CURSO" }`. Solo el mensaje que gana pregunta N1. Desaparecen `enterProspectApplication` y el outcome `CALCULADORA_LISTA`.
2. **Pasos:** RESULT → BUSINESS_DESCRIPTION → OPEN_DAYS → PHOTOS → FULL_NAME → ADDRESS_PROOF → AWAITING_VISIT → DONE.
   - C1: AWAITING_VISIT + `POR_CONFIRMAR` + `submittedAt`.
   - Confirmar: DONE + `CITA_CONFIRMADA` + `visitDate`/`confirmedBy`/`confirmedAt`.
3. **En `POR_CONFIRMAR`:**
   - cualquier mensaje → C-espera;
   - "menú" y "regresar" → menú;
   - la palabra de campaña, "información" o pedir persona siendo no cliente → C-espera, **nunca reinicia**;
   - pasar con una persona no la cierra.
   - Las 24 h se reabren solas con `lastUserInteractionAt`.
4. **En `CITA_CONFIRMADA`**, si escribe la palabra de campaña:
   - hasta el día de la visita inclusive → se repite C2;
   - después del día de la visita → empieza una solicitud nueva.
5. **Media:** ya queda registrada como `Message` con su `mediaUrl`, y `findRegisteredMedia` la sirve con sesión. No se toca.
6. **Borrado a 7 días:** no existe en el código. Es la **tarea 5 (borrado automático)** del orden aprobado; no entra aquí.
7. **Cascadas aprobadas (aplicar la regla):** `utils/fecha.ts` completo (`fechaMananaMx({ now })`, arrastra 1 llamada en `renovacion.flow.ts`) y `utils/fileSignature.ts` completo con la firma PDF (`%PDF`), `pdf` en `FileKind` y arrastre a `routes/api/uploads.ts`.
8. **`node-cron` se queda:** lo usa `webhookWorker.service` (corrección del Implementador).

## Fechas: librería (WD, 2026-12-04)
WD (enojado con razón): "en vez de poner una libreria vamos a hacer la rueda otra vez?". El Arquitecto había escrito "no hace falta librería" **sin consultar al especialista**; fue error suyo. Se consultó al especialista: su recomendación fue `Intl` nativo + Zod `z.iso.date()`, y la alternativa date-fns.
- **Decisión de WD:** "date-fns con dias habiles y festivos, fines de semana, pero traido a mexico actualizado ano con ano".
  - Servidor: `date-fns@4.4.0` + `@date-fns/tz@1.5.0`, versión pinneada, para todas las fechas nuevas.
  - **Días hábiles de México:** se excluyen fines de semana y **festivos oficiales**, con una fuente que se actualice año con año. Resuelto abajo (date-holidays).
  - El `utils/fecha.ts` que el Implementador escribió a mano con `Intl` se **reescribe sobre date-fns** cuando se instale.
- **Festivos (WD, 2026-12-04):** "jueves y viernes santo son oficiales, todos los oficiales bancarios". Día no hábil = sábado, domingo o festivo bancario de México: los de la LFT art. 74, más Jueves y Viernes Santo, 2 de noviembre y 12 de diciembre.
- **Librería de festivos (WD, 2026-12-04: "acepto lo que me recomendaste"):** `date-holidays@3.40.0`, versión pinneada. No se usa la 4.x, que pide Node >= 26.
  - Se toman solo los festivos de México con tipo `public` y `bank`.
  - **Excepción de licencia aprobada por WD:** los datos de festivos de date-holidays son CC-BY-SA-4.0 (copyleft), que §13 no permite. WD la acepta porque se usa solo dentro del servidor y no se distribuye.
  - El especialista la revisó: no manda datos fuera y no tiene avisos propios. Trae varias dependencias transitivas; el Revisor verifica `npm audit`.
- **Instalación:** en `server/`, `date-fns@4.4.0`, `@date-fns/tz@1.5.0` y `date-holidays@3.40.0`, con versión exacta (`--save-exact`).
- **Nota legal del especialista:** el festivo del cambio de Presidente es el **1 de octubre cada 6 años** desde la reforma de 2024 (DOF 30-09-2024). date-holidays ya lo tiene.
- **Efecto en C1-finde:** la regla pasa a ser "**día no hábil**" (fin de semana o festivo), no solo sábado o domingo. El texto dice el **próximo día hábil**, no "lunes" fijo. Redacción aprobada por WD (ver "Textos propuestos").
- **Panel:** el selector de día es `<input type="date">`, el calendario propio del navegador, sin librería. `min` = hoy en México.

## Librerías evaluadas
- **Fechas:** date-fns 4.4.0, @date-fns/tz 1.5.0 y date-holidays 3.40.0, consultadas con el especialista y aprobadas por WD (ver "Fechas: librería"). Sustituye lo que antes decía "Intl, sin librería".
Lo demás no necesita librería:
- huella con `crypto`;
- tipo de archivo con `fileSignature` (ya existe);
- validación con Zod (ya instalado);
- selector de día con `<input type="date">` nativo.

## Orden
1. Paso 1: borrar el onboarding viejo (con aviso de cascada).
2. Types, constantes y modelo.
3. Flujo del bot.
4. Rutas del panel.
5. Pantalla del panel.
6. Tests → Revisor (con el candado 2) → WD en el IDE.

## Ronda 6: CAT por plazo (WD, 2026-12-07)
WD (2026-12-07):
- "El CAT cambia por plazo, es decir el CAT para el de 4 es diferente al de 8 y diferente al de 12 y diferente al de 16";
- "de moento SIN PANEL, ponme place holders ahorita para cada uno, al final valido y los pongo yo. montos no cambia y el calculo del pago por semana dependiendo del plazo se mantiene igual. solo el CAT informativo cambia".

**Qué cambia:** en T10, la línea del CAT muestra el valor del **plazo que eligió el prospecto**.
- Ejemplo: "Con *$8,000* a *8 semanas*, tu pago sería de *$1,200 por semana*." y debajo "CAT promedio *[CAT_8_SEMANAS]*% sin IVA, para fines informativos y de comparación."

**Lo que no cambia:**
- el CAT no depende del monto;
- el cálculo del pago semanal;
- el resto del texto de T10, incluido "CAT promedio … sin IVA, para fines informativos y de comparación" (WD no pidió cambiarlo);
- los botones.

**Cómo:**
- **Tabla en `shared/prospectMessages.constants.ts`:** un CAT por cada plazo de `PLAZOS_SEMANAS` (4, 8, 12 y 16), con TSDoc.
  - Su type con nombre va en `types/prospect.types.ts`, llaveado por `PlazoSemanas` para que no falte ningún plazo.
  - Placeholders: `[CAT_4_SEMANAS]`, `[CAT_8_SEMANAS]`, `[CAT_12_SEMANAS]` y `[CAT_16_SEMANAS]`.
- **`buildResultText`** (mappers/prospectMessages.mapper.ts) arma la línea del CAT con el valor del plazo. `RESULT_DISCLAIMER_TEXT` conserva el resto del aviso, con el mismo texto.
- **Sin panel:** WD pone los 4 valores al final, en el IDE. Se cambia solo el texto dentro de los corchetes y las pruebas de esos 4 valores.
- **Librerías:** ninguna. Es un dato del negocio, no una pieza genérica; no aplica consulta al especialista.
- **Proceso de siempre:**
  - Tests fija hoy T10 por plazo (los 4) con el placeholder actual;
  - el Revisor toma su foto;
  - el Implementador manda su inventario y luego edita;
  - después, Tests y el Revisor.
- **Cambio de comportamiento aprobado:** solo la línea del CAT de T10, que pasa del placeholder único al del plazo elegido.
- **Sigue bloqueando el deploy** hasta que WD ponga los 4 valores reales.


**Inventario de la ronda 6 (Implementador, 2026-12-07); decisiones técnicas del Arquitecto:**
- **Archivos:** `shared/prospectMessages.constants.ts`, `types/prospect.types.ts` y `mappers/prospectMessages.mapper.ts`. Ninguno arrastra a otros; la firma de `buildResultText` no cambia.
- **El valor del CAT es texto**, tal cual se muestra antes del "%", sin formatearlo. Su type con nombre es neutral (`CatDisplayValue = string`, con TSDoc) porque la palabra "promedio" puede cambiar. WD solo reemplaza lo que va entre comillas.
- **La línea del CAT se arma como template en `buildResultText`**, igual que la línea del estimado, para no reemplazar marcadores con regex. La frase fija vive una sola vez.
- Gate automático de deploy (falla si queda `[CAT_` en el código): sugerido por el Revisor. Queda pendiente de WD para después de esta ronda.
- **Ronda 6 ✅ PASA del Revisor (2026-12-07):** 2600/2600; typecheck, lint y deps en 0. En T10 solo cambia el valor del CAT, que ahora sale del plazo elegido. **Pendiente de WD antes del deploy:** poner los 4 valores reales en `RESULT_CAT_BY_TERM` (shared/prospectMessages.constants.ts) y decidir si se agrega el gate automático de `[CAT_`.
- **Gate automático de `[CAT_`:** WD (2026-12-07): "yo creo que de momento no. dejemoslo asi". No se agrega; WD pone los valores a mano antes del deploy.
- **"sin IVA":** WD (2026-12-07): "el texto del CAT tiene que decir sin IVA". Verificado: la línea ya lo dice (mappers/prospectMessages.mapper.ts:149) y las pruebas de T10 lo fijan literal.
- **Valores reales del CAT ✅ (WD, 2026-12-07, puestos a mano en su IDE):** 4 → 764.8, 8 → 724.4, 12 → 683.9 y 16 → 647.6. Tests actualizó los esperados y el Revisor dio PASA (2600/2600). El CAT ya no bloquea el deploy. Observación pendiente: los TSDoc de `RESULT_CAT_BY_TERM` y `CatDisplayValue` todavía hablan de placeholders.
