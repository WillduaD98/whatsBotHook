# spec-60: Confirmar "mismo cliente" en la Vista previa del CSV (primera carga del formato nuevo)

## Problema (WD, 2026-12-16)
En la primera carga del formato nuevo, 4 filas salen con "Ese NumeroCredito ya es de otro cliente". El número guardado de esos créditos **ya era su número de crédito real** en el sistema de WD, no su número de cliente.
- Ejemplo: guardado `Credit{numeroCredito: 66049, numeroCliente: null}`; la fila trae NumeroCliente 12345 y NumeroCredito 66049.
- Hoy: `decideAgainstDb` no entra por la vía "MIGRAR", porque el 12345 no existe. `isTakenByOther` ve un dueño `null` ≠ 12345 → TAKEN.
- WD: "no quiero subir datos que NO SON". Se descarta poner NumeroCliente = NumeroCredito.

## WD APRUEBA (2026-12-16): "apruebo, dale"
Diseño propuesto por WD y armado por el Arquitecto.
- **Caso nuevo `CONFIRM_SAME_CLIENT`:** la fila trae un NumeroCredito que ya existe como Credit **con numeroCliente vacío**, y su NumeroCliente es distinto y **no está en uso** (en la BD ni en el archivo).
  - No se rechaza en automático: en la Vista previa sale en una sección propia para que WD confirme fila por fila.
  - Cualquier otro TAKEN se queda igual: el Credit con otro numeroCliente, el pago huérfano o el número usado como NumeroCliente de otro.
- **Pista:** el WhatsApp guardado del Credit contra el de la fila (normalizado igual que el resto del CSV). Solo informa; no decide.
- **Aplicar:** recibe la lista de filas confirmadas, por índice y con su par (NumeroCliente, NumeroCredito) para verificarla.
  - El servidor **vuelve a clasificar** con la BD del momento. Solo una fila que sigue en CONFIRM_SAME_CLIENT y está confirmada pasa a **UPDATE**, asignando numeroCliente al Credit (y al perfil, si existe) sin migrar el número.
  - Lo que no está confirmado → REJECT con el texto de hoy, "Ese NumeroCredito ya es de otro cliente".
  - Una confirmación que ya no corresponde (otra fila, otro par o el caso cambió) → se rechaza esa fila.
- **Textos aprobados (literal):**
  - título de la sección: "Para confirmar ({N})"
  - "Fila {n}: el NumeroCredito {número} ya existe en el sistema."
  - "Guardado: {nombre} · WhatsApp {teléfono}"
  - "En el CSV: {nombre} · WhatsApp {teléfono} · NumeroCliente {número}"
  - "✓ El WhatsApp coincide" / "⚠ El WhatsApp no coincide"
  - casilla: "Sí, es el mismo cliente: asignarle el NumeroCliente {número} y conservar su NumeroCredito {número}"
- **Reglas:** se reusa la clasificación de spec-56 sin copiarla, con types en `types/`, `*Input`, Zod en la entrada nueva de Aplicar (con su tope en limits) y sin PII en logs. El nombre y el WhatsApp salen solo al panel autenticado, en la respuesta de la vista previa. Se mantienen el candado de carga y la transacción por crédito.
- **Entregas:** E1 servidor (clasificación + vista previa + aplicar con confirmaciones) y E2 panel (sección y casillas). Cada una con su PASA y un deploy juntas.
- Mientras tanto, WD no aplica el CSV.

## Protocolo
Inventario de solo lectura (Implementador + foto del Revisor + bordes de Tests) → decisiones técnicas del Arquitecto, y lo de negocio a WD → OK DE EDICIÓN → IMPL LISTO → TESTS LISTOS → PASA.

