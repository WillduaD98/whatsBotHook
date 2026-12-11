# spec-49: Arreglos de seguridad 2. Sesiones del panel (M2), listas y chat por partes (M7) y tope por número en el bot (M5)

**Estado:** APROBADO COMPLETO por WD (2026-12-11). Se despacha.
- WD (2026-12-11, directo): "1.- a, una hora lo uses o no lo uses. 2.- si, me parece bien el limite".
- WD (2026-12-11, directo): "pon 1 hora la sesion por favor. 2.- que cierre todas las sesiones de los usuarios por favor, de todos los dispositivos incluida la actual. 3.- si. 4.- si, en este caso hay un problema todavia, siempre que se abre un chat, manda al inicio, y por consecuencia tiene que cargar TODO el chat y hacer scroll manualmente hasta ir abajo. Por favor que sea como whatsapp que abre unicamente con un limite de lo mas reciente que se mando, y si hace scroll hasta arriba, el limite cargue arriba mas contenido de ese chat, me explico?"
- **Condición vigente: no se instala nada.**
- Viene de la auditoría spec-47. M1 (roles) queda en pausa por WD (2026-12-11).

## M2: sesiones del panel (APROBADO en principio por WD)
- WD (2026-12-11, directo): "que la llave dure menos y tambien meter un boton de cerrar todas las sesiones."

**Hoy:**
- El token dura 12 h (`authController.ts`, `expiresIn: "12h"`) y no se puede invalidar.
- Los usuarios del panel vienen de la configuración (`AUTH_USERS`), no de la base. No hay dónde marcar "sesiones cerradas".

**Aprobado:**
1. **Duración: 1 h (WD).** Va en `limits.constants.ts`. Al vencer, el panel regresa al login. **Fija: 1 h desde que entra, lo use o no (WD, opción a).** Sin renovación automática.
2. **Botón "Cerrar todas las sesiones" (WD): cierra las sesiones de TODOS los usuarios**, en todos los dispositivos, incluida la actual. Cualquier usuario del panel lo puede usar, porque no hay roles.
   - **Técnica:** un solo valor en Mongo, la fecha "sesiones válidas desde", para todo el panel.
   - `requireAuth` rechaza un token emitido antes de esa fecha: responde 401 y el panel regresa al login.
   - Cuesta una lectura de la base por petición; se puede guardar unos segundos en memoria.
   - Ruta nueva `POST /api/auth/logout-all`, con `requireAuth`.
   - El usuario sale del token, nunca del body.
   - Log de evento de seguridad sin datos personales.
   - Texto del panel antes de confirmar, **APROBADO por WD**: "¿Cerrar la sesión en todas las computadoras y celulares? Tendrás que volver a entrar."

## M7: listas del panel (APROBADO por WD, con el arreglo del chat)
- **Bug que reporta WD:** al abrir un chat se carga todo y la vista queda arriba; hay que bajar a mano. `panelMessages.service.ts` hace `Message.find({waId}).sort({createdAt: 1})` sin límite.
- **Nuevo (como WhatsApp):**
  - El chat abre **abajo**, con los últimos **50** mensajes (`CHAT_PAGE_SIZE`, en los dos archivos de límites).
  - Al llegar arriba con el scroll se cargan los 50 anteriores. La vista no brinca: se queda en el mensaje que estabas viendo.
  - Un mensaje nuevo baja la vista solo si ya estabas abajo.
- **Servidor:**
  - `GET /api/messages/:waId?before=<id>&limit=` con Zod y paginación por cursor (`createdAt` + `_id`), con el índice que la soporte.
  - Respuesta: `{ messages, hasMore }`. Tope máximo de `limit` en el servidor.
- **Estadísticas:** se revisa el inventario y cada listado que crece sin tope recibe el suyo.

## M5: tope de mensajes por número en el bot (APROBADO por WD)
- Hoy solo la IA tiene tope. Un número que manda cientos de textos ocupa el bot.
- **Tope:** 20 mensajes por minuto por número (`waIdVariants`, así que 52 y 521 cuentan juntos). La constante va en `limits.constants.ts`.
- **Al pasarlo:**
  - el mensaje **sí se guarda** y se ve en el chat del panel;
  - el bot no lo procesa (no hay respuesta, IA ni pasos del flujo) hasta que pase el minuto.
- **Aviso una sola vez por ventana de tope**, aprobado por WD: "Recibimos muchos mensajes seguidos 🙏. Espera un momento y te respondemos."
- El contador puede vivir en memoria, que se reinicia en el deploy, porque es de un minuto. El worker ya procesa cada waId uno por uno.
- §9: solo se atrapa el envío del aviso. Log de evento de seguridad sin datos personales.

## Orden sugerido
1. M2
2. M7 (chat por partes, más los topes de estadísticas)
3. M5

