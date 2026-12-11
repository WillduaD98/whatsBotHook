# spec-48 — Arreglos de seguridad 1: verificación por teléfono (A4), tope del login (A3), topes de los botones del panel (M4) y tope diario de archivos por número (M6)

**Estado:** APROBADO COMPLETO por WD (2026-12-10). Se despacha.
- WD aprobó las dos propuestas por el enlace (2026-12-10): "sí, apruebo pruebas mientras no tengan que instalar nada de momento".
- **Condición: no se instala nada.**
- WD aprobó el plan y lo amplió con M4 (2026-12-10, por el enlace). WD: "Okay. Corrijamos el punto 4, el 3, y los botones de whatsapp sin limite, recordatorios, Plantillas, etc todo lo que se pueda presionar muchas veces seguidas".
- Su "Okay" se toma como OK al plan enviado (A4, A3 y el tope de 10 MB); se le confirma en el resumen.
- **Aprobación final (2026-12-10, por el enlace).** WD: "Apruebo, contra doble clic: una vez aunque se den varios clics en micro segundos. Plantillas: sí / Mensajes escritos a mano en el chat: 15 por minuto está bien. Límite general por usuario del panel: 30 whatsapps y 60 clics x minuto. Lo que vemos al límite: me parece bien".
  - "Apruebo" cubre el tope de 300 MB por número cada 24 h (guardado en Mongo) y su texto para el cliente.
  - "Una vez aunque se den varios clics en micro segundos" es compatible con la ventana de 10 s: el primer clic se manda y los demás dentro de los 10 s se rechazan. La revisión y el conteo van en un solo paso sincrónico, así que dos clics simultáneos no pueden pasar los dos.
- **El tope de 10 MB por archivo queda REEMPLAZADO** por el tope diario por número (ver M6 abajo).
- Viene de la auditoría spec-47.

## A4 — El bot identifica al cliente por el teléfono de su crédito
**Hoy:** el cliente escribe su número de crédito, el bot le pregunta "¿Tu nombre es (nombre)?" y con un "Sí" queda verificado. Cualquiera con un número ajeno ve el nombre del titular y se hace pasar por él.

**Nuevo:**
- El cliente sigue escribiendo su número de crédito, como hoy.
- El bot revisa en silencio que ese crédito esté registrado **al mismo teléfono** que le escribe. Usa `waIdVariants`, así que el 52 y el 521 cuentan como el mismo número.
  - **Coincide** → queda verificado y sigue como hoy: datos para pagar o comprobante.
  - **No coincide, o el número no existe** → **el mismo mensaje en los dos casos**, para no revelar que el crédito existe: el texto actual "No encontramos ese número, verifícalo…" con el teléfono de contacto.
- **El nombre ya no se muestra nunca.** Desaparece la pregunta "¿Tu nombre es…?".
  - Una conversación que hoy esté a la mitad de esa pregunta vuelve a pedir el número.
- **Los intentos ya no se reinician al volver al menú:** 3 por número de WhatsApp cada 24 h.
  - Al llegar al tope se usa el texto que ya aprobó WD: "No pudimos encontrar tu número de crédito después de 3 intentos…", con el contacto.
  - En ese momento no vuelve a intentar hasta que pasen las 24 h.
- **Un cliente que cambió de teléfono** recibe "no encontramos" y después el contacto. El equipo le corrige el teléfono en la Cartera (spec-41) y listo.
- `clienteVerificado` **solo** se pone con el teléfono coincidente.

## A3 — El tope de intentos del login
- El usuario se valida (Zod) **antes** de contar el intento: un texto de 1 MB ya no entra a la memoria.
- El contador usa el usuario recortado y en minúsculas: "admin", " admin" y "ADMIN" cuentan juntos.
- Dos topes: **por IP** (todos los usuarios juntos) y **por usuario**.
- Un tope máximo al tamaño del contador en memoria: si se llena, responde 429 y no se cae.
- El token se firma con el usuario ya recortado.
- Sin librería nueva: se ajusta el `rateLimit` que ya existe. Los números van en `limits.constants`.