## Bordes de Tests: decisiones del Arquitecto (2026-12-16), todas dentro de lo aprobado
1. **"NumeroCliente en uso"** incluye ser el numeroCredito de otro Credit. Si es así, sigue TAKEN y no se confirma. Solo se confirma cuando el NumeroCliente no aparece en ningún lado.
2. **Un Credit inactivo y sin numeroCliente** también se puede confirmar.
3. **Los conflictos dentro del archivo** se revisan antes, como hoy, y dan REJECT.
4. **Vista previa:** la fila cuenta en recibidos, no en nuevos, actualizados ni rechazados, y lleva un conteo propio y una lista con:
   - fila, numeroCredito y NumeroCliente;
   - nombre y WhatsApp guardados;
   - nombre y WhatsApp del CSV;
   - si el WhatsApp coincide.

   Los nombres de las llaves los propone el Implementador.
5. **Pista del WhatsApp:** si falta en cualquiera de los dos lados, sale "⚠ El WhatsApp no coincide".
6. **La confirmación usa la fila real** del CSV (la misma "Fila {n}" que ve WD).
7. **Una entrada mal formada** (llaves de más, filas repetidas, más del tope, otro formato) → 400 DATOS_INVALIDOS sin aplicar nada.
8. **Una confirmación sobre una fila cuyo caso cambió** (ahora sale NUEVO o ACTUALIZAR) → se rechaza esa fila con el texto de hoy, como dice el spec. Es lo más seguro: WD confirmó viendo otros datos.
9. **En el resumen,** las filas confirmadas cuentan en "actualizados" (por decisiones) y las no confirmadas en rechazados con "Ese NumeroCredito ya es de otro cliente".
10. **El perfil:** todos los ClienteCredito con numeroCredito = ese número que todavía no tienen numeroCliente, dentro de la transacción por crédito, igual que la migración.
11. **En la transacción solo se escribe numeroCliente.** El nombre, el WhatsApp y lo demás lo actualiza la carga de siempre, como en cualquier ACTUALIZAR.

## Riesgos del Revisor: aceptados como condiciones (2026-12-16)
- **A1. CONFIRM_SAME_CLIENT** solo si se cumplen las cinco condiciones (i)–(v) del Revisor. Coincide con el borde 1.
- **A2. Cada TAKEN de hoy** tiene su test, sin cambiar el esperado. El único que cambia es el caso del ejemplo de WD, y se declara.
- **A3. El orden** frente a la protección 2 y a MIGRAR se escribe en la regla pura, con su test.
- **B4. La entrada de Aplicar** se valida con Zod strict: un arreglo de {fila, numeroCliente, numeroCredito}, con el tope = el máximo de filas del CSV que ya existe en limits (sin número nuevo) y los números normalizados con normalizeCreditNumber. **Una fila repetida en la lista → 400 DATOS_INVALIDOS** (coincide con el borde 7).
- **B5. "fila" es la fila real** (originalRowOf), igual en la vista previa y en Aplicar, con el test del desplazamiento.
- **B6. La asignación** se hace con updateOne condicionado a numeroCliente null y matchedCount = 1. Si no, se deshace y esa fila se rechaza. El perfil, solo si no tiene numeroCliente. Todo bajo el candado.
- **C7. Los datos personales** (nombre y WhatsApp guardados) salen solo en las filas CONFIRM de la vista previa: no en Aplicar, ni en logs, ni en errores. En el panel: Zod, sin dangerouslySetInnerHTML y teléfono con contactPhone.
- **C8. La pista del WhatsApp** usa la misma normalización que el CSV. Vacío → "no coincide". Aplicar no la usa para decidir.
- **Corrección de B4 (Arquitecto):** no existe una constante de "máximo de filas del CSV". Va la opción (b) del Revisor: sin número nuevo. Las confirmaciones se contrastan con las filas reales del CSV (una fila que no existe → 400) y quedan acotadas por el tope de tamaño de campo de multer o del body. El Implementador confirma que ese tope existe; si no existe, se le pregunta el número a WD (opción a).
- **Tope del campo (Revisor; Arquitecto):** en el multer del CSV de créditos (solo ese upload, sin cambiar los demás que usan createSingleFileUpload) se fija explícito `fieldSize` = `MAX_CREDITS_CSV_SIZE_BYTES`, reusado, y `fields` = una constante en limits con TSDoc que vale 1 (el único campo de texto, que sale del diseño y no es una regla de negocio). No hay ningún número de negocio nuevo, así que no va a WD.

