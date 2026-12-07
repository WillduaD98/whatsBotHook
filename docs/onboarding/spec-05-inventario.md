# Spec 05 · Fase 1a — Inventario de comportamientos del módulo de clientes (menú de cliente, pagos y piloto)

**Autor:** Tests (2026-12-01). **Fuente:** el working tree de hoy. Las líneas citadas son de estos archivos:
- `server/src/flows/cliente.flow.ts` (389 líneas);
- `flows/pilotoPago.flow.ts` (89);
- `flows/pilotoRacha.flow.ts` (20);
- `services/pilotoTemplates.service.ts` (73);
- `services/clienteCredito.service.ts` (49);
- `services/credit.service.ts` (`findCreditByNumber`, 30–34).

Sin código todavía.
**Para qué:** que la Fase 1b fije con tests **qué hace hoy** cada rama antes de que la Fase 2 la mueva. Cada "rareza" se **caracteriza tal cual**: el test fija el comportamiento actual, y arreglarla es decisión de WD aparte.

---

## 1. Cómo funciona (resumen en simple)

El cliente entra al **menú de cliente** de dos formas:
- con el botón "Soy cliente" o escribiendo "cliente" (escalera E10/E15);
- desde el piloto, si toca un botón de pago y no está ligado.

Desde el menú elige una de dos opciones:
- **"Datos para pagar":** escribe su número de crédito, confirma su nombre (Sí/No) y recibe CLABE y referencia.
- **"Ya pagué":** la misma verificación; después manda la foto o el PDF del comprobante, que queda **en revisión** hasta que un asesor lo valida desde el panel.

Los clientes del **piloto** están ligados por su WhatsApp (`ClienteCredito` → `Credit`), así que **no** se les pide el número:
- Sus botones de plantilla ("Ya pagué", "Pásame los datos de pago", "Necesito ayuda") van directo.
- Cualquier foto o PDF que manden se toma como comprobante en automático.

La escalera llama a `handleClienteFlow` cuando el stage empieza con `CLIENTE:` (E13, `activeFlows.step.ts:21–36`). Con el resultado hace esto:
- `goToMainMenu` → **menú principal** (`sendMainMenu`: `stage "start"`, `lastIntent "SALUDO"`, **`slots: {}`**, oferta apagada, botones);
- `handled` → termina;
- `handled:false` → sigue bajando.

**Formato de los mensajes con botones en el historial (`formatInteractiveForLog`, 61–63):** se guarda `"<cuerpo>\n\nOpciones: <título1> | <título2>"` con `type: "interactive"` y el `messageId` que devolvió Meta (`apiRes.messages[0].id`; puede ser `undefined`).

**Estado del cliente** (`slots.cliente`, type local `ClienteSlots`, 52–57):
- `attempts` (intentos fallidos);
- `numeroCredito`;
- `nombre`;
- `purpose`: `"datos_pago"` | `"comprobante"`.

Los demás `slots` de la conversación se conservan (`baseSlots`).

---

## 2. Escape al menú (cualquier stage `CLIENTE:*`)

| # | Condición de entrada | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| C0 | `type !== "interactive"` y `normalizeText(text)` es **exactamente** `menu`, `0` o `regresar` ("Menú", " REGRESAR ", "menú!"). Cuenta también un botón de **plantilla** (`type "button"`). | `{ handled: true, goToMainMenu: true }` → menú principal (limpia `slots`, incluido `slots.cliente`). No llama nada más. Corre **antes** de mirar el stage, así que aplica también a un stage `CLIENTE:*` desconocido. | 65–69, 232–235 | 🟡 `isMenuExitWord` (la misma regla, en utils) sí; esta rama no |

---

## 3. `handleClienteFlow` por stage

### 3.1 `CLIENTE:menu`
| # | Condición | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| C1 | botón `CLIENTE_MENU_PRINCIPAL` | `{ handled: true, goToMainMenu: true }` → menú principal. | 238–240 | ❌ |
| C2 | botón `CLIENTE_DATOS_PAGO` | `updateConversationState(waId, { stage: "CLIENTE:espera_num_credito", slots: { ...baseSlots, cliente: { attempts: 0, purpose: "datos_pago" } } })` → `sendText` **"Escribe tu número de crédito"** + `saveOutgoingMessage({ waId, text })` (sin messageId). `{ handled: true }`. | 241–244, 141–154 | ❌ |
| C3 | botón `CLIENTE_COMPROBANTE` ("🧾 Ya pagué") | Igual que C2 con `purpose: "comprobante"`. | 246–249 | ❌ |
| C4 | Cualquier otra cosa (texto, otro botón, media) | Re-envía el **menú de cliente** (ver M1). `{ handled: true }`. | 250–251 | ❌ |

