# spec-53: Recordatorios a prospectos atorados en "Calificando"

**Estado:** APROBADO por WD (2026-12-11), ya sabiendo el costo: "todo bien, mandalo". Se despacha.
- WD: "me parece bien como lo planteas, intentemos uno despues de las 3 horas que dices, y el otro antes de que acaben las 24 horas, solo como recordatorio, a las 23 horas del ultimo mensaje del cliente, como ves?"
- WD: "quitamos lo de responde NO., textos me parecen bien".
  - Los ajustes de horario de la propuesta no recibieron objeción y se toman como aprobados: nada de noche, el segundo solo si no contestó el primero, y la cancelación si el cliente escribe.
- **Condición: no se instala nada.** Se usa el patrón de barrido con `node-cron` que ya existe (como `prospectPhotosSweep`).

## Regla
- **Quién:** prospectos en la etapa "Calificando" del embudo, en cualquier paso de `HAS_BUSINESS` a `ADDRESS_PROOF`. No aplica a `AWAITING_VISIT` ni a `DONE`.
- **No se manda si el prospecto:**
  - está bloqueado;
  - está en "No cumplió condiciones";
  - ya terminó su solicitud;
  - ya recibió ese recordatorio.
- **Primero:** 3 h después del **último mensaje del cliente**.
- **Segundo:** 23 h después del último mensaje del cliente, y solo si no contestó al primero.
- **Si el cliente escribe cualquier cosa**, se cancelan los pendientes. Si se vuelve a atorar, cuenta desde su nuevo último mensaje.
- **Horario silencioso: de 9 p.m. a 8 a.m., hora de México.**
  - Si el primero cae de noche, sale a las 8 a.m. Si así queda a menos de 3 h del segundo, se omite y sale solo el segundo.
  - Si el segundo cae de noche, se adelanta para que salga antes de las 9 p.m.
- **Texto libre, sin plantilla:** solo dentro de las 24 h. Si Meta lo rechaza (131047), se registra y no se reintenta.
- **Desde el número al que escribió el cliente** (`senderPhoneNumberId`), como el resto del bot.
- **Se guarda en el chat** y queda marcado para no repetirlo, también tras un reinicio (reclamo atómico en Mongo).

## Textos (APROBADOS por WD)
**Primero, según el paso:**
- Preguntas iniciales (negocio, estado, ciudad, privacidad, ubicación, monto, plazo): "¿Seguimos con tu solicitud de crédito? 🙌 Te quedaste en una pregunta, contesta cuando puedas y continuamos."
- Qué vende, días que abre o nombre: "Ya vas avanzado en tu solicitud 🙌. Contesta la última pregunta y seguimos."
- Fotos: "Te faltan las fotos de tu negocio para seguir con tu solicitud 📸. Cuando puedas, mándalas por aquí."
- Comprobante de domicilio: "Ya casi terminas 🙌. Solo falta tu comprobante de domicilio para completar tu solicitud."

**Último, igual para todos:** "Te escribimos por última vez para recordarte tu solicitud de crédito. Si quieres continuar, contesta aquí y seguimos donde te quedaste 🙌."

## Medición
- El panel o el log de conteos registra cuántos recordatorios salieron y cuántos prospectos retomaron después. Sin datos personales.

## Costo (Meta, verificado el 2026-12-11)
- Desde el 1 de octubre de 2026, Meta cobra por mensaje los mensajes de servicio dentro de las 24 h. Cada número del negocio tiene 1,000 gratis al mes.
  - Fuente: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/non-template-messages.md
- Dentro de una ventana gratuita de anuncio Click-to-WhatsApp, no cobra.
- La tarifa de servicio en México es igual a la de utilidad. Se ve en la tabla de tarifas de https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- **Alerta:** si no hay método de pago cargado, Meta deja de entregar los mensajes de servicio. WD lo revisa en Billing Hub.

## Decisiones del Arquitecto (preguntas del Revisor, 2026-12-11)
- **Desde cuándo se cuenta:** solo el último mensaje ENTRANTE del cliente. Si el cliente pasó el tope de spec-49, su mensaje guardado sí cuenta: sí escribió. Los mensajes del bot, del panel y los estados de Meta **no** mueven el reloj.
- **Reclamo:** el filtro lleva el mismo "último mensaje del cliente" con que se calculó, así que si escribe en medio no pasa. Se reclama antes de mandar (a lo más una vez) y nunca se reintenta.
- **Hora de México:** zona `America/Mexico_City` con `Intl`, reusando `utils/fecha.ts` si ya existe. Función pura con pruebas en las orillas.
- **24 h:** al mandar se vuelve a revisar que `ahora < último + 24 h − margen`. Todas las horas y el margen van en limits.
- **P1:** el segundo va **al menos 3 h después del primero que sí salió**. Si para cumplirlo se pasaría de la ventana o caería de noche, el segundo se omite.
- **El primero omitido** por la regla de la noche: el segundo sí sale. El primero rechazado por Meta: lo frena el control de las 24 h.
- **P2: excluido** si la conversación está en modo asesor o atención humana, o si alguien del panel le escribió después del último mensaje del cliente. Así un recordatorio no se mete en una conversación humana.
- **P3:** solo prospectos (flujo de Prospect). Los clientes con crédito no.
- **P4, al hacer el deploy:** aplica a los prospectos que ya están atorados y siguen dentro de sus 24 h. Uno de más de 3 h recibe el primero en el primer barrido, siempre que respete P1 con el segundo. Uno de más de 24 h no recibe nada.
- **Paso → texto:** `Record` exhaustivo sobre la unión de pasos; un paso nuevo rompe el typecheck.
- **"Retomó":** el cliente escribió después de un recordatorio y antes de que se cerrara su ventana. Solo conteos en el log, sin panel por ahora.
- **Barrido:** sin traslape entre corridas, con su índice y una sola instancia (B13).