## M6 (versión vieja, REEMPLAZADA, no se implementa) — Tamaño de lo que mandan los clientes
- **Fotos:** como hoy. Meta ya las limita a 5 MB ([fuente](https://developers.facebook.com/docs/whatsapp/cloud-api/reference/media/)).
- **Documentos, audio y video:** tope de **10 MB** (`MAX_INBOUND_MEDIA_BYTES`). Se revisa el tamaño que anuncia Meta y además se corta la descarga si pasa de 10 MB. No se guarda nada de un archivo que se pasó.
- **La descarga tiene un tiempo máximo:** una conexión colgada ya no deja atorados los mensajes de ese número.
- **Texto para el cliente (pendiente de WD):**
  > "Ese archivo es muy pesado y no lo pudimos recibir 🙏. Mándalo como foto o en un archivo de menos de 10 MB."

## M6 — Pregunta de WD (2026-12-10, pendiente)
- WD: "Lo de 10mb no aplica por que whatsapp achica mucho las imagenes no?"
- Respuesta: las fotos no entran en el tope (Meta ya las limita a 5 MB). Se propone el tope solo para documentos (Meta deja hasta 100 MB), en 10 o 20 MB. Audio y video quedan con el límite de Meta (16 MB).
- WD: "Yo pensaría que todo lo que venga con la firma de meta sin tope, no es dañino es de meta directo. Qué opina el arquitecto de ello".
- Respuesta: la firma prueba quién entrega el mensaje, no qué trae ni cuánto pesa. Hoy todo lo que llega se guarda en el disco (`media.service.ts` `downloadMedia`).
- Punto medio propuesto: sin tope por archivo (valen los límites de Meta) y tope por número de WhatsApp al día (por ejemplo 200 MB cada 24 h), con un texto para el cliente que WD aprobaría.
- WD eligió el punto medio. WD: "Me gusta el tope por número de teléfono que pueda recibir. Un tope alto para un prospecto real".
- **APROBADO por WD:**
  - 300 MB por número cada 24 horas, sin tope por archivo.
  - Se guarda en Mongo: el peso va junto al mensaje y se suman los archivos de las últimas 24 horas, así que sobrevive los deploys.
  - Se revisa con el `file_size` que da Meta antes de bajar el archivo, y la descarga se corta si se pasa del tope.
  - El aviso al cliente se manda una vez al día por número.
  - El panel muestra la nota "Archivo no recibido: el cliente llegó al tope diario de archivos".
  - Texto para el cliente: "Hoy ya recibimos muchos archivos de tu parte y no pudimos guardar este 🙏. Si es importante, mándalo mañana o escríbenos aquí y un asesor te ayuda."
- **Se conserva de la versión vieja:** la descarga lleva un tiempo máximo (una conexión colgada no atora los mensajes del número).
- **Detalles para el Implementador:**
  - Constante `MAX_INBOUND_MEDIA_BYTES_PER_DAY` (300 MB) y la ventana de 24 h en `limits.constants.ts`.
  - El peso se guarda junto al registro del mensaje entrante. El total se suma con `waIdVariants`, así que el 52 y el 521 cuentan juntos.
  - `file_size` de Meta se lee con Zod (§17). Si falta, se descarga con el corte por flujo.
  - Si se pasa el tope: no se guarda nada en el disco. Si quedó un archivo a medias, se borra.
  - El aviso "una vez al día" debe saberse aunque haya un deploy, así que también se guarda en Mongo. El Implementador propone dónde en su inventario.
  - §9: un fallo de envío del aviso se atrapa y queda rastro; un fallo nuestro (BD) sube como error.

## M4 — Tope a los botones del panel (APROBADO por WD)
**Hoy:**
- Solo tienen tope el texto libre del chat (15 por minuto) y la carga del CSV (5 por minuto).
- Los recordatorios, las plantillas, el video de ejemplo, la cartera, confirmar o reagendar cita y los avisos al mover tarjeta no tienen tope.
- **Error encontrado:** el contador vive en un mapa compartido (`middleware/rateLimit.ts`). El texto del chat y la carga del CSV usan la misma llave (la IP), así que comparten el mismo contador con reglas distintas.

**Propuesta:**
1. **Doble clic:** el mismo botón para el mismo cliente, una vez cada 10 segundos.
2. **Mensajes de plantilla** (recordatorio de pago, recordatorio de cartera, plantillas del piloto, video de ejemplo): máximo 3 por cliente por hora.
   - Cada uno cuesta en Meta.
   - Los avisos automáticos de mover tarjeta, confirmar o reagendar cuentan dentro del mismo tope.
3. **Texto libre del chat:** se queda en 15 por minuto, pero contado por usuario del panel y no por IP.
4. **Tope general por usuario del panel:**
   - 30 mensajes de WhatsApp por minuto, sumando todos los clientes;
   - 60 acciones por minuto en el resto de botones que no mandan WhatsApp (bloquear, cobertura, palabras de campaña, pago físico, monto, teléfono, comprobantes).
5. **Lo que ve el usuario del panel al toparse:** "Vas muy rápido. Espera {n} segundos y vuelve a intentar." Además, el botón se apaga mientras se envía.
   - El servidor responde 429 con código `DEMASIADOS_INTENTOS` y los segundos que faltan.

**Técnica:**
- El limitador existente se reusa con llaves separadas por regla (se corrige el contador compartido), sin instalar nada.
- Los contadores viven en memoria y se reinician cuando se reinicia el servidor. WD lo supo al aprobar.
- Los números van en `limits.constants.ts` (y en `client/src/lib/limits.ts` si el panel los usa).
- **Llaves:**
  - doble clic = usuario + acción + cliente;
  - plantillas = cliente (waId normalizado, sin importar qué usuario del panel);
  - general = id del usuario del panel, del token, por eso el limitador va **después** de `requireAuth`;
  - chat a mano = usuario.
- **Avisos automáticos** (mover tarjeta, confirmar o reagendar cita) cuando el cliente ya tiene 3 plantillas en la hora:
  - el movimiento **sí** se hace;
  - el aviso no se manda y se reporta con la forma de siempre: `{status: "SKIPPED", reason: "RATE_LIMITED", ...}`.
  - Texto del panel: "· el aviso no se envió: ya se le mandaron 3 mensajes en la última hora". **Pendiente de WD**; se puede ajustar antes del PASA.
- **429** con `DEMASIADOS_INTENTOS` y `retryAfterSeconds`; mensaje seguro (§9). El panel muestra "Vas muy rápido. Espera {n} segundos y vuelve a intentar." en los botones que mandan WhatsApp y en los de 60 por minuto.
- Los botones del panel que mandan WhatsApp se apagan mientras la petición está en curso (revisar cuáles ya lo hacen).
- Log de evento de seguridad sin datos personales (§22) cuando alguien llega a un tope.

## Orden sugerido de entrega
1. A4
2. A3
3. M4
4. M6 (tope diario)

Una sola tarea con 4 partes. El Revisor puede auditar por partes.

## Fuera de este spec (siguientes)
- Roles del panel (M1).
- Tope de mensajes de texto por número en el bot (M5).
- Duración y revocación del token (M2).
- Los demás medios y bajos de spec-47.

## Librerías evaluadas
Ninguna. WD pidió no instalar nada.

## Decisiones del Arquitecto sobre el inventario (2026-12-10)
El inventario del Implementador se acepta tal cual, con estas respuestas:
1. **Confirmar cita (C2) con el tope de 3 por hora:** se confirma sin mandar C2. La respuesta de confirm gana `notice` con la forma de siempre (`RATE_LIMITED`) y el panel lo muestra. Cumple lo aprobado ("el movimiento sí se hace"). Si C2 falla por otra razón, se queda como hoy (se deshace, 502).
2. **Validar o rechazar comprobante, y el mensaje neutro al bloquear:** cuentan en los 30 WhatsApps por minuto del usuario y en el doble clic, **no** en las 3 por hora. Son respuestas a algo que hizo el cliente, no plantillas que se puedan repetir.
3. **Doble clic en "Mover a…":** la llave lleva `to`. Se puede corregir de A a B dentro de los 10 s; la escritura condicional ya evita el doble movimiento.
4. **Las 3 por hora cuentan el intento**, antes de mandar, aunque Meta lo rechace.
5. **El texto del 429 lo arma el servidor** en `message` ("Vas muy rápido. Espera {n} segundos y vuelve a intentar.", aprobado). El panel solo lo muestra. No hacen falta números en `lib/limits.ts`.
6. **Conversaciones a medio confirmar el nombre:** ni script ni handler de CONFIRM_NAME. En el flujo de cliente, **cualquier** stage `CLIENTE:` que no tenga handler regresa a WAITING_CREDIT_NUMBER y vuelve a pedir el número (respaldo genérico, sin rastro del valor viejo). Es la misma razón por la que WD no quiso script en 45b ("es solo 1").
7. **Login:** 20 por minuto por IP y 5 por minuto por usuario (como hoy). Se le informa a WD; puede cambiarlos.
8. **`USERNAME_PATTERN` se mueve a `utils/`** en esta tarea (§4, código tocado).
9. **M6:** la suma de bytes va fuera del try de la descarga, así que un fallo de BD sube (§9). La tolerancia queda aceptada por escrito: si Meta mandara el mismo número con 52 y con 521 a la vez, se podría pasar del tope por un archivo. Meta usa una sola forma por número.
10. El limitador legado se rehace completo (`utils/rateLimiter.ts` puro + middleware + `TooManyAttemptsError` 429), como propuso el Implementador.
11. **El texto del panel para RATE_LIMITED sigue pendiente de WD.** Se implementa con el texto propuesto; no hay PASA final hasta que WD lo apruebe.

## Bordes decididos por el Arquitecto (pregunta de Tests, 2026-12-10)
1. **A4, ventana de 24 h:** móvil. Cuentan los fallos de las últimas 24 h, así que un 4º intento a las 24 h + 1 min del 1º sí se permite si ya vencieron fallos.
2. **A4, formato inválido** (aviso spec-21): sigue sin gastar intento, como hoy.
3. **A4, acierto después de fallos:** no reinicia. Los fallos siguen contando hasta que se vencen (WD: los intentos "ya no se reinician").
4. **A3, 429 del login:** pasa al formato único `{code: DEMASIADOS_INTENTOS, message: "Vas muy rápido. Espera {n} segundos y vuelve a intentar.", retryAfterSeconds}` con el header Retry-After. El esperado de limits.app.test cambia, declarado.
5. **A3:** todo intento cuenta, el correcto también. El limitador va antes del controller, como hoy.
6. **M4, orden:** general → doble clic → 3 por hora (servicio). Cada regla cuenta al pasar por ella, así que un clic rechazado por doble clic o por las 3 por hora sí gastó el general. Una regla que no se alcanzó no cuenta.
7. **M4, retryAfterSeconds:** el de la regla que rechazó, que es la primera en ese orden.
8. **M6:** ventana móvil (archivos guardados en las últimas 24 h). Un archivo rechazado no suma: no se guardó. El aviso se manda como máximo una vez cada 24 h, contadas desde el último aviso mandado (`mediaQuotaNoticeAt`).

## Decisiones tras IMPL LISTO (2026-12-10)
1. **Archivo rechazado por el tope diario:** el bot **se detiene** ahí y no sigue a los pasos del flujo, con o sin aviso ese día. Así no le llega al cliente "No pudimos recibir tu foto, intenta de nuevo", que contradice "mándalo mañana".
2. **Tiempos máximos:** `MEDIA_DOWNLOAD_TIMEOUT_MS` = 60 s, aceptado. `getMediaUrl` también lleva un tiempo máximo, con su propia constante en limits (15 s). Se tocó en esta tarea, así que se evalúa completa.
3. El banner de "Cita confirmada · aviso enviado" se acepta. Es la misma forma que el de Reagendar.
4. Bajar `Bucket` de APPROVED_DEBT está bien: la deuda solo puede bajar.
5. **Tests con los topes en memoria:** nada de código de producción solo para tests (ni ramas por NODE_ENV). Se aísla con `vi.resetModules` o llaves distintas por caso, según lo arreglen Tests e Implementador.

## Corrección de WD: el tope es de PLANTILLAS (2026-12-10)
- WD: "No, 3 mensajes no es lo mismo que 3 plantillas".
- **Error del Arquitecto en la propuesta:** los avisos automáticos (mover tarjeta, confirmar y reagendar cita) salen como **texto normal**, no como plantilla: `sendPanelNotice` usa `sendText` y C2 usa `sendTextAndLog`. No cuestan como plantilla y **no** cuentan en las 3 por hora.
- **Queda así:**
  - Las 3 por cliente por hora cuentan solo las 4 plantillas: recordatorio de pago, video de ejemplo, plantillas del piloto y recordatorio de cartera.
  - `RATE_LIMITED` se quita por completo del aviso (servidor y panel). Esto **anula** las decisiones de inventario 1 y 11 en lo que toca a RATE_LIMITED. Confirm conserva su banner.
  - Al topar una plantilla: 429 con un texto propio, **pendiente de WD**: "Ya se le mandaron 3 plantillas a este cliente en la última hora. Podrás mandar otra en {n} minutos."
  - Los 30 WhatsApps por minuto y el doble clic no cambian.

## Revisión 1 (NO PASA parcial, 2026-12-10)
- **F1 (bloqueante):** el limitador tenía un solo tope de 10 000 llaves para todas las reglas. Un ataque al login podía llenarlo y frenar los envíos del panel. Se arregla con un tope por regla.
- **F2:** resuelto por el inventario. El worker procesa cada waId de uno en uno, y la tolerancia 52/521 está escrita (punto 9).
- **F4, para WD:** el aviso diario de archivos se marca como mandado antes de enviarse. Si Meta falla justo en ese envío, ese cliente no recibe el aviso por 24 h, pero sus archivos sí se siguen frenando. Se acepta (§9: solo se atrapa el envío).
- **Botones:** los que mandan WhatsApp ya se apagaban; solo falta verificar PaymentProofDiscardConfirm.

## Bordes del doble clic (pregunta de Tests, 2026-12-10)
- **Dos clics simultáneos del mismo usuario:** [200, 429]. Es el cambio declarado de M4.1. El 409 de la escritura condicional se sigue protegiendo con dos usuarios distintos.
- **Un clic que termina en error** (por ejemplo, C2 no sale y se deshace con 502) **sí** gasta el doble clic. El reintento se puede hacer después de 10 s. No hay devolución del turno.

## Respuestas del login (2026-12-10) — se mantienen las de hoy
- **Se retira la aceptación anterior del Arquitecto.** Las respuestas del login las fijó WD en spec-09 (opción c: "sus respuestas actuales con código y texto literales"). No se cambian sin WD.
- **Opción A del Implementador:**
  - Se quita `.strict()`: las llaves de más se ignoran, como antes, y llegan a verifyCredentials (401).
  - Dos revisiones Zod en `validateLoginBody`, antes del limitador:
    - forma (objeto con username y password de texto) → 400 `{message: "username and password are required"}`;
    - valores (recorte, mínimo, máximo, `isValidUsername`, largo del password) → 400 `{message: "invalid credentials"}`.
  - Sin `code`, igual que hoy. **Excepción acotada a §9:** solo el login responde directo con `res.status(400).json`, como ya hacía el controller. Se justifica por la decisión de WD en spec-09 y queda en el TSDoc.
  - Se conserva "Zod antes de contar" (A3).
- Los esperados de limits.app **no cambian**.
- La pantalla de login no muestra "Vas muy rápido…": sigue con su aviso de siempre (`lib/auth.ts`). Se le corrige a WD.

## PASA (Revisor, 2026-12-10)
- Tres rondas: F1–F5, el tipo muerto y la prueba inestable del login. Al final, todo en 0, 4632/4632 en tres corridas seguidas y sin instalar nada.
- **Pendiente antes del deploy:** el texto de WD para el 429 de plantillas.
- **Deploy:** servidor y panel juntos y sin script. WD revisa que `TRUST_PROXY` esté en 1 en Render, porque de eso depende el tope por IP.
- **Texto del 429 de plantillas APROBADO por WD (2026-12-10).** WD: "Me parece bien". spec-48 queda **PASA FINAL**, listo para que WD lo suba.