### 3.2 `CLIENTE:espera_num_credito`
| # | Condición | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| C5 | `text` vacío tras `trim` (p.ej. foto sin caption) | `sendText` "Escribe tu número de crédito" + guardar. **No** suma intento ni cambia estado. | 255–259 | ❌ |
| C6 | `findCreditByNumber(text)` → `null`. Pasa si no hay dígitos, si no existe o si está inactivo. | `attempts = (slots.cliente.attempts ‖ 0) + 1` → `updateConversationState(waId, { slots: { ...baseSlots, cliente: { attempts, purpose } } })`: **borra** `numeroCredito`/`nombre`, conserva `purpose` y **no** cambia el stage. Envía `sendText` + guardar con este texto:<br>– con `attempts < 2`: **"No encontramos ese número, verifícalo."**;<br>– con `attempts ≥ 2` y `CONTACTO_TEL` definido: **"No encontramos ese número, verifícalo o comunícate al <tel>."**. | 261–270, 79–87 | ❌ |
| C7 | Crédito encontrado | `updateConversationState(waId, { stage: "CLIENTE:confirma_nombre", slots: { ...baseSlots, cliente: { attempts: <los de antes ‖ 0>, numeroCredito: credit.numeroCredito, nombre: credit.nombre, purpose } } })` → `sendButtons` **"¿Tu nombre es <display>?"** con `[CLIENTE_NOMBRE_SI "Sí", CLIENTE_NOMBRE_NO "No"]` + guardar como interactive. `display` = `formatClienteDisplayName` (ver C20). | 272–286, 185–199 | ❌ |

### 3.3 `CLIENTE:confirma_nombre`
| # | Condición | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| C8 | botón `CLIENTE_NOMBRE_SI` y la **segunda** búsqueda (`findCreditByNumber(slots.cliente.numeroCredito)`) da `null`. Pasa si el crédito se desactivó entre medio o si `numeroCredito` falta. | `updateConversationState(waId, { stage: "CLIENTE:espera_num_credito", slots: { ...baseSlots, cliente: { attempts: 0, purpose } } })` → `sendText` **"No encontramos ese número, verifícalo."** (siempre sin teléfono) + guardar. | 290–304 | ❌ |
| C9 | `CLIENTE_NOMBRE_SI`, crédito vigente, `purpose === "comprobante"` | 1) `updateConversationState(waId, { clienteVerificado: true })`.<br>2) `updateConversationState(waId, { stage: "CLIENTE:espera_comprobante" })`: `slots.cliente` se conserva tal cual.<br>3) `sendText` **"Envíame la foto o el PDF de tu comprobante de pago."** + guardar. | 310, 315–320, 156–165 | ❌ |
| C10 | `CLIENTE_NOMBRE_SI`, crédito vigente, `purpose` `"datos_pago"` **o ausente** (conversaciones viejas) | 1) `clienteVerificado: true`.<br>2) **sendDatosPago** (M2) con el crédito **recién leído**.<br>3) `updateConversationState(waId, { stage: "start", lastIntent: "SALUDO", slots: <baseSlots sin cliente> })`.<br>**No** manda menú ni mensaje de cierre. | 310, 314, 322–326 | ❌ |
| C11 | botón `CLIENTE_NOMBRE_NO` | `attempts + 1` → `updateConversationState(waId, { stage: "CLIENTE:espera_num_credito", slots: { ...baseSlots, cliente: { attempts, purpose } } })`. Envía **dos** mensajes, cada uno con `sendText` + guardar:<br>1) **"Ese número no corresponde, verifícalo."**, o con `attempts ≥ 2` y teléfono "…verifícalo o comunícate al <tel>.";<br>2) "Escribe tu número de crédito". | 329–340, 89–92 | ❌ |
| C12 | Cualquier otra cosa (texto "sí", foto…) | Re-envía "¿Tu nombre es <display>?" con Sí/No, donde `display` sale de `slots.cliente.nombre`. Sin cambios de estado. | 342–344 | ❌ |

