# spec-42 — Número de pago, saldo y la pestaña "Renovaciones" en la Cartera

**Estado:** aprobado por WD (2026-12-10). Va después de spec-41.

## Por qué

WD (2026-12-10): "necesito ver la forma en que podamos cargar en qué # de pago va y cuántos pagos tiene su crédito… o cuánto suma sus montos del total, u ambas cosas… para calcular con anticipación mandar la renovación. También que en cartera haya un apartado de renovaciones… si lo validamos… si iba en su 5 pago de 8 ahora va en 6 de 8 y se actualiza el monto que debe". Sobre la propuesta: "me parece bien la propuesta", y "2.- sí" a las columnas.

## Qué se agrega

1. **Columnas nuevas del CSV:** "Pagos totales" (entero, por ejemplo 8), "Pagos realizados" (entero, por ejemplo 5) y "Saldo" (monto que falta por pagar). Se validan con Zod. Al subir el CSV, **mandan**, con la misma salvedad de spec-41: no regresan un avance que ya ocurrió. Si el CSV trae menos pagos realizados que los que lleva el sistema por pagos posteriores, se conserva el mayor y se reporta.
2. **Entre cargas, el sistema lleva la cuenta:**
   - cuando un pago queda **cubierto** (comprobante validado o pago físico), `pagos realizados` +1 y `saldo` − lo aplicado;
   - si se deshace (validado → rechazado), se revierte. Va con la misma lógica de efectos de un solo uso de la racha (spec-33), para no contar doble.
3. **Tarjeta:** "Pago 6 de 8 · faltan $1,200".
4. **Pestaña "Renovaciones":** créditos activos con **2 pagos restantes o menos** (`RENEWAL_REMAINING_PAYMENTS = 2`, en `limits.constants`), ordenados por cuántos les faltan. Sale de la misma consulta de la Cartera, con su conteo de pestaña.
5. **Créditos sin estas columnas** (CSV viejo): no muestran "Pago X de Y" y no entran a Renovaciones.

## Pendiente para el inventario

- Dónde guardar los campos (en `CreditPayment` o en `Credit`).
- Cómo se integra con `mutateCreditPayment` y la racha sin duplicar.
- El formato de "Saldo" en el CSV (el mismo del Monto).

## Librerías evaluadas

Ninguna.

## Adición: la racha en la Cartera (aprobada por WD, 2026-12-10)

WD: "también quiero poder ver rápidamente cuánta racha trae cada uno". Ante la propuesta: "sí".

- Cada tarjeta y renglón de la Cartera muestra **"🔥 Racha {n}"** junto a "Pago X de Y · faltan $Z", con la `racha` del perfil del piloto (`ClienteCredito`).
- **Sin perfil del piloto no se muestra nada** (sin racha no hay 0). Con perfil y racha 0, se muestra "🔥 Racha 0".
- Se lee en la **misma consulta de la página** (un `$lookup` a `ClienteCredito` por `numeroCredito`, después de skip/limit, igual que `lastReminder` de spec-40). Nada por renglón.
- DTO del renglón: `streak: number | null`.
- No cambia cómo se calcula la racha (spec-33).
- **Tests:** con perfil, el número; sin perfil, `null`; una sola lectura por página.

## Bordes del Revisor, antes de los inventarios (Arquitecto, 2026-12-10)

1. **Cuándo cambian:**
   - `pagos realizados +1` **solo cuando el ciclo se cierra cubierto** (`closeIfCovered`, por pagos);
   - `saldo −` **cada aplicación**, también la parcial ("se actualiza el monto que debe").

   Los dos salen de **la misma transición pura** que ya anota el efecto de racha (spec-33), con llaves de un solo uso: una por ciclo para el contador y una por aplicación para el saldo. No hay un segundo camino.
