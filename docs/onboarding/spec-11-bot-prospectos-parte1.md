# spec-11 — Bot de prospectos, parte 1: entrada, filtro, cobertura y calculadora

**Estado:** ✅ PASA del Revisor (2026-12-04). Aprobado por WD y despachado el mismo día. Textos finales: T1 corregida, T2–T10, T7b corregida sin salida y T-AVISO.
**Viene de:** `flujo-prospectos-v1.md` (aprobado 2026-12-03), etapas 0, 1 y 2. Usa la cobertura de spec-10.
**Deploy (WD, 2026-12-04: "subamosla junto con la parte 2, todo junto"):** esta parte **no se sube sola**; se sube junto con la parte 2 (spec-12). Mientras tanto el bot actual sigue igual en producción.

## Objetivo
Que quien llega por una palabra de campaña reciba una bienvenida que dé confianza, pase un filtro rápido con botones, elija estado y ciudad de lo configurado en el panel, mande la ubicación de su negocio (se revisa con los círculos de cobertura) y vea un estimado de su pago semanal.

## Lo que se reemplaza
- **Hoy:** la palabra de campaña (o "información") entra a las 3 preguntas viejas de `flows/engage.flow.ts` (regla E27/E28 en `services/incomingSteps/menuShortcuts.step.ts`). SURTIR, APLICAR y APLICO llegan ahí.
- **Con esta parte:** entran al flujo nuevo. `engage.flow.ts` y las reglas E27/E28 se **borran** en esta tarea (lo reemplazado no se corrige, se quita).
- **Se borran en la parte 2, no aquí:** la pre-solicitud (`preSolicitud.flow.ts`), las cajas de `geo.service.ts`, las listas de `coverage.service.ts` y `location.flow.ts`. Hoy todavía los usa el botón "Pre-solicitud" del menú.
- **RETOMAR:** no cambia.

## Recorrido del prospecto
1. **Entrada:** el mensaje es una palabra de campaña activa del catálogo (spec-06) o trae "información".
   - Se registra la palabra como hoy, en `CampaignTouch`; se reutiliza, no se duplica.
   - Si ya va a la mitad del flujo nuevo: se le repite la pregunta en la que va.
   - Si ya lo terminó o salió: empieza de nuevo desde la bienvenida.
2. **Bienvenida** (T1) y luego la pregunta 1 (T2).
3. **Filtro:**
   - T2: ¿tiene negocio? "Voy a empezar" → T2b y termina.
   - T3: tiempo del negocio. "Menos de 6 meses" **se marca**, no se rechaza.
   - T4: ¿actividad principal? "Tengo otro trabajo" **se marca**, no se rechaza.
4. **Cobertura:**
   - T5: estado. Se listan los estados **activos con al menos una ciudad activa**, en orden alfabético, más "Otro estado". Hay máximo 9 por el tope de spec-10, así que con "Otro" caben en una lista de WhatsApp (máximo 10 opciones).
   - "Otro estado" → T5b (lo escribe; se guarda para marketing) → T-SIN y termina.
   - Si el panel no tiene ningún estado activo → T-SIN directo.
   - T6: ciudad, con las ciudades activas del estado elegido más "Otra ciudad". "Otra ciudad" → T6b → T-SIN y termina.
   - T7: ubicación del negocio (mensaje de WhatsApp con botón "Enviar ubicación"). La ubicación se clasifica con `classifyCoverage` (spec-10) contra **todos** los círculos activos efectivos (círculo, ciudad y estado activos):
     - `SIN_COBERTURA` → T-SIN-ZONA y termina;
     - `REVISAR_ASESOR` o `CON_COBERTURA` → sigue. El prospecto **no ve** la diferencia; queda guardada para el expediente.
     - Si la ubicación cae en una ciudad distinta a la que eligió, **se marca** "ubicación fuera de la ciudad elegida". No se rechaza.
   - Si manda cualquier otra cosa en lugar de la ubicación → T7b (ver "T7b corregida") y se le repite el botón; **no se sigue sin ubicación** (WD, 2026-12-04).
