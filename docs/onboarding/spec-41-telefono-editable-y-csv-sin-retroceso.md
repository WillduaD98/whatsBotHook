# spec-41 — Teléfono visible y editable en la Cartera, y un CSV que no regresa pagos ya cubiertos

**Estado:** aprobado por WD (2026-12-10). Va después de spec-40.

## Por qué

WD (2026-12-10):
- "necesito que en las cards de la cartera vengan también el número de teléfono que tiene dicho cliente, al que está ligado";
- "al momento de querer actualizar un número… volví a subir el csv, entonces todos los pagos de la semana se colocaron como atrasados". Sobre la propuesta: "2.- okay… 4.- me parece bien".

**Causa (spec-18, decisión 1):** un CSV con otra fecha cierra el pago abierto (`closedBy: CSV`) y abre uno nuevo. Si la fecha del CSV es la de un pago **ya cubierto**, el sistema lo reabre sin lo aplicado y sale atrasado.

## Parte A: teléfono

1. **La tarjeta muestra el teléfono ligado al crédito** (`Credit.waId`), con formato legible.
2. **Se puede corregir desde la tarjeta**, con un diálogo, normalizado con las funciones existentes de `utils/normalize` y validado con Zod. Queda registro de quién y cuándo.
   - El inventario confirma qué más depende del waId del crédito (la liga de comprobantes y la conversación) y que cambiarlo no rompe nada.
   - Si otro crédito activo ya usa ese número → 409.

## Parte B: un CSV que no regresa pagos ya cubiertos

1. **Regla nueva:** si la "Fecha de pago" del CSV para un crédito es **anterior o igual** a la del pago abierto, y el pago de esa fecha **ya está cubierto** (en `history`, o el abierto es posterior porque avanzó por pagos), **se conservan la fecha y el pago actuales**. Del CSV solo se toman los demás datos: nombre, teléfono, activo y los campos de spec-42.
2. **Si la fecha del CSV es más nueva, manda,** como hoy.
3. **Igual fecha que el pago abierto:** sigue la regla de spec-18 (se conservan los aplicados).
4. **Reporte de la carga:** "N créditos con pagos ya cubiertos: se conservó su pago actual".

## Reglas

Las mismas de siempre. **Tests:**
- CSV con la fecha de un pago ya cubierto → no hay atrasado nuevo y el pago actual queda igual;
- CSV con una fecha nueva → manda;
- misma fecha → sin cambio respecto de spec-18;
- el reporte lleva el conteo.

## Librerías evaluadas

Ninguna.

## Precisiones previas al inventario (Arquitecto, 2026-12-10, a partir de las notas del Revisor)

- **El registro del cambio de teléfono** sigue el patrón `ContactBlockChange`: el actor del panel con `buildChangeActorSchema`/`panelActor`, sin una forma nueva del actor. Guarda el número anterior y el nuevo **enmascarados** en cualquier log. El inventario dice si va en un historial nuevo o en un campo del crédito.
- **409 si otro crédito activo usa el número:**
  - la comparación cubre las dos formas (`waIdVariants`, 52/521);
  - es atómica o con un índice: dos ediciones a la vez nunca dejan dos créditos activos con el mismo teléfono.
- **Efectos de cambiar `Credit.waId`:** el inventario lista de forma explícita:
  - la liga de comprobantes (spec-37, `linkedNumbersOfProof`);
  - los conteos;
  - la detección de morosos (spec-35, `hasLatePayment`);
  - el perfil del piloto;
  - los recordatorios.
- **"Ya cubierto"** sale de la regla que ya existe en `creditPayment.mapper` (history/applications), sin copiarla.
- **Los campos de spec-42 hoy:** spec-41 va antes que spec-42. En esta tarea, del CSV se toman los datos que **ya se leen hoy** (nombre, teléfono, activo y los del piloto). spec-42 sumará los suyos a la misma regla.
- **Texto del reporte:**

| Dónde | Texto |
|---|---|
| Reporte de la carga del CSV | "{N} créditos con pagos ya cubiertos: se conservó su pago actual" |

