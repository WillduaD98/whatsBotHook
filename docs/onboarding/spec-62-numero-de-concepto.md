# spec-62: "Número de concepto" en lugar de "referencia" en lo que ve el cliente

## WD APRUEBA (2026-12-17)
"Cambiame todo lo que dice 'numero de referencia' o 'referencia' por 'numero de concepto' por favor, cambialo todo busca todo lo que le pasemos al cliente como numero de referencia o referencia y cambiarlo a numero concepto, se me estan confundiendo los clientes y lo ponen en el campo que no es"

## Textos (Arquitecto, aplicando la instrucción de WD)
1. **clienteMessages.mapper `buildPaymentDataMessages`** (lo usan "Datos para pagar" y el botón "Pásame los datos" del piloto):
   - antes: "Número de referencia (concepto): {referencia}"
   - ahora: "Número de concepto: {referencia}"
2. **cliente.constants `PAYMENT_DATA_INSTRUCTION_TEXT`:**
   - antes: "📋 Copia la CLABE y la referencia para tu transferencia. Con estas tu puedes realizar tu transferencia."
   - ahora: "📋 Copia la CLABE y el número de concepto para tu transferencia. Con estos tú puedes realizar tu transferencia."
   - Solo cambia lo que obliga la gramática: "estas" pasa a "estos" porque "número" es masculino, y "tu" lleva acento.
3. **paymentReminderPreview.mapper**, el texto de los 5 recordatorios que se guarda en el historial del chat. Debe coincidir con la plantilla de Meta:
   - "🔢 Referencia:" y "🔢 *Referencia:*" → "🔢 Número de concepto:" y "🔢 *Número de concepto:*";
   - "🔢 *REFERENCIA:*" → "🔢 *NÚMERO DE CONCEPTO:*".
4. **aiRouter `DATOS_PAGO`** (interno; el cliente no lo ve): la descripción agrega "el número de concepto" sin quitar "la referencia", para que el bot entienda las dos palabras.
- **No cambian:** el nombre interno del campo (`referencia`) ni la columna "referencia" del CSV.

## Fuera del código: plantillas de Meta (las cambia WD)
Los 5 recordatorios automáticos son plantillas aprobadas por Meta. Su texto vive en Meta, no en el código: recordatorio_de_pago1, recordatorio_hoy_es_tu_pago, pago_atrasado, regulariza_tu_pago, pago_atrasado_cobranza. WD las edita en WhatsApp Manager y Meta las vuelve a revisar.

## Pendiente de WD
Las etiquetas del panel ("Referencia" en Créditos, Cartera y el formulario del recordatorio): las ve el equipo, no el cliente.

## Bordes de Tests (Arquitecto, 2026-12-17)
1. **aiRouter DATOS_PAGO:**
   - descripción literal: "quiere saber a dónde pagar, la cuenta, la CLABE, la referencia, el número de concepto o cuánto debe";
   - ejemplos: se agrega "cual es el numero de concepto" a los dos de hoy.
2. **PilotoErrores CREDITO_NO_ENCONTRADO** es del panel (lo ve el equipo). Va con lo pendiente de WD y no cambia en spec-62.
3. **El historial y Meta** no coinciden hasta que WD edite las 5 plantillas. Ya se le avisó a WD; ningún test lo cubre.
- **Inventario (Implementador, 2026-12-17):** la lista cubre todo lo que ve el cliente. Se le avisa a WD que revise el texto fijo de las 4 plantillas del piloto en Meta y los textos que se escriben en el panel (difusiones y campañas). OK DE EDICIÓN sobre base-spec62.

## Riesgos del Revisor (foto base-spec62), 2026-12-17
- **Orden recomendado a WD:**
  1. WD edita las 5 plantillas en Meta, fuera de las ventanas de recordatorio (después de las 20:00 o antes de las 9:00);
  2. espera la aprobación;
  3. se sube este cambio.
  Si WD sube primero el código, queda anotado como un desfase aceptado.
- **Corrección del Arquitecto:** le dije a WD que, mientras Meta revisa, se sigue mandando la versión anterior. NO está verificado. Se le pide a WD que no edite dentro de una ventana de recordatorio.
- **Ejemplo de la IA ("cual es el numero de concepto"):** entra con la instrucción de WD ("cambialo todo"). Ya está fijado por Tests.
- **portfolio.ts:51** ("con la CLABE y la referencia") describe lo que recibe el cliente. Va con la pregunta del panel a WD.

## Texto completo de las 5 plantillas, como WD las manda a Meta. La copia del historial debe ser idéntica
(Las variables van entre llaves; en Meta son {{1}}, {{2}}… en su orden actual.)

**recordatorio_de_pago1**
Hola {nombre} 🙂 Te comparto los datos para realizar tu pago:
🗓️ Fecha de pago: {fecha}
💰 Monto: ${monto}
🏦 CLABE interbancaria: {clabe}
🔢 Número de concepto: {referencia}

**recordatorio_hoy_es_tu_pago**: solo cambia la línea `🔢 *Número de concepto:* {referencia}`; el resto queda igual que hoy.

**pago_atrasado**: solo cambia la línea `🔢 *Número de concepto:* {referencia}`.

**regulariza_tu_pago**: solo cambia la línea `🔢 *Número de concepto:* {referencia}`.

**pago_atrasado_cobranza**: solo cambia la línea `🔢 *NÚMERO DE CONCEPTO:* {referencia}`.
- El resto de cada plantilla es el texto que hoy está en paymentReminderPreview.mapper, sin cambios.
- La comparación carácter por carácter la hace el Revisor contra ese archivo.

## PASA (Revisor, 2026-12-17): spec-62 COMPLETA
5631/5631 x3; tsc, typecheck, lint y deps+types en 0. 12 esperados declarados en 5 tests. Las 5 líneas 🔢 quedaron idénticas al spec. Orden: plantillas de Meta primero, luego el deploy del servidor. Pendiente de WD: las etiquetas del panel.