### 3.4 `CLIENTE:espera_comprobante`
| # | Condición | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| C13 | No es `image`/`document` **con** `mediaUrl`: texto, audio, o foto cuya descarga falló | `sendText` "Envíame la foto o el PDF de tu comprobante de pago." + guardar. Sin cambios de estado. | 348–352 | ❌ |
| C14 | `image`/`document` con `mediaUrl` | 1) `createPaymentProof({ waId, numeroCredito: slots.cliente.numeroCredito, mediaUrl, mimeType })`: guarda en BD con status por defecto `pendiente`.<br>2) `updateConversationState(waId, { stage: "CLIENTE:comprobante_pendiente" })`. Pasa **antes** de enviar, para no duplicar el comprobante en un reintento.<br>3) `sendButtons` **"✅ Recibimos tu comprobante. En breve lo validaremos."** con `[CLIENTE_REENVIAR_COMPROBANTE "Reenviar comprobante"]` + guardar como interactive. | 354–366, 201–212 | ❌ |

### 3.5 `CLIENTE:comprobante_pendiente`
| # | Condición | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| C15 | botón `CLIENTE_REENVIAR_COMPROBANTE` | `PaymentProof.findOneAndUpdate({ waId, status: "pendiente" }, { $set: { status: "regresado_por_cliente" } }, { sort: { createdAt: -1 } })`: **directo al modelo**, solo el más reciente. Luego `{ handled: true, goToMainMenu: true }` → **menú principal**. Si no hay pendiente, no cambia nada y va igual al menú. | 370–381 | ❌ |
| C16 | Cualquier otra cosa, incluida una **foto nueva** | `sendButtons` **"⏳ Tu comprobante sigue en revisión. En breve lo validaremos."** con `[Reenviar comprobante]` + guardar. La foto **no** se guarda como comprobante. | 383–385 | ❌ |

### 3.6 Stage `CLIENTE:*` desconocido
| # | Condición | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| C17 | Ningún stage coincide y no es escape | `{ handled: false }` → la escalera sigue bajando. | 388 | ❌ |

---

## 4. Funciones exportadas de `cliente.flow.ts` (fuera de la máquina de estados)

| # | Función | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| C18 | `enterClienteMenu(waId, opts)` | `updateConversationState(waId, { stage: "CLIENTE:menu", lastIntent: "CLIENTE" })`. **No** toca `slots`, así que se queda un `slots.cliente` viejo. Luego envía el menú de cliente (M1). | 136–139 | ❌ (la escalera lo simula) |
| C19 | `enterComprobanteConCredito(waId, baseSlots, numeroCredito, opts)` | `updateConversationState(waId, { stage: "CLIENTE:espera_comprobante", lastIntent: "CLIENTE", slots: { ...baseSlots, cliente: { attempts: 0, numeroCredito, purpose: "comprobante" } } })` → "Envíame la foto o el PDF de tu comprobante de pago." + guardar. Se salta la verificación y **no** marca `clienteVerificado`. | 170–183 | ❌ |
| C20 | `formatClienteDisplayName(nombre)` (puro) | Separa por espacios: `""` → `""`; una palabra → esa palabra; dos o más → `"<primera> <Inicial de la segunda en mayúscula>."` ("ana maría ruiz" → "ana M."). La primera palabra **no** se capitaliza. | 72–77 | ❌ |
| C21 | `sendClienteMenu(to, opts)` | `sendButtons(to, CLIENTE_MENU_BODY_TEXT, CLIENTE_MENU_BUTTONS, opts)`. Si falla: `console.error("[cliente.flow] sendClienteMenu error:", error.response.data ‖ error)` y **relanza**. | 115–122 | ❌ |
| C22 | `sendDatosPago(waId, { clabe, referencia }, opts)` | Ver M2. | 104–113 | ❌ |
| — | Constantes exportadas: 5 stages, `CLIENTE_MENU_BODY_TEXT`, `CLIENTE_MENU_BUTTONS`, type `ClienteFlowResult` | Se usan en `specialButtons.step`, `paymentProof.controller` y `pilotoPago.flow` (§9). | 12–26, 59 | — |