## Decisiones del Arquitecto sobre el inventario (2026-12-11)
- Se acepta el inventario del Implementador.
- **Q1 (pendiente de WD):** el panel ya cierra solo tras 15 min sin uso (`IDLE_TIMEOUT_MS`) y a las 8 h (`ABSOLUTE_SESSION_TIMEOUT_MS`). Las 8 h bajan a 1 h para igualar el token. Si se quedan los 15 min sin uso lo decide WD.
- **Q2:** el botón va en la barra lateral, junto a "Cerrar sesión".
- **Q3:** un `before` mal formado da 400 (Zod). Uno que no existe o es de otro chat da página vacía con `hasMore: false`, sin revelar nada.
- **Q4:** en estadísticas, los conteos con `aggregate` sin tope e `items` con `MAX_STATS_ITEMS = 500` (los más recientes) más `itemsTruncated`. Si el panel muestra esa lista, el texto "Mostrando las 500 más recientes" queda pendiente de WD. Si no la muestra, el tope va sin texto. La función legada se reescribe completa (service + mapper + types).
- **Q5:** la lista de conversaciones (`GET /api/conversations`) **no** entra. Ponerle tope cambia lo que se ve en la barra lateral, así que va en un spec posterior y se le explica a WD.
- **Q6:** el tope del bot corta **después** de `recordAdReferral` y `registerFunnelEntry`. Así se conserva el registro del anuncio y del lead.
- `firstDenied` en `RateLimitOutcome` se acepta.
- `requireAuth` asíncrono envuelto en `.catch(next)` se acepta. La caché de 5 s se refresca al instante en `revokeAllSessions`; con una sola instancia (B13) ningún token viejo pasa.
- Los types de la sesión van en `types/auth.types.ts`.
- **Q1 resuelta por WD (2026-12-11):** "se quedan". Los 15 min sin uso (`IDLE_TIMEOUT_MS`) se quedan, además de la hora fija. Lo que pase primero cierra la sesión.

## IMPL LISTO (2026-12-11)
- Q4: el panel sí muestra la lista ("Detalle por prospecto"). El texto "Mostrando las 500 más recientes" sale solo si hay más de 500. **Pendiente de WD.**
- La función de estadísticas se reescribió completa. APPROVED_DEBT baja 2.
- `services/botNotice.service.ts` se extrajo y lo comparten el aviso del bot (M5) y el de archivos (spec-48), por §6.
- **Bordes aceptados por el Arquitecto:**
  - un evento que se reintenta cuenta otra vez en el tope del bot;
  - si los primeros 50 mensajes no llenan la pantalla, no se puede subir para cargar los anteriores (raro en la práctica).

## Revisión 1 (NO PASA, 2026-12-11)
- **F1:** una lectura lenta de Mongo podía pisar la caché recién puesta por el botón, así que pasaban tokens viejos unos segundos. Se corrige: nunca se pisa una caché más nueva. Mi nota anterior estaba incompleta.
- **F2:** faltaba `*Input` en `rank` (stats.mapper). Se corrige.
- **M1:** una conversación sin `stage` debe seguir saliendo como "Menú principal". Se corrige con `$ifNull`; no es un cambio de comportamiento.
- **M2, borde aceptado:** un login en el mismo segundo del botón da 401, y basta con volver a entrar.
- **Texto de estadísticas APROBADO por WD (2026-12-11):** "si, ok". El texto es "Mostrando las 500 más recientes".

## TESTS LISTOS (2026-12-11) y una corrección
- 4678/4678 en 3 corridas seguidas. Los dobles nuevos de prueba (`panelSessionPolicyStore` y `chatMessageStore`) se aceptan.
- **Corrección (la encontró Tests):** los avisos del bot (el tope de mensajes de este spec y el tope diario de archivos de spec-48) salían sin `senderPhoneNumberId`, o sea por el número por defecto.
  - El resto del bot contesta desde el número al que escribió el cliente. Con varios números del negocio, el aviso le llegaría desde otro WhatsApp, y quizá fuera de su ventana de 24 h.
  - `botNotice.service` debe recibir y usar el `senderPhoneNumberId` del mensaje entrante.

## PASA FINAL (Revisor, 2026-12-11)
- Tres rondas de revisión (R1, la corrección del número del aviso y T1). Al final: 4680/4680 en 3 corridas con exit 0, el toolchain en 0 y sin instalar nada.
- **Deploy:**
  - Servidor y panel juntos (cambió la forma del GET de mensajes).
  - Sube junto con spec-48.
  - Después del deploy, WD presiona "Cerrar todas las sesiones": los tokens viejos de 12 h siguen valiendo hasta que vencen.
  - Si en producción `autoIndex` está apagado, el índice `{waId:1, createdAt:-1, _id:-1}` de Message se crea a mano.
