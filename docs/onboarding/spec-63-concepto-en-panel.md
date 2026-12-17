# spec-63: "Número de concepto" en el panel

## WD APRUEBA (2026-12-17): "si, cambialo tambien en el panel"
Sigue a spec-62. Las pantallas y los avisos que ve el equipo dejan de decir "Referencia".

## Regla (Arquitecto)
- **Etiquetas y encabezados:** "Referencia" pasa a "Número de concepto".
- **Dentro de una frase:** "la referencia" pasa a "el número de concepto", ajustando lo que obligue la gramática y nada más.
  - Ejemplo: "Se le enviará … con la CLABE y la referencia" → "… con la CLABE y el número de concepto".
- **Conocidos:**
  - client/src/lib/paymentReminder.ts:45 (etiqueta);
  - client/src/components/credits/CreditsSearchSection.tsx:18 (encabezado de la tabla);
  - client/src/lib/portfolio.ts:51 (frase del diálogo);
  - client/src/lib/paymentReminderLog.ts:38 (dato faltante);
  - server/src/errors/PilotoErrores.ts:22 ("cárgalo con nombre, CLABE y referencia" → "… y número de concepto").
- **No cambia:** todo lo que nombra la columna "referencia" del CSV (la ayuda de columnas de CreditsCsvUpload y "referencia requerida" de la validación del CSV), porque debe coincidir con el encabezado que escribe WD en su archivo. Tampoco cambian los identificadores.
- El Implementador confirma la lista completa con grep. Cada texto nuevo va literal al spec antes de editar.

## Literal del servidor y bordes de Tests (Arquitecto, 2026-12-17)
- **PilotoErrores CREDITO_NO_ENCONTRADO:**
  - antes: "El NumeroCredito de este cliente del piloto no existe en Créditos: cárgalo con nombre, CLABE y referencia"
  - ahora: "El NumeroCredito de este cliente del piloto no existe en Créditos: cárgalo con nombre, CLABE y número de concepto"
- El 400 "Missing fields: …, clabe, referencia" de POST /payment-reminder no cambia: son nombres internos de campos y el panel valida antes.
- La clave "referencia" en missingFields no cambia en el servidor; solo cambia su etiqueta en el panel (paymentReminderLog.ts:38).

## Textos literales (inventario + Arquitecto, 2026-12-17)
1. paymentReminder.ts:45: 'Referencia' → 'Número de concepto'. El placeholder no cambia.
2. CreditsSearchSection.tsx:18: <th>Referencia</th> → <th>Número de concepto</th>.
3. portfolio.ts:51: 'la referencia' → 'el número de concepto'. La frase queda "Se le enviará por WhatsApp el aviso de atraso con la CLABE y el número de concepto." También se actualiza el TSDoc de :268.
4. paymentReminderLog.ts:38: 'referencia' → 'número de concepto'. Queda "Faltan datos: CLABE, número de concepto".
5. PilotoErrores.ts:22: ver el literal de arriba. Ya lo fija domainErrors.test.ts:68 (riesgo 3 del Revisor cubierto).
6. **checkPaymentReminderForm (paymentReminder.ts:73): pendiente de WD.**
   - Hoy dice "Faltan campos: clabe, referencia".
   - Recomendación (A): un mapa de campo a etiqueta, para que diga "Faltan campos: CLABE, número de concepto". Pone "CLABE" en mayúsculas, como ya hace paymentReminderLog.
- **No cambian:** el 400 "Missing fields" del servidor (spec-08), lo que nombra la columna del CSV, y el título del it() de portfolio.mapper.test (decisión de Tests).
- **Riesgo 4 del Revisor:** el Implementador corre ESLint (assertions never + no-explicit-any) en los 4 archivos del panel ANTES de editar y reporta la deuda.
- **Punto 6, condición técnica si WD elige A (Revisor):** una sola fuente de etiquetas en client/src/lib. checkPaymentReminderForm reusa las etiquetas de MISSING_FIELD_LABELS (exportadas o movidas a un módulo común); un segundo mapa sería duplicación (§6).
- **WD (2026-12-17): "si, que diga CLABE, número de concepto"** → punto 6 opción A: "Faltan campos: CLABE, número de concepto", con una sola fuente de etiquetas compartida con MISSING_FIELD_LABELS.

## PASA (Revisor, 2026-12-17): spec-63 COMPLETA
Panel tsc/lint 0; servidor tsc, typecheck, lint, deps y types 0; 5631/5631 x3. 6 textos literales, una sola fuente de etiquetas, 1 esperado declarado. Deploy: servidor + panel juntos, junto con spec-62. Pendiente: confirmar con WD la mayúscula de "Concepto" en las plantillas de Meta.