**Mensajes compartidos:**
- **M1 · Menú de cliente** (`sendClienteMenuAndLog`, 124–133). `sendButtons` con **"👤 \*Menú de cliente\*\n\n¿Qué necesitas?"** y los botones `[CLIENTE_DATOS_PAGO "💳 Datos para pagar", CLIENTE_COMPROBANTE "🧾 Ya pagué", CLIENTE_MENU_PRINCIPAL "↩️ Menú principal"]`. Se guarda como interactive con su messageId.
- **M2 · Datos de pago** (`sendDatosPago`, 104–113). Tres `sendText` seguidos, cada uno con su `saveOutgoingMessage({ waId, text })` **sin messageId**:
  1. **"Cuenta CLABE a depositar: <clabe>"**;
  2. **"Número de referencia (concepto): <referencia>"**;
  3. **"📋 Copia la CLABE y la referencia para tu transferencia. Con estas tu puedes realizar tu transferencia."**

---

## 5. Piloto: pagos (`pilotoPago.flow.ts`)

| # | Condición de entrada | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| P1 | `handlePilotoPagoBoton` con `boton "AYUDA"` (plantilla "Necesito ayuda"). Lo llama la escalera **en cualquier stage** (E3). | `enterAsesor(waId, opts)`: `stage "ASESOR"`, `lastIntent "ASESOR"`, `sendText(buildReply("ASESOR"))` + guardar. **No** consulta si está en el piloto. | 51–54 | 🟡 la escalera lo simula; el flow no |
| P2 | `YA_PAGUE` o `DATOS_PAGO`, y `findClienteConCredito(waId).credit` es `null`. Pasa si no está en el piloto o si su `numeroCredito` no está activo en Créditos. | `enterClienteMenu` (C18), sin texto que explique por qué. | 56–60 | ❌ |
| P3 | `DATOS_PAGO` ("Pásame los datos de pago") con crédito | 1) `sendDatosPago` (M2).<br>2) `sleep(4000)`.<br>3) `sendButtonsAndLog` **"¿Ya hiciste tu pago? 🙌\nToca el botón y mándanos la foto o el PDF de tu comprobante 🧾"** con `[PILOTO_MANDAR_COMPROBANTE "🧾 Mandar comprobante"]`; se guarda como interactive con messageId solo si vino.<br>**No** cambia el stage. | 62–65, 41–45 | ❌ |
| P4 | `YA_PAGUE`, sea la plantilla "Ya pagué" o el interactive `PILOTO_MANDAR_COMPROBANTE`, con crédito | `enterComprobanteConCredito(waId, slots ?? {}, credit.numeroCredito, opts)` (C19). Pasa aunque haya un comprobante en revisión. | 67 | ❌ |
| P5 | `recibirComprobanteLigado` (E5: foto o PDF descargado, fuera de `PRE_SOLICITUD*` y de `comprobante_pendiente`) y **no** ligado | Devuelve `false` → la escalera sigue. Sin efectos. | 73–75 | 🟡 la escalera sí; el flow no |
| P6 | Igual, **ligado** | `handleClienteFlow({ stage: "CLIENTE:espera_comprobante", type, text: "", slots: { ...slots, cliente: { attempts: 0, numeroCredito, purpose: "comprobante" } }, mediaUrl, mimeType, … })` → mismo efecto que C14: PaymentProof, stage `comprobante_pendiente` y "✅ Recibimos tu comprobante…" con el botón. **Ignora** lo que devuelve `handleClienteFlow` y devuelve `true`. | 77–88 | ❌ |

## 6. Piloto: racha (`pilotoRacha.flow.ts`)

| # | Condición | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| R1 | `explicarRacha(waId, opts)` (E4, botón "¿Para qué sirve mi racha?") | `findClienteCreditoByWaId(waId)` → `buildExplicacionRacha(cliente ? cliente.racha : null)`. Manda **3** `sendTextAndLog` (cada uno guarda con su messageId si vino), con `sleep(2500)` **entre** mensajes: dos pausas, ninguna antes del primero. **No** cambia el stage. Textos exactos en `mappers/rachaMensajes.mapper.ts`:<br>1. "🔥 \*¿Qué es tu racha?\*…";<br>2. "🔓 \*¿Qué desbloqueas?\*…";<br>3. "🎁 Y muy pronto…" + `"\n\nHoy llevas *<racha> pagos* en tiempo y forma."` solo si hay perfil + `"\n¡Sigue así! 💪"`. | 12–20 | 🟡 los textos sí (`rachaMensajes.mapper.test.ts`); el envío no |

## 7. Piloto: plantillas desde el panel (`pilotoTemplates.service.ts`)