## Inventario del Implementador: decisiones (Arquitecto, 2026-12-16)
- **Diseño aprobado tal cual:** el orden a–e de decideAgainstDb, isSameClientCandidate (i)–(v), "CONFIRM"/"CONFIRMED" en types, la segunda lectura con PII solo para las filas CONFIRM (readExistingNumbers no cambia), las llaves `porConfirmar` y `filasPorConfirmar` (con su forma) y `assignConfirmedClientNumber`, que reusa runInTransaction.
- **Entrada:** el campo de texto `confirmaciones` (JSON), validado con `parseJsonText` en utils (pocas líneas, sin librería) + Zod strict. **Sin .max numérico:** la cantidad queda acotada porque cada `fila` tiene que existir en el archivo y no repetirse (400 si no), más el fieldSize de multer = MAX_CREDITS_CSV_SIZE_BYTES. No se crea MAX_CREDITS_CSV_CONFIRMATIONS.
- **B6:** si el Credit no coincide, no se escribe nada, así que no hay nada que deshacer. Correcto.
- **Fila correcta con otro par:** REJECT de esa fila con creditNumberTaken (no 400), igual que el borde 8.
- **6a:** en assignConfirmedClientNumber, el filtro es `numeroCliente: { $in: [null, ""] }`. El mismo hueco en moveCredit (que no se toca) va a backlog.
- **6c:** al confirmar, la carga de siempre deja el nombre y el WhatsApp del CSV, aunque la pista diga "no coincide". Se le informa a WD.
- **Precisiones del Revisor (aceptadas):** (1) si la asignación no coincide, la fila sale en el resumen como rechazada con el texto de hoy; nunca cuenta como aplicada. (2) "Sin NumeroCliente" se define una sola vez (una constante o función de filtro con `$in: [null, ""]`), y **moveCredit también la usa** (cambio mínimo y declarado en un archivo que tiene PASA). Corrige el "moveCredit a backlog" de arriba. Tope de multer: el campo opcional `textFields` en createSingleFileUpload y MAX_CREDITS_CSV_TEXT_FIELDS = 1.
- **Pre-auditoría de E1 (Revisor; Arquitecto):** H1: WITHOUT_CLIENT_NUMBER pasa a ser una función que devuelve un filtro nuevo en cada uso, con TSDoc. H2: en sendUploadError, un MulterError que no sea de tamaño responde `texts.fallback` ("Error al subir archivo", texto ya aprobado) y no el mensaje en inglés de la librería. Esto también cubre el "Unexpected field" de antes; si un test lo fija, se declara. El "Only CSV files are allowed" del fileFilter va a backlog.

## PASA E1 (Revisor, 2026-12-16)
- Servidor: 5612/5612 en 3 corridas, toolchain en 0. Sigue E2 (el panel). Se despliegan juntos.
- **E2, dato faltante (Arquitecto):** opción A, sin texto nuevo. Si el WhatsApp es null, se omite el tramo " · WhatsApp {teléfono}", y la pista sale "⚠ El WhatsApp no coincide". Si el nombre viene vacío, se omite el nombre. El resto del texto queda literal.

## PASA E2 (Revisor, 2026-12-16): spec-60 COMPLETA
- Panel: tsc y lint en 0, revisión manual de los textos literales. Deploy de E1+E2 juntos.
- Backlog: (1) deshabilitar las casillas mientras dice "Aplicando..."; (2) que "Fila n" coincida con el renglón de Excel (hoy empieza en 0: renglón de Excel = n + 2).