5. **Calculadora:**
   - T8: monto; T9: plazo; T10: resultado.
   - El pago semanal se calcula con `calcularCuota` (`mappers/cuota.mapper.ts`) y `TASA_SEMANAL_DEFAULT`, lo mismo que la renovación; no se duplica.
   - Botones de T10:
     - "Cambiar monto" → T8;
     - "Seguir" → entrada de la parte 2. En esta tarea queda una función de entrada con nombre que la parte 2 llena; como no se sube sola, nunca llega a producción vacía.
6. **Respuesta fuera de lugar:** si manda texto o media cuando se espera un botón, se le repite la pregunta con "Elige una opción de los botones 👇".
   - "menú" y "regresar" sacan al menú principal, como hoy.
   - La palabra de campaña sigue la regla del paso 1.

## Textos del bot (borrador; los finales son las versiones corregidas de abajo)
Límites de WhatsApp: título de botón ≤ 20 caracteres, opción de lista ≤ 24 y botón de lista ≤ 20. Ya revisados.

- **T1 Bienvenida:**
  > ¡Hola! 👋 Somos *Tanda Ya!* (Inserex SOFOM ENR). Damos créditos para hacer crecer tu negocio.
  >
  > Así trabajamos:
  > 1️⃣ Te visitamos en tu negocio.
  > 2️⃣ Revisas y firmas.
  > 3️⃣ Recibes tu dinero.
  >
  > 🔒 *Nunca* te pedimos dinero por adelantado, contraseñas ni códigos.
  > Puedes verificarnos en el registro de la CONDUSEF (SIPRES) como *Inserex SOFOM ENR*.
- **T2** (botones): "¿Tienes un negocio funcionando hoy?" → [Sí, tengo negocio] [Voy a empezar]
- **T2b** (texto exacto de WD, 2026-12-03): "Solo atendemos negocios con local establecido. una disculpa :(."
- **T3** (lista, botón "Ver opciones"): "¿Cuánto tiempo tiene tu negocio?" → Menos de 6 meses · De 6 a 12 meses · De 1 a 3 años · Más de 3 años
- **T4** (botones): "¿Tu negocio es tu actividad principal?" → [Sí, es la principal] [Tengo otro trabajo]
- **T5** (lista, botón "Elegir estado"): "¿En qué estado está tu negocio?" → estados del panel · Otro estado
- **T5b:** "¿En qué estado está tu negocio? Escríbelo, por favor."
- **T6** (lista, botón "Elegir ciudad"): "¿En qué ciudad?" → ciudades del panel · Otra ciudad
- **T6b:** "¿En qué ciudad está tu negocio? Escríbela, por favor."
- **T-SIN:** "Gracias por escribirnos. 🙏 Por ahora no tenemos cobertura en tu zona."
- **T7** (botón de WhatsApp "Enviar ubicación"): "📍 Compártenos la ubicación de tu negocio para revisar si llegamos hasta ahí. Toca el botón de abajo."
- **T7b:** ver "T7b corregida, sin salida" abajo (reemplaza la versión con [No puedo ahora]).
- **T-SIN-ZONA:** "Gracias por escribirnos. 🙏 Por ahora no llegamos hasta la zona de tu negocio."
- **T8** (lista, botón "Elegir monto"): "Te hago un estimado de tu pago. ¿Cuánto necesitas?" → $3,000 · $5,000 · $8,000 · $10,000 · $15,000 · $20,000
- **T9** (lista, botón "Elegir plazo"): "¿En cuántas semanas quieres pagarlo?" → 4 semanas · 8 semanas · 12 semanas · 16 semanas
- **T10** (botones):
  > Con *{monto}* a *{plazo} semanas*, tu pago sería de *{pago} por semana*.
  >
  > CAT promedio *[CAT_PLACEHOLDER]*% sin IVA, para fines informativos y de comparación.
  > Esto es un *estimado*, no una oferta de crédito. Monto y plazo dependen de lo que se te autorice después de la visita.
  >
  > Te visitamos en tu negocio y, con tu autorización, consultamos tu Buró.

  → [Seguir] [Cambiar monto]
- **Repetir pregunta:** "Elige una opción de los botones 👇" + la misma pregunta.

**CAT:** cambia por plazo (WD 2026-12-07); ver spec-12, "Ronda 6: CAT por plazo". Antes: sigue pendiente de WD (`[CAT_PLACEHOLDER]`). No bloquea el desarrollo, pero **sí bloquea el deploy** de partes 1 + 2. WD (2026-12-04): "el CAT lo dejamos de ultimo y yo lo pongo". Lo pone WD al final.