`enviarPlantillaPiloto(waId, { plantilla, monto, fecha, beneficio })` se llama desde `POST /api/chats/:waId/piloto-template`. El `waId` viene con `trim`, **sin normalizar**.
| # | Condición | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| T1 | `findClienteConCredito(waId).cliente` es `null` | lanza `PilotoError("CLIENTE_NO_EN_PILOTO")` (404). No se envía nada. | 16–18 | ❌ |
| T2 | Hay perfil, pero `credit` es `null` | `PilotoError("CREDITO_NO_ENCONTRADO")` (404). | 19 | ❌ |
| T3 | Datos completos | `armarPlantillaPiloto({ nombre: credit.nombre, racha, nivel, limite }, input)` → `{ bodyParams, headerText, preview }`. Los errores del mapper (monto, fecha…) suben **antes** de cualquier envío. | 21, 52–53 | 🟡 el mapper sí (`pilotoTemplate.mapper.test.ts`) |
| T4 | `plantilla === "prox_credito_gancho"` sin imagen guardada | `PilotoError("FALTA_IMAGEN_GANCHO")` (409), antes de enviar. | 25–29, 54 | ❌ |
| T5 | gancho con imagen | `fs.readFile(imagen.path)` → `uploadImageMedia({ buffer, filename, mimeType })` → `headerImageId`. Se sube **en cada envío**. | 32–36, 55 | ❌ |
| T6 | Envío | `sendTemplate(waId, { name: plantilla, bodyParams, headerImageId?, headerText? })`. Las claves solo van si tienen valor. | 57–62 | ❌ |
| T7 | Meta rechaza: error de axios cuyo cuerpo reconoce `pilotoErrorDesdeMeta` | `console.error("[piloto] Meta rechazó <plantilla>:", detalle)` → lanza `PilotoError(codigo, detalle)`. | 39–47 | 🟡 el mapper sí (`metaTemplateError.mapper.test.ts`) |
| T8 | Otro error: red, o axios sin cuerpo reconocible | Se **relanza** tal cual → 500. | 44 | ❌ |
| T9 | Éxito | Devuelve `saveOutgoingMessage({ waId, text: preview, type: "template", messageId?, mediaUrl?: imagen.url, mimeType?: imagen.mimeType, metadata: { template: plantilla, variables: bodyParams } })`. El controller responde 200 con eso. | 63–72 | ❌ |

## 8. Servicios

| # | Función | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| S1 | `findClienteCreditoByWaId(waId)` | `ClienteCredito.findOne({ waId: normalizeTo(waId.trim()), activo: true }).lean<ClienteCreditoLean>()`. "521…" y "52…" encuentran el mismo perfil. | clienteCredito 14–16 | ❌ |
| S2 | `findClienteConCredito(waId)` | `{ cliente, credit }`. `credit = cliente ? findCreditByNumber(cliente.numeroCredito) : null`. Si no hay perfil, **no** consulta Credit. Retorno sin type declarado; `credit` es documento Mongoose (no lean). | 20–24 | ❌ |
| S3 | `cargarClientesCreditoDesdeCsv(rows)` | `clasificarFilasPiloto(rows)` → `{ recibidos, inputs, errores }`. Con 0 inputs devuelve `{ recibidos, insertados: 0, actualizados: 0, omitidos: errores.length, errores }` sin tocar BD. Si hay inputs, hace un `ClienteCredito.bulkWrite` con un upsert por `waId` (`$set` de los demás campos, `setDefaultsOnInsert`, `ordered: false`). `insertados`/`actualizados` salen de `upsertedCount`/`modifiedCount`. Un error de BD **sube** entero. | 27–49 | 🟡 la clasificación sí (`clienteCreditoCsv.mapper.test.ts`); el servicio no (en `credits.upload.test.ts` está aislado) |
| S4 | `findCreditByNumber(raw: unknown)` | `normalizeCreditNumber(raw)`: solo dígitos. Si queda vacío → `null`. Si no, `Credit.findOne({ numeroCredito, activo: true })`, documento Mongoose sin `.lean()`. Los ceros a la izquierda cuentan ("000123" ≠ "123"). | credit.service 30–34 | ❌ (`normalizeCreditNumber` sí) |

**Fallos (todo el módulo):** salvo C21 (que loguea y relanza) y T7 (que convierte el error), cualquier excepción de Meta o de BD **sube**. En el webhook la atrapa el worker y reintenta; en el panel, el `errorHandler` responde 500.

---

## 9. Quién llama a cada exportación