## Decisiones con el inventario de Tests (Arquitecto, 2026-12-10)

1. **"Ya cubierto" es literal:** una fecha del CSV **anterior** al pago abierto se conserva **solo si** en `history` hay un pago cubierto (cerrado por pagos) con fecha **igual o posterior** a la del CSV.
   - Si el abierto quedó adelante por **otro CSV** (sin un pago cubierto en ese tramo), **manda el CSV**: así se puede corregir una fecha que se puso de más.
2. **Sin historial** (el primer CSV abrió el pago) → **manda el CSV**, porque no hay nada cubierto que proteger.
3. **Teléfono:**
   - el 409 aplica a las dos formas (52 y 521);
   - el mismo número que ya tiene → 200 sin cambio y sin registro;
   - el 409 lleva el code `TELEFONO_EN_USO` y su texto va en la tabla, para WD;
   - si el perfil del piloto (`ClienteCredito`) del mismo crédito guarda el teléfono, se cambia en la misma operación (el inventario del Implementador lo confirma).
4. **El CSV contra el teléfono editado a mano:** lo decide WD. Pendiente.
5. **El reporte:** el campo `keptCoveredPayments` (inglés, §11). El texto está pendiente de WD.

## Decisiones con el inventario del Implementador (Arquitecto, 2026-12-10)

- **D1:** sí. Al cambiar el teléfono también se cambia `ClienteCredito.waId` del perfil de ese `numeroCredito`. Si otro perfil ya tiene ese número → el mismo 409. Orden: primero el crédito, luego el perfil y al final el registro `CreditPhoneChange` (colección nueva e inmutable, como se propuso). Sin transacción: si falla un paso posterior, sube como 500 y queda en el log, sin PII (falla nuestra, §9).
- **D2:** **(b) chequeo no atómico**, con la carrera documentada. **No hay índice único:** una renovación repite el teléfono a propósito (`Credit.ts:21`), y el índice rompería el CSV. La regla exacta del 409 ante una renovación la decide WD (pendiente).
- **D3:** la regla de la sección "Decisiones con el inventario de Tests", punto 1, **por comparación y no por fecha exacta:** se conserva si la fecha del CSV es **menor** que la del abierto **y** en `history` hay un pago cubierto por pagos con `dueDay` **≥** la fecha del CSV. Como el festivo solo corre la fecha hacia adelante, la comparación ≥ no falla. **Cuando se conserva, también se ignora el monto del CSV.** El kind `UNCHANGED` de `mutateCreditPayment` se acepta, con el ajuste en `mutateFirstLinked`.
- **D4:** pendiente de WD (el CSV contra el teléfono editado a mano).
- **El reporte:** el campo es `keptCoveredPayments`, no `pagosConservados`, con un type propio del catálogo. Solo se muestra si N > 0.
- **Deuda:** `lib/credit.ts` pasa a Zod (archivo tocado). La línea en blanco doble se corrige. Los rate-limit sueltos de credits.routes se mueven solo si ese archivo entra.
- **`UNCHANGED` es la única regla:** cualquier `mutate` que regresa `null` → `UNCHANGED`, no solo el CSV. El caso "la transición no cambia nada → SAVED" pasa a `UNCHANGED` a propósito. Los llamadores que comparan con `SAVED` (`mutateFirstLinked`, portfolio.service) se ajustan para tratar `UNCHANGED` igual que antes.
- **El conteo `keptCoveredPayments`** sale de la regla pura (D3), no de cualquier `UNCHANGED`. `mutateFirstLinked` cambia su comparación para aceptar `SAVED` o `UNCHANGED`.

## ✅ Decisiones de WD (2026-12-10): "1.- A, 2.- sí, 3.- sí"

1. **El 409 ante una renovación (A):** si el número lo usa otro crédito activo **con otro nombre** → 409 `TELEFONO_EN_USO`. **Con el mismo nombre** (renovación) se permite. Los nombres se comparan con la normalización de texto que ya existe en `utils/normalize` (sin acentos, mayúsculas ni espacios extra), sin una regex nueva. Lo mismo aplica al perfil del piloto.
2. **El teléfono editado a mano gana sobre el CSV** (la opción recomendada, A):
   - `Credit` guarda `phoneEditedAt: Date | null`. Si no es null, la carga del CSV **no** pisa `waId` de ese crédito, ni el `waId` de su perfil del piloto. Los demás datos sí.
   - El reporte de la carga no cambia por esto.
   - Para cambiarlo otra vez, se usa la tarjeta.