2. **Deshacer** (rechazar un validado, `removeProofPayment`): el revert sale de esa misma transición, de un solo uso. Validar → rechazar → validar no cuenta doble (test obligatorio).
3. **CSV contra el sistema:** si el CSV trae **menos** pagos realizados que el sistema, se conservan **los dos**, realizados **y** saldo, porque se mueven juntos. Si no, el CSV manda en los dos. El texto del reporte está pendiente de WD.
4. **Renovaciones:**
   - es una **4.ª pestaña que se cruza** con today/late/current (un crédito puede salir en dos), con su propio `tabCount`;
   - restantes = totales − realizados;
   - entra con **0 restantes** (ya pagó todo y sigue activo: es el primero para renovar);
   - va ordenada por restantes, de menor a mayor.
5. **Racha:** el `$lookup` es por `numeroCredito`. Si hay **exactamente un** perfil, muestra su racha; si hay 0 o varios, `null`. En el caso H2 de spec-41 (el perfil quedó en la otra renovación), no se muestra.
6. **Validación del CSV** (Zod, errores por fila en el reporte, con el patrón de `CREDIT_PHONE_REASONS`):
   - realizados > totales → error;
   - negativos o no enteros → error;
   - totales sin realizados, o al revés → error;
   - "Saldo" es independiente (opcional); si está, es un monto ≥ 0 con el formato del Monto.
7. **Dónde se guardan:** en `CreditPayment`, dentro de la concurrencia por `revision` de `mutateCreditPayment`, sin una escritura aparte. El inventario confirma.
8. **Con el inventario de Tests:**
   - la llave de la pestaña y de `tabCounts` es `renewals`;
   - un crédito liquidado que sigue activo (realizados = totales) sale como "Pago 8 de 8 · faltan $0" y sigue en la Cartera;
   - el campo del reporte para lo conservado es `keptProgress` (el texto es de WD);
   - con dos perfiles del mismo crédito, `streak: null` (punto 5).
9. **Motivos por fila** (en `shared/credit.constants.ts`, con el estilo de `CREDIT_PHONE_REASONS`; son motivos técnicos del reporte):
   - "Pagos realizados mayor que Pagos totales";
   - "Pagos totales inválido (usa un número entero ≥ 1)";
   - "Pagos realizados inválido (usa un número entero ≥ 0)";
   - "Pagos totales y Pagos realizados van juntos";
   - "Saldo inválido (usa un monto ≥ 0)".

## Decisiones con el inventario del Implementador (Arquitecto, 2026-12-10). Corrigen lo anterior donde choca

- **P1:** una fila con las columnas nuevas y sin fecha ni monto → **error de fila**, con el motivo "Pagos totales y Pagos realizados necesitan Fecha de pago y Monto".
- **P2: derivado** (corrige "llaves de un solo uso" del borde 1).
  - `paymentProgressOf(state)` es pura:
    - base del CSV `{ totalPayments, paymentsMade, balance, loadedAt }`;
    - más los ciclos cerrados cubiertos por pagos con `closedAt > loadedAt`;
    - menos las aplicaciones con `at > loadedAt`.
  - Se guarda en la misma `$set` con `revision`.
  - El revert y "validar → rechazar → validar" salen por construcción. El test obligatorio se queda.
- **P3:** el cierre del CSV con la misma fecha **no cuenta**, porque el CSV ya trae su número.
- **P4:** `mutate` puede regresar `{ next, note }`, y `mutateCreditPayment` devuelve el `note` en `SAVED` o `UNCHANGED`. La firma actual queda como atajo, sin variable capturada en el closure.
  - **`keptCoveredPayments` (spec-41) sale del `note`**, no de `UNCHANGED`. Corrige spec-41 sin cambiar lo que cuenta.
- **P5:** **"Pagos totales" del CSV siempre manda** (una reestructura de 8 a 10). Solo se conservan los realizados y el saldo.
- **P6:** con los totales conocidos y **0 restantes**, al cubrir el último pago **no se abre otro ciclo**: un pago que no existe saldría "atrasado" y se le podría mandar un recordatorio falso.
  - Ese crédito no tiene pestaña de fecha y **solo sale en Renovaciones**, sin botón de recordatorio.
  - Sin totales conocidos, se queda como hoy (+7).