## Respuestas de WD (2026-12-04)
- **Filtro (T2–T4):** aprobados ("me parece bien").
- **Cobertura (T5–T7, T-SIN):** sin comentarios salvo T7b; se dan por aprobados junto con la propuesta corregida de T7b.
- **Calculadora (T8–T10):** aprobados ("me parece perfecto").
- **Bienvenida (T1):** corregir. WD: "no ponemos candados, parece que solo te visitamos y te damos el dinero, sin mas. Hay que dejar claro que es sujeto al proceso de aprobacion". Nueva propuesta abajo, pendiente de aprobación.
- **"No puedo ahora" (T7b):** WD duda de dar esa salida. Después decide (2026-12-04): "no me gusta la opcion, hay que atorarlos en esa parte si son clientes nuevos, sin ubicacion no podemos saber si tenemos cobertura o no" → **sin salida**: queda la propuesta corregida de T7b (sin el botón [No puedo ahora] y sin la marca `SIN_UBICACION`).
- **Onboarding viejo:** WD: "el on boarding viejo se borra totalmente por que se reemplaza por este". Entre la parte 1 y la parte 2 se borra **todo**:
  - las 3 preguntas viejas (`engage.flow.ts`, parte 1);
  - la pre-solicitud completa: flow, botón del menú, aviso de privacidad viejo, `location.flow.ts`, cajas de `geo.service.ts`, listas de `coverage.service.ts`, la bandera `PRE_SOLICITUD_ENABLED` en `config/env.ts`, el script `migrate-pre-solicitud.ts` y sus usos en stats y router (parte 2).
  - Las dos partes se suben juntas, así que nunca queda a medias en producción.

### Propuesta corregida T1 (pendiente de WD)
> ¡Hola! 👋 Somos *Tanda Ya!* (Inserex SOFOM ENR). Damos créditos para hacer crecer tu negocio.
>
> Así trabajamos:
> 1️⃣ Nos cuentas de tu negocio por aquí.
> 2️⃣ Te visitamos en tu negocio y, con tu autorización, consultamos tu Buró.
> 3️⃣ Si tu crédito es aprobado, revisas y firmas tu contrato.
> 4️⃣ Recibes tu dinero.
>
> Todo crédito está sujeto a aprobación.
> 🔒 *Nunca* te pedimos dinero por adelantado, contraseñas ni códigos.
> Puedes verificarnos en el registro de la CONDUSEF (SIPRES) como *Inserex SOFOM ENR*.

### T7b corregida, sin salida (WD, 2026-12-04)
**WD:** "no quiero explicarle lo del pin … eso se puede prestar a que lo muevan hasta que de a una ubicacion de cobertura". Nunca se menciona que se puede buscar la dirección ni mover el pin. Sin ubicación **no se sigue**.

Si manda cualquier otra cosa en lugar de la ubicación:
> Para seguir necesitamos la ubicación de tu negocio 📍. Toca el botón de abajo.

Y se repite el botón "Enviar ubicación". Si no la manda, se queda en ese paso, sin salida. Se quitan el botón [No puedo ahora] y la marca `SIN_UBICACION`.

## Bienvenida corregida y "asesor" (WD, 2026-12-04: "ya te lo habia aprovado")
- **T1:** queda la propuesta corregida de arriba ("Si tu crédito es aprobado…", "Todo crédito está sujeto a aprobación").
- **Palabra ASESOR:** si el teléfono es de un cliente registrado, sigue pasando con una persona como hoy; si no es cliente, entra al flujo nuevo. **→ REEMPLAZADO** por la sección "Palabra ASESOR y paso con una persona (WD, 2026-12-04, versión final)".