| Export | Llamadores (producción) | Tests que lo tocan hoy |
|---|---|---|
| `handleClienteFlow` | `incomingSteps/activeFlows.step.ts:25` (E13); `pilotoPago.flow.ts:78` | mockeado en la escalera (`incomingMessage.buttons.test.ts`) |
| `enterClienteMenu` | `incomingSteps/navigation.step.ts:24` (E10); `incomingSteps/keywords.step.ts:15` (E15); `pilotoPago.flow.ts:58` | mockeado en la escalera (text/prep/buttons) |
| `enterComprobanteConCredito` | `pilotoPago.flow.ts:67` | — |
| `sendDatosPago` | `pilotoPago.flow.ts:42` | — |
| `CLIENTE_STAGE_ESPERA_COMPROBANTE` | `pilotoPago.flow.ts:80` | — |
| `CLIENTE_STAGE_COMPROBANTE_PENDIENTE` | `incomingSteps/specialButtons.step.ts:60` (E5); `controllers/paymentProof.controller.ts:51` (saca la conversación de la espera al revisar) | — |
| `sendClienteMenu`, `formatClienteDisplayName`, `CLIENTE_STAGE_MENU`/`_ESPERA_NUM_CREDITO`/`_CONFIRMA_NOMBRE`, `CLIENTE_MENU_BODY_TEXT`, `CLIENTE_MENU_BUTTONS`, `ClienteFlowResult` | **solo dentro de `cliente.flow.ts`**: se exportan sin necesidad | — |
| `handlePilotoPagoBoton`, `recibirComprobanteLigado` | `incomingSteps/specialButtons.step.ts:44, 63` (E3, E5) | mockeados en la escalera |
| `PilotoPagoBotonParams`, `ComprobanteLigadoParams` (types) | solo `pilotoPago.flow.ts` (types exportados desde un flow) | — |
| `explicarRacha` | `incomingSteps/specialButtons.step.ts:51` (E4) | mockeado en la escalera |
| `enviarPlantillaPiloto` | `controllers/piloto.controller.ts:21` | — |
| `findClienteCreditoByWaId` | `pilotoRacha.flow.ts:13`; `renovacion.flow.ts:178`; `clienteCredito.service.ts:21` | — |
| `findClienteConCredito` | `pilotoPago.flow.ts:56, 74`; `pilotoTemplates.service.ts:17`; `renovacion.flow.ts:156` | — |
| `cargarClientesCreditoDesdeCsv` | `controllers/credits.controller.ts:31` | aislado en `credits.upload.test.ts` |
| `findCreditByNumber` | `cliente.flow.ts:261, 292`; `clienteCredito.service.ts:22` | — |

**Lo que ya tiene test hoy:** solo las piezas puras de alrededor:
- `pilotoBoton.mapper`;
- `rachaMensajes.mapper`;
- `pilotoTemplate.mapper`;
- `metaTemplateError.mapper`;
- `clienteCreditoCsv.mapper`;
- `normalizeCreditNumber`/`normalizeTo`;
- `isMenuExitWord`.

**Ningún archivo de los 6 tiene test directo.** La escalera los reemplaza por mocks.

---

## 10. Rarezas (se caracterizan tal cual; WD decide cuáles se arreglan)

1. **Una frase de "regresar" no saca del flujo de cliente.** Solo la palabra exacta lo hace (C0, 66–69). Fuera del flujo, "regresar al menú" sí lleva al menú (E17), pero E13 corre antes:
   - en `espera_num_credito` se busca como número y **suma un intento fallido**;
   - en los demás stages, re-envía la pregunta.
2. **Un botón tocado en `espera_num_credito` se toma como número** (C6, 255–270). Por ejemplo, un botón viejo "💳 Datos para pagar": no tiene dígitos → "No encontramos ese número" + intento. El escape tampoco aplica a botones.
3. **Cualquier dígito del texto cuenta como número de crédito** (C6 + `normalizeCreditNumber`). "tengo 2 créditos" busca "2"; "hola" no tiene dígitos y suma intento.
4. **Las dos respuestas de "error" no son iguales:**
   - "nombre no corresponde" manda 2 mensajes: el aviso + "Escribe tu número de crédito" (C11, 335–338);
   - "número no encontrado" manda solo el aviso y no vuelve a pedirlo (C6, 266–268).