- **P7:** el número es el pago que **toca** (realizados + 1): "Pago 6 de 8 · faltan $1,200". **Con 0 restantes:** "Liquidado · 8 de 8" (**corrige el punto 8**). "faltan" es el saldo. Sin saldo en el CSV: "Pago 6 de 8".
- **P8:** el `$lookup` de la racha es por `numeroCredito` **y** `waId` igual al del crédito (`let` + `$match $eq`). Exactamente uno → su racha; si no, `null`. Así H2 no la muestra.
- **Solo las columnas nuevas van con Zod.** Pasar fecha y monto a Zod es una tarea aparte (deuda anotada).
- **Texto del reporte:** pendiente de WD.
- **P6, cómo se representa (aceptada la propuesta del Implementador):**
  - `CreditPayment.settledAt: Date | null`. Al cubrir el último pago, el ciclo pasa al history y el abierto queda como el cubierto, con pendiente 0 y `settledAt = now`;
  - el pipeline le da la pestaña interna `settled`: fuera de today/late/current, sin conteo propio, y solo en Renovaciones;
  - el barrido de la racha filtra `settledAt: null`;
  - el panel no muestra "Recordatorio" en un liquidado;
  - **pago físico o validar un comprobante sobre un liquidado → 409 `CREDITO_LIQUIDADO`**, "Este crédito ya está liquidado." El comprobante sigue pendiente, para descartarlo o atenderlo en persona; no se aplica en silencio;
  - **CSV después:** una fecha más nueva manda (`settledAt = null`); la misma fecha o una anterior → se queda liquidado.
  - **Rechazar el comprobante validado que completó el último pago:** se deja rechazar. El crédito **deja de estar liquidado** (`settledAt = null`), y el pago vuelve a abrirse con su faltante, por la misma transición de deshacer (`removeProofPayment`). Sale de Renovaciones-liquidado y vuelve a su pestaña de fecha. Los derivados (P2) se recalculan solos.
  - **El orden del 409 al validar:** el chequeo va **antes** de guardar el comprobante, y **solo** cuando el estado nuevo es "validado". Se lee el crédito al que se aplicaría con **la misma función de hoy** (el dueño si ya está aplicado; si no, `linkedCreditNumbers` → el primero con cartera), sin copiarla.
    - Si `settledAt` → 409, sin escribir.
    - La carrera queda documentada: si el crédito se liquida entre la lectura y la aplicación, sigue la decisión 6 de spec-18, con log.
    - Rechazar o regresar se permite, y deshacer un validado de un liquidado lo reabre (punto anterior).
    - Si no hay crédito ligado, o el ligado no tiene cartera, sigue como hoy.
  - **Dónde vive el liquidado (corrige "el ciclo pasa al history y el abierto queda como el cubierto"):** al cubrir el último pago, el ciclo **no** pasa al history. Se queda como el abierto, cubierto (pendiente 0), con su efecto de racha (`countCoveredCycle`) y `settledAt = now`.
    - Realizados derivados = base + los cerrados cubiertos después de la carga + 1 si `settledAt`. El saldo no cambia de fórmula: cada aplicación se cuenta una sola vez.
    - Al rechazar el comprobante que lo completó, `removeProofPayment` en esa rama aplica `withStreakUndo` (la regla de spec-33) y `settledAt = null`.
    - Validar de nuevo → liquidado otra vez, con una llave nueva de racha.

## Texto del reporte (2026-12-10)

WD: "1.- no sé". El Arquitecto lo deja en palabras más claras, y WD lo puede cambiar después sin tocar la regla:
> "{N} créditos: el archivo traía menos pagos de los que ya registramos; se dejaron los del sistema" (solo si N > 0)