## Palabra ASESOR y paso con una persona (WD, 2026-12-04, versión final)
WD: "ASesor entra como parte de palabra clave tambien … Solo clientes pasan a humano de moento … utilicemos otra palabra para la entrada a humano" y "me da miedo que haga bug con lo de palabra ASESOR en ambos". Todos los clientes están en el panel de créditos ("sí, todos están en el panel").
1. **ASESOR** es **solo** palabra de campaña: entra al flujo nuevo, como SURTIR y APLICAR, **para todos**, sin rama de cliente. Nunca pasa con una persona.
2. **"asesor"** sale de la lista de palabras que piden persona (la intención `ASESOR` de `router.service.ts`).
3. **Pasar con una persona, solo para clientes** (`findClienteCreditoByWaId`), con las palabras que ya existen: *humano, persona, representante, ejecutivo, atención, soporte* y "quiero hablar con…".
4. **Si no es cliente** y escribe esas palabras → entra al flujo nuevo (bienvenida).

### Alcance real en esta tarea (WD, 2026-12-04: "si, lo apruebo, solo hay que cuidar de no tener dos flujos diferentes activos al mismo tiempo")
- **`router.service.ts` no se toca.** Corregirlo completo (unas 40 regex, 4 errores de lint, 6 archivos en cascada) es una **tarea aparte**, registrada como deuda.
- Los puntos 3 y 4 van en E29 (`intents.step.ts`): la intención ASESOR de un cliente pasa con una persona; la de un no cliente va a la bienvenida del flujo nuevo.
- **Diferencia aceptada por WD:** un cliente que escribe una **frase** con "asesor" ("quiero un asesor") sigue pasando con una persona. La palabra sola ASESOR siempre entra al flujo nuevo (E27).
- **Un solo flujo activo por conversación (WD):**
  - entrar a un flujo cierra el anterior;
  - si alguien a la mitad del flujo de prospectos pasa con una persona, el `Prospect` se cierra (outcome `PASO_A_PERSONA`) y el bot deja de preguntarle;
  - mientras una persona atiende la conversación, una palabra de campaña **no** abre el flujo de prospectos;
  - pre-solicitud y prospectos nunca a la vez: si va en pre-solicitud, la palabra de campaña no abre el flujo nuevo; la pre-solicitud se borra en la parte 2.
  - El Implementador revisa estos cruces y Tests los cubre.
  - **Salir a otro flujo sin pasar con una persona** (botones del piloto o de renovación, FAQ, "Soy cliente", "renovar", "menú"): el `Prospect` queda **pausado** (`EN_CURSO`, sin preguntas) y la conversación solo enruta el otro flujo. Si vuelve con una palabra de campaña, sigue donde iba (igual que la precisión 1). Así hay un solo flujo activo y no hace falta tocar flujos con cascada (Arquitecto, 2026-12-04).
  - `preSolicitud.flow.ts:399` pone el stage ASESOR sin pasar por `enterAsesor`; se borra en la parte 2.

## Aviso de privacidad antes de la ubicación
WD (2026-12-04): "el aviso de privacidad mandarle el link que ya teniamos … en la pagina oficial de Tandaya". El link es el que ya usa la pre-solicitud: `https://tandayaoficial.mx/aviso-de-privacidad-clientes-prospectos`.
- Va en una constante con nombre en `shared/`. La copia vieja (`CONSENT_BODY_TEXT` en `whatsapp.service.ts`) se borra con la pre-solicitud en la parte 2, que se sube junto con esta.
- **T-AVISO (WD, 2026-12-04: "me parece bien"),** con botones; se manda justo antes de T7:
  > 🔒 Para revisar si llegamos a tu negocio necesitamos su ubicación. Al tocar *Acepto* autorizas el uso de tus datos conforme a nuestro Aviso de Privacidad:
  > https://tandayaoficial.mx/aviso-de-privacidad-clientes-prospectos

  → [Acepto ✅] [No acepto]
  - "Acepto" → T7. Se guarda la fecha de aceptación en `Prospect`.
  - "No acepto" → "Sin tu autorización no podemos continuar. Si cambias de opinión, escríbenos." y termina (`outcome` `NO_ACEPTO_AVISO`).