5. **El re-chequeo fallido al confirmar reinicia los intentos a 0** y nunca muestra el teléfono de contacto (C8, 296–302).
6. **No hay tope de intentos** (43–44). Desde el 2º fallo solo se agrega el teléfono, y el cliente puede seguir intentando sin límite.
7. **Escribir "sí" o "no" en `confirma_nombre` no cuenta.** Solo valen los botones; si no, re-envía la pregunta (C12, 342–344).
8. **Puede salir "¿Tu nombre es ?"** si `slots.cliente.nombre` está vacío (C12, 342).
9. **"Datos para pagar" termina sin menú ni cierre**, y deja el stage en `start` **después** de mandar los 3 mensajes (C10, 322–325). Si un envío falla, el reintento repite todo y llegan los datos duplicados. Es el orden contrario al que usa el comprobante (C14, 361–364), que cambia el stage antes de enviar.
10. **Una foto cuya descarga falló se contesta "Envíame la foto…"** sin decir que no llegó (C13, 348–352).
11. **"Reenviar comprobante" no deja reenviar** (C15, 370–381):
    - marca el pendiente como regresado y manda al **menú principal**;
    - para mandar otro hay que volver a "Soy cliente → Ya pagué" y verificar de nuevo;
    - si el comprobante ya se revisó, no cambia nada y va igual al menú.
12. **Una foto nueva con un comprobante en revisión se descarta** (C16, 383–385). E5 excluye ese stage, así que no se guarda como comprobante.
13. **Escapar con "menú" en `comprobante_pendiente` deja el comprobante `pendiente`** (C0). Al revisarlo, `paymentProof.controller` ya no mueve el stage (porque ya no está en espera), pero sí manda el resultado. Es probablemente lo deseado; se anota para que quede decidido.
14. **Se puede mandar un segundo comprobante mientras otro está en revisión.** Los botones de pago del piloto se atienden en cualquier stage (P4 + E3): "Ya pagué" o "🧾 Mandar comprobante" en `comprobante_pendiente` pasan a `espera_comprobante`.
15. **El comprobante automático corre antes que ASESOR** (P6 + E5 antes de E7). Si un cliente del piloto le manda una foto al asesor:
    - se crea un PaymentProof;
    - su conversación **sale de ASESOR** y queda en `comprobante_pendiente`.
16. **`recibirComprobanteLigado` ignora el resultado de `handleClienteFlow`** y siempre devuelve `true` (77–88). Además, el `slots.cliente` que arma **no se guarda**, porque C14 solo cambia el stage. En BD queda el `slots.cliente` que hubiera antes.
17. **Un cliente del piloto sin crédito activo que toca "Ya pagué" o "Pásame los datos" cae en el menú de cliente** sin explicación (P2, 56–60).
18. **`sendDatosPago` guarda los 3 mensajes sin `messageId`** (M2, 104–113), a diferencia de `sendTextAndLog` (_shared), que sí lo guarda. El panel no podrá ligar sus estados de entrega.
19. **`console.error` con el cuerpo de error de Meta** (C21, 118–119; T7, 45). Hay que revisar que no lleve PII (§22). La Fase 2 lo pasa al logger.
20. **La carga del piloto no tolera errores parciales** (S3, 45–47). Su `bulkWrite` no lee errores por fila: una fila rechazada por BD tumba toda la carga (500), mientras que el catálogo (`upsertCredits`) sí reporta por fila.
21. **`enviarPlantillaPiloto` no normaliza el `waId`** para enviar y guardar; la búsqueda sí (S1). Si el panel mandara "521…", el mensaje quedaría guardado bajo un `waId` distinto al de la conversación (controller 15, servicio 57/65).
22. **Un stage `CLIENTE:*` desconocido no queda atendido.** Acepta los escapes y todo lo demás devuelve `handled:false`, así que la escalera sigue (C17, 388).
23. **`findCreditByNumber` devuelve un documento Mongoose (sin `.lean()`) y respeta los ceros a la izquierda** (S4).
24. **Código duplicado o de más:**
    - `isMenuEscapeText` (66–69) duplica `isMenuExitWord` (utils), como ya señala el spec;
    - `SendOpts` (46) duplica el de `flows/_shared.ts`;
    - `formatInteractiveForLog` y las 3 copias de "sendButtons + guardar" (124–133, 185–212) repiten `sendButtonsAndLog`;
    - 8 exports de `cliente.flow.ts` no se usan fuera de él (§9).