**OK DE EDICIÓN** tras la foto del Revisor, sobre el árbol actual (d50e49f + spec-40 + spec-41 sin commit).
- **OK DE EDICIÓN spec-42 (2026-12-10)**, con la foto base-spec42. El texto del reporte es del Arquitecto (WD: "no sé"), y WD lo puede cambiar.
- **✅ WD aprobó el texto del reporte (2026-12-10):** "1.- sí, de acuerdo. Mándalo".

## Revisión del IMPL LISTO (Arquitecto, 2026-12-10)

- **Aceptados:**
  1. un CSV con realizados = totales lo deja liquidado, sin +1;
  2. una fila sin las columnas conserva la base;
  4. "Actualizar monto" sobre un liquidado → 409 `CREDITO_LIQUIDADO`;
  5. una aplicación anterior a la carga que se rechaza después no mueve el avance, porque el CSV ya la contaba;
  - el `creditPaymentAmount.mapper` y `firstLinkedPayment` (una sola regla, sin copia).
- **3, otro motivo:** "Saldo" solo, sin el par, da error con su propio motivo, "Saldo necesita Pagos totales y Pagos realizados", no "van juntos".
- **6 se corrige:** si un CSV **sube los totales** de un liquidado (restantes > 0), **deja de estar liquidado** aunque la fecha sea igual o anterior. `settledAt = null`, y se abre el siguiente pago a +7 del último, como hoy. Si no, un liquidado con 4 restantes no saldría en ninguna pestaña y se perdería de la Cartera.
- **Precisiones para Tests:**
  - **"Saldo es independiente" (borde 6) se corrige:** es opcional **junto al par**. Solo → error con su propio motivo.
  - **409 `CREDITO_LIQUIDADO`** también en "Actualizar monto" y en el recordatorio, con el mismo texto.
  - **Con realizados = totales, el CSV lo deja liquidado al cargar:** el pago del CSV queda cubierto (pendiente 0) sin aplicaciones, porque el CSV dice que ya pagó todo.
  - **Un liquidado no es moroso** (`hasLatePayment`, spec-35): no tiene pago vencido.
- **La regla de una fecha nueva sobre un liquidado (Tests encontró una regresión):** **(a) una fecha nueva siempre lo reabre**, porque el CSV dice que hay un pago por cobrar. `settleIfPaidOff` **no lo vuelve a liquidar en la misma carga** por el avance derivado de la base vieja.
  - **Única excepción:** el CSV de esa fila trae **sus propias** columnas con realizados = totales. Ahí manda la decisión 1: el CSV dice que ya pagó todo, y queda liquidado.
- **Corrección de la regla anterior (Arquitecto, con la lectura del Implementador y del Revisor): (B), "0 restantes gana".**
  - Una fecha más nueva **solo reabre** un liquidado si después de la carga **le quedan pagos**: el CSV subió los totales (corrección 6), o el crédito no tiene avance.
  - **Con 0 restantes**, la fecha y el monto del CSV **se ignoran**: el ciclo liquidado no se mueve al history y no se abre ningún pago. Así no hay un pago fantasma, ni un recordatorio falso, ni doble conteo (realizados se queda en 8, no 9). Los demás datos de la fila sí se toman.
  - Una renovación real entra con **otro** `numeroCredito`.
  - **Reemplaza** "una fecha más nueva siempre lo reabre" y la frase de P6 "una fecha más nueva manda (`settledAt = null`)".

## ✅ PASA FINAL (Revisor, 2026-12-10)

- **Rondas:** R1 B1 (un liquidado con más totales desaparecía), Saldo solo y el Pick inline; R2 la regla (B).
- **Resultados:** 4384/4384 en dos corridas, el toolchain en 0 y `npm audit` en 0. No hay dependencias nuevas.
- **Deploy:** el servidor y el panel van juntos, sin migración. Se sube junto con spec-40 y spec-41.