## Bordes con número (preguntas de Tests, 2026-12-11)
1. **El 2º de noche se adelanta a las 20:30** (`REMINDER_LATE_FALLBACK_TIME`, en limits). Media hora de margen antes de las 21:00 para el atraso del barrido.
2. **Reglas inalcanzables con estos números** (verificado):
   - "omitir el 1º si queda a menos de 3 h del 2º";
   - P1, "el 2º a menos de 3 h del 1º".

   Con 3 h, 23 h, la noche de 21:00 a 8:00 y el adelanto a las 20:30, el 2º siempre queda al menos 8.5 h después del 1º (con el adelanto a las 20:30; el test cuida ≥ 3 h). **No se programan como ramas.** En su lugar, un test de propiedad recorre los 1,440 minutos de un día como hora del último mensaje y comprueba con los números reales:
   - ninguno de los dos cae de noche;
   - el 2º va al menos 3 h después del 1º;
   - el 2º sale antes de las 24 h menos el margen.

   Si alguien cambia los números y rompe esto, el test falla.
3. **Hora exacta:** sale cuando ya se cumplió (≥ 3 h y ≥ 23 h).
4. **Barrido atrasado:**
   - si ya pasaron las 24 h menos el margen, no sale nada y queda marcado;
   - si se atrasó el 1º y ya es hora del 2º, sale **solo el 2º** (nunca dos juntos).
5. **Último mensaje del cliente:** el campo que el Implementador confirme que solo se mueve con mensajes **entrantes** (`lastUserInteractionAt` si cumple). Si no cumple, se usa el último Message entrante.
6. **Quién entra:** etapa del embudo = CALIFICANDO **y** `Prospect.step` entre `HAS_BUSINESS` y `ADDRESS_PROOF`. `AWAITING_VISIT` y `DONE` quedan fuera.
7. **Medición:** el evento de log tiene nombre y campos fijos (conteos y paso, sin PII) y se fija en un test.

## Decisiones sobre el inventario (2026-12-11)
- Se acepta el inventario:
  - en Prospect: `lastInboundAt`, `lastInboundPhoneNumberId`, `firstReminderFor` y `lastReminderFor`;
  - reclamo condicionado al ancla;
  - índice `{step, lastInboundAt}`;
  - mapper puro;
  - el purge no se toca.
- **Corrige el inventario:** la regla "se omite el 1º si queda a menos de 3 h del 2º" NO se programa (ver "Bordes con número", 2).
- **P2, completo:** también se excluye si `lastTeamMessageAt > lastInboundAt` (alguien del panel le escribió después del cliente), además del modo asesor (Q3: sí).
- **Q1:** el paso `RESULT` usa el texto de "preguntas iniciales".
- **Q2:** 20:30, confirmado.
- **Q4: sin backfill. Cambia P4:** solo se aplica a prospectos que escriben después del deploy. Hoy no se guarda el número del negocio al que escribió cada cliente; rellenarlo desde Conversation lo mandaría desde el número por defecto (el error de spec-49) y además pediría un script. Se le informa a WD.
- **Q5:** los conteos van solo en el log.
- **Q6:** confirmado. Pasadas las 24 h sin que escriba, se acaba el ciclo hasta su siguiente mensaje.
- **Agregado al inventario (aceptado):**
  - margen de 15 min sobre las 24 h, que se revisa otra vez justo antes de mandar;
  - `firstReminderSentAt`, con el 2º a `max(23 h con la regla de noche, 1º real + 3 h)`; si no cabe, se omite. **Este caso sí se alcanza** cuando el 1º salió tarde por un barrido atrasado o una caída, así que se programa;
  - las exclusiones se leen en lote;
  - `Record<ReminderStep, string>`;
  - el barrido sin traslape usa una bandera `running`.
- **Q7: no.** Como no hay backfill (Q4), ningún recordatorio sale desde el número por defecto.

## IMPL LISTO (2026-12-11)
- **Borde aceptado:** un 2º que caería entre 20:30 y 21:00 también se adelanta a las 20:30. Si no, un barrido atrasado unos minutos lo empujaba a la noche y se perdía. El límite real para el 2º es "a más tardar a las 20:30". La distancia mínima entre los dos queda en 8.5 h, no en 9.
- El código nuevo usa `returnDocument`, no la opción obsoleta `new` (spec-51).

## Revisión 1 (NO PASA, 2026-12-11)
- **F1:** se reusa `sendBotNoticeSafely` (spec-49), que devuelve si el mensaje salió. Solo se atrapa el envío a Meta; un fallo de la BD sube (§9).
- **F2:** `sendReminder` recibe un `*Input`.
- **M1, se arregla:** `lastInboundAt` sale del **timestamp del mensaje que manda Meta** (validado con Zod), no de la hora en que se procesa. Así la ventana coincide con la real de Meta aunque el worker vaya atrasado.
  - La escritura es **monótona**: solo se actualiza si el nuevo valor es mayor que el guardado. Un mensaje que llega fuera de orden o un reintento no mueve el reloj.
- **M2:** con la escritura monótona, un reintento no mueve el reloj ni cuenta dos veces "retomó".
- **(a):** el adelanto a las 20:30 ya estaba escrito en "IMPL LISTO".

## PASA FINAL (Revisor, 2026-12-11)
- R1 corregida. 4807/4807 en 3 corridas con exit 0. Sin instalar nada.
- **Deploy:** solo el servidor, sin migración ni backfill. Mongoose crea el índice `{step, lastInboundAt}` de Prospect al arrancar.
- Nota para después: endurecer el `timestamp` de Meta (`z.coerce.number()` acepta `true`). Es inofensivo hoy.