3. **Textos aprobados:**
   - "{N} créditos con pagos ya cubiertos: se conservó su pago actual" (solo si N > 0);
   - "Ese teléfono ya está ligado a otro crédito activo."

**Base de la foto:** WD sube spec-40 y spec-41 en un solo commit, así que el Revisor toma la foto sobre el árbol actual (d50e49f + spec-40 sin commit). **OK DE EDICIÓN** después de la foto.
- **OK DE EDICIÓN spec-41 (2026-12-10)**, con la foto base-spec41 (d50e49f + spec-40).

## Huecos H1 y H2 (Arquitecto, 2026-12-10)

- **H1 (aceptado):** antes de las dos escrituras del CSV, **una** lectura de los créditos del CSV con `phoneEditedAt != null`. Una función pura del mapper ajusta las filas:
  - en `Credit` se quita `waId`;
  - en el piloto, la fila usa el `waId` actual del crédito, para no duplicar el perfil.

  La lectura va en un **orquestador del service** (§7: el controller sigue delgado), y las dos escrituras corren en paralelo después de ella. La carrera queda documentada, como en D2.
- **H2:** el nombre del perfil sale del `Credit` de su `numeroCredito`, con `normalizeText`.
  - **Perfil cuyo crédito es inactivo o no existe → 409,** porque el `waId` del perfil es único.
  - **Perfil cuyo crédito activo tiene otro nombre → 409.**
  - **Perfil cuyo crédito activo tiene el mismo nombre** (renovación: el número ya tiene el perfil de ese cliente) → **se cambia solo `Credit.waId`.** El perfil de este crédito no se mueve, porque no puede encimarse en el otro, y el `CreditPhoneChange` lo deja dicho (`profileMoved: false`). El recordatorio del piloto encuentra el perfil del mismo cliente por el número.

## Lo que dejó abierto el IMPL LISTO (Arquitecto, 2026-12-10)

1. **404 `CREDITO_NO_ENCONTRADO`**, "Este crédito ya no está activo. Recarga la cartera.", **aceptado**. Reusa el code de spec-37, y su texto sigue el patrón del 409 de spec-40.
2. **Las etiquetas del panel** ("Teléfono", "tel. …", "Sin teléfono", "Teléfono actual", "Teléfono nuevo (52 + 10 dígitos)" y "Teléfono · {nombre}") se aceptan como etiquetas técnicas. Un número inválido **no** usa el genérico: muestra "Escribe el teléfono con 52 + 10 dígitos."
3. **El formato de entrada es la misma regla del CSV:** 52 o 521 + 10 dígitos, y 10 dígitos sueltos → 400. **Se reusa `parseWaId` de creditsCsv.mapper**, sin una copia. Una sola regla del teléfono para el CSV y el panel.
4. **`credits.controller` se corrige completo, con `asyncHandler`** (archivo tocado, como el punto 12 de spec-40). El 500 de GET /api/credits y de POST /api/credits/upload pasa a "Error interno del servidor", **a propósito**. El rate-limit va a limits.constants con los mismos valores.
- **TESTS LISTOS (2026-12-10).** 4335 tests. Los timeouts con carga alta (load 87–125) son el flake conocido. **Queda como está:** el mismo CSV subido dos veces escribe los mismos datos (revision +1); no cambia nada visible, y se anota como deuda.

## ✅ PASA FINAL (Revisor, 2026-12-10)

- **Toolchain:** 4335/4335 en dos corridas, el toolchain en 0 y `npm audit` en 0. No hay dependencias nuevas.
- **Deploy:** el servidor y el panel van juntos, y no hace falta migración. Se sube en el mismo commit que spec-40.
- **Deuda:** el CSV repetido escribe `revision +1` sin cambios.