## Datos (colección nueva `Prospect`, separada de `Conversation`)
Un documento por `waId` (upsert atómico, §12). Campos:
- paso actual: union type con transiciones explícitas, nunca `string` libre (§16 regla 9);
- respuestas del filtro (`hasBusiness`, `businessAge`, `mainActivity`);
- `stateId`/`cityId` elegidos, o el texto de "Otro estado/Otra ciudad" (`otherStateText`/`otherCityText`, tope en `limits.constants.ts`);
- ubicación `{ lat, lng }`: la manda el prospecto, no es de Google, así que no aplica la regla de 30 días;
- `coverageKind` y `matchedCircleId`;
- `amount`, `termWeeks` y `weeklyPayment`;
- `flags` (lista con nombre: `NEGOCIO_MENOS_6_MESES`, `OTRA_ACTIVIDAD`, `UBICACION_FUERA_DE_CIUDAD`);
- `outcome` (`EN_CURSO`, `SALIO_VOY_A_EMPEZAR`, `SIN_COBERTURA_ESTADO`, `SIN_COBERTURA_CIUDAD`, `SIN_COBERTURA_ZONA`, `NO_ACEPTO_AVISO`, `PASO_A_PERSONA`, `CALCULADORA_LISTA`);
- fechas.

`Conversation.stage` solo lleva una marca de que va en el flujo de prospectos, para que la escalera lo enrute; el paso real vive en `Prospect`. El borrado automático de estos datos es la tarea 5 (borrado automático).

## Precisiones técnicas del Arquitecto (2026-12-04, a pedido de Tests; dentro de lo aprobado por WD)
1. **"menú"/"regresar" en T7:** sí sacan al menú principal, igual que en todo el flujo (paso 6). Salir no avanza: sin ubicación nunca se llega a la calculadora, así que se cumple el "atorarlos" de WD. Si vuelve con una palabra de campaña, sigue la regla del paso 1.
2. **Ubicación en varios círculos:**
   - `matchedCircleId` es el círculo que decidió el tipo (el de mayor prioridad: SIN, luego REVISAR, luego CON); si hay empate, el de centro más cercano. Sin círculo → `null`.
   - `UBICACION_FUERA_DE_CIUDAD` se marca si **ninguno** de los círculos activos que contienen la ubicación es de la ciudad elegida.
3. **`NO_ACEPTO_AVISO`:** ya está en la lista de `outcome`; faltaba en el texto.
4. **Texto de "Otro estado/Otra ciudad" más largo que el tope:** se recorta al tope en silencio; es dato para marketing, no se vuelve a pedir.
5. **Orden de T6:** las ciudades en orden alfabético, igual que los estados en T5.
6. **Palabra de campaña con T10 en pantalla:** el flujo sigue en curso hasta que toca "Seguir", así que se repite T10. `CALCULADORA_LISTA` se guarda al tocar "Seguir".
7. **Dinero en T10:** se usa `formatPesos` de `utils/money.ts`, el mismo de la renovación (750 → "$750", 541.67 → "$541.67"). Montos de T8 con el mismo formato ("$5,000").

## Precisiones del Arquitecto sobre la entrega del Implementador (2026-12-04)
- **`matchCoverage`** en `coverageClassify.mapper.ts`: devuelve el tipo, `matchedCircleId` y los `cityId` de los círculos que contienen el punto. `classifyCoverage` la usa; no hay fórmula nueva.
- **`flows/_shared.ts`** se usa sin tocarlo (su cascada alcanza 5 flows). El "enviar + guardar en historial" del flujo nuevo va en un archivo propio del flujo.
- **Tope de "Otro estado/Otra ciudad":** 60 (`MAX_PROSPECT_OTHER_PLACE_LENGTH`), igual que los nombres del panel.
- **Nombres de más de 24 caracteres en las listas:** el título de la opción se recorta a 24 (`WHATSAPP_LIST_ROW_TITLE_MAX_LENGTH`) y el nombre completo va en la descripción de la opción. El tope del panel no cambia.
- **`scheduler.service.ts`** (seguimientos de `ENGAGE*`/`PRE_SOLICITUD*`): se borra completo en la **parte 2**, con la pre-solicitud. Ya es decisión de WD en spec-09 ("el de mandar mensajes programados cada 5 minutos lo quiero borrar") y encaja con "el on boarding viejo se borra totalmente". En la parte 1 la rama ENGAGE queda muerta e inofensiva. No se agrega seguimiento para PROSPECTO: no está en el flujo aprobado.
- **Comentarios que todavía dicen "Engage"** (`keywords.step.ts`, `intents.step.ts`, `types/incomingMessage.types.ts`, `shared/campaign.constants.ts`): se corrigen en esta tarea, porque un comentario falso confunde.
- **Etiqueta "Engage" en `stats.controller.ts`:** se queda; es para la intención histórica.
- Las conversaciones que queden en `ENGAGE:*` caen en la escalera normal; no hace falta migración.
- La ubicación del prospecto vive en `Prospect.location`, no en el historial del panel.
- "Seguir" en T10 llama a `enterProspectApplication`, vacía hasta la parte 2.
- **Para spec-12 (Tests, 2026-12-04):** "Seguir" entra a la parte 2 aunque otro mensaje simultáneo haya ganado la carrera. Se corrige **ya** en la parte 1: `endProspect` avisa si de verdad terminó el flujo, y solo entonces se llama a `enterProspectApplication` (Arquitecto, 2026-12-04).
- **Títulos de lista recortados:** sin espacio al final (`trimEnd` en `toAreaRow`).
- **`SIN_COBERTURA_ZONA`:** no lleva la marca `UBICACION_FUERA_DE_CIUDAD`, porque el flujo termina ahí.