25. **La imagen del gancho queda subida si Meta rechaza después** (T5→T6): se sube a Meta antes de enviar, así que un rechazo deja la imagen huérfana. Costo menor.
26. **Fuera de alcance, observado:** `mappers/clienteCreditoCsv.mapper.ts:22` tiene una regex literal `/\D/g` fuera de `utils/` que repite `normalizeCreditNumber`. No es de los 6 archivos; se anota para el Arquitecto.

---

## 11. Propuesta para la Fase 1b (qué aislar)

**Pieza bajo prueba (real, sin mock):**
- `cliente.flow.ts` completo: `handleClienteFlow`, `enterClienteMenu`, `enterComprobanteConCredito`, `sendDatosPago`, `sendClienteMenu`, `formatClienteDisplayName`;
- `pilotoPago.flow.ts` y `pilotoRacha.flow.ts`;
- `pilotoTemplates.service.ts` y `clienteCredito.service.ts`;
- `findCreditByNumber`.

**Puros reales:**
- `normalizeText`, `normalizeCreditNumber`, `normalizeTo`;
- `buildExplicacionRacha`, `armarPlantillaPiloto`, `pilotoErrorDesdeMeta`, `clasificarFilasPiloto`;
- `buildReply` (dentro de `enterAsesor`).

**Se aíslan (frontera; se observa con qué se les llama):**
| Colaborador | Por qué | Cómo |
|---|---|---|
| `services/whatsapp.service.js` (`sendText`, `sendButtons`, `sendTemplate`, `uploadImageMedia`) | Meta (red, token) | `vi.mock`. `sendButtons` responde `{ messages: [{ id }] }` para fijar el messageId guardado. Para T7, `sendTemplate` lanza un `AxiosError` real con el cuerpo de Meta. |
| `services/context.service.js` (`updateConversationState`, `saveOutgoingMessage`) | BD | `vi.mock`. Se fija el **orden** de llamadas: C14 cambia el stage antes de enviar; C10 envía antes de cambiar el stage. |
| Modelos `Credit` (`findOne`), `ClienteCredito` (`findOne().lean`, `bulkWrite`), `PaymentProof` (`findOneAndUpdate`) | BD (no hay `mongodb-memory-server`) | `vi.mock` del modelo. Así `findCreditByNumber`, `findClienteConCredito` y `findClienteCreditoByWaId` corren **reales** y se fija el filtro (`activo: true`, `waId` normalizado). |
| `services/paymentProof.service.js` (`createPaymentProof`) | BD | `vi.mock`; se fija su entrada. |
| `services/ganchoImagen.service.js` (`findGanchoImagen`) + `fs/promises.readFile` | BD + disco | `vi.mock`. |
| `utils/sleep.js` | Pausas de 4 s y 2,5 s | `vi.mock` → resuelve al instante y registra los ms. Se fija la pausa **entre** mensajes, no antes del primero. |
| `config/env` (`CONTACTO_TEL`) | Cambia el texto desde el 2º intento fallido | `vi.mock('../config/env.js')` con y sin teléfono. |
| `console.error` (C21, T7) | Se fija que se llama y que relanza o convierte | `vi.spyOn`. |

**Llamada directa:**
- `handleClienteFlow({ waId, stage, type, text, interactiveBtnId, slots, senderPhoneNumberId, mediaUrl, mimeType })` por cada fila C0–C17;
- los exports del piloto con sus parámetros de hoy.

Sin HTTP, salvo que se quiera T1–T9 a través de `POST /api/chats/:waId/piloto-template`. No lo recomiendo: el controller no es parte del alcance.

**Escalera:** no se toca. Sus tests siguen mockeando estos flows. Lo que cambia en la Fase 2 son las firmas que llaman los steps, y eso lo fijan los tests de la escalera que ya existen.

**Tamaño estimado:** ~55–65 tests en 4 archivos de ≤300 líneas:
- `cliente.flow`: menú y verificación (C0–C12, C18–C22);
- `cliente.flow`: comprobante (C13–C17) + `pilotoPago` (P1–P6);
- `pilotoRacha` + `pilotoTemplates` (R1, T1–T9);
- servicios (S1–S4).

**Decisiones que necesito antes de la 1b:**
- (a) ¿Se aprueba aislar los **modelos** para que los servicios corran reales? Es lo que recomiendo, en vez de mockear los servicios enteros.
- (b) Las rarezas 1–25 se fijan tal cual, salvo que WD marque alguna para arreglar en la Fase 2. En ese caso su test se escribe con el comportamiento **nuevo** aprobado y se declara.