## Envío de "pedir ubicación" (WD, 2026-12-04: "sí, vamos con la C")
- Archivo nuevo `services/whatsappMessage.service.ts` con:
  - `postWhatsAppMessage(input)`: arma url, headers y timeout y devuelve `WhatsAppSendResponse`;
  - `sendLocationRequest(input)`: la usa.
- Los timeouts van a `limits.constants.ts`.
- **Ajuste aceptado por el Arquitecto (2026-12-04):** `postWhatsAppMessage` no devuelve la respuesta cruda. La lee con Zod (`sentMessageIdOrWarn`, ya existía) y devuelve el id del mensaje o `undefined` (§17). `PROSPECT_STEP_TRANSITIONS` vive como constante privada del mapper, para evitar un ciclo de dependencias.
- `whatsapp.service.ts` **no se toca** en esta tarea.
- **Deuda registrada (tarea propia):** pasar todos los envíos de `whatsapp.service.ts` al archivo nuevo y **borrar el viejo**. WD preguntó por qué no borrarlo ya; se le explicó que lo usan todos los envíos del bot. Hasta esa tarea, el armado de la petición existe en dos lugares.

## Reglas técnicas
- Todo texto del bot en un archivo de constantes del flujo; las opciones de lista y botones con su type con nombre (se reutiliza `MenuButton` y los types de lista que ya existen).
- Los envíos usan `sendText`, `sendButtons` y `sendList` existentes.
  - Para T7 hace falta un envío nuevo (mensaje de "pedir ubicación" de WhatsApp).
  - Si agregarlo obliga a tocar `whatsapp.service.ts` (archivo tocado = completo; hoy 657 líneas y 38 errores de lint), el Implementador **se detiene y avisa** con la cascada antes de tocarlo. El Arquitecto lo decide con WD.
- La ubicación entra ya leída por `mappers/incomingMessage.mapper.ts`. Se usa `classifyCoverage` de spec-10, sin fórmula nueva.
- Todo número de límite va a `limits.constants.ts` (texto de "Otro estado/Otra ciudad").
- Montos y plazos son catálogo del negocio en `shared/`, no límites. `PLAZOS_SEMANAS` ya existe y se reutiliza.
- `*Input`, regex solo en `utils/`, types solo en `*.types.ts`, sin `any`/`as`/`interface`, Zod en la frontera, sin PII en logs: el teléfono y la ubicación no se loguean.
- Tests: cada paso con su texto y botones literales, las ramas de salida, las marcas, la clasificación con círculos de prueba y el cálculo con esperado literal.

## Librerías evaluadas
No hace falta ninguna nueva. Es lógica del negocio (preguntas, ramas, marcas) sobre piezas que ya existen: envío de WhatsApp, `classifyCoverage`, `calcularCuota`, Zod 4.6.7 y Mongoose.

## Orden
1. Types y constantes (textos, opciones, marcas, pasos).
2. Modelo `Prospect` y su service.
3. Flujo (un archivo por grupo de pasos, ≤ 300 líneas cada uno).
4. Enganche en la escalera: entrada por palabra de campaña y ruteo por la marca del stage; se quitan E27/E28 y `engage.flow.ts`.
5. Tests → Revisor → WD en el IDE.
