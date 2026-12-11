# spec-46 — Monto autorizado y frecuencia al pasar a "Crédito colocado"

**Estado:** aprobado por WD (2026-12-10). Va en cola después del PASA de spec-45, porque toca los mismos archivos del embudo.

WD: "cuando demos un crédito colocado, si me pide el input por cuánto se autorizó, y un selector sencillo que guarde 'semanal' o 'diario', y ya por favor".

## Qué hace
- **Al mover una tarjeta a CREDITO_COLOCADO,** el panel pide dos datos, los dos obligatorios:
  - **"Monto autorizado"**, en pesos, entero mayor que 0. El tope de captura es `PLACED_AMOUNT_MAX = 500000`, en `limits.constants` (servidor) y `lib/limits` (panel). Solo evita errores de dedo.
  - **"Frecuencia de pago"**, un selector: Semanal / Diario. Se guarda `SEMANAL | DIARIO`.
- **Se guardan en el FunnelLead** (`placedAmount`, `placedFrequency`) en la **misma escritura condicional** del movimiento. Sin los dos datos → 400 y no se mueve.
- **La ficha los muestra:** "Autorizado: $X · Semanal" o "· Diario".
- **Nada más:**
  - no toca la Cartera ni Renovaciones;
  - no le manda nada al cliente;
  - si la tarjeta sale de Colocado, los datos se quedan.

## Reglas
- Body `.strict()` con Zod. `placedAmount` y `placedFrequency` solo se aceptan con `to = CREDITO_COLOCADO`; con otra etapa → 400.
- La lista `PLACED_FREQUENCIES` va en `shared/funnel.constants.ts` y el type en `types/funnel.types.ts`.

## Librerías evaluadas
Ninguna.

## Decisiones con los bordes del Revisor (foto base-spec46)
- **Arrastrar la tarjeta a "Crédito colocado" abre el diálogo** con los dos campos, como "Cita agendada" abre "Confirmar cita". Cancelar el diálogo no mueve la tarjeta.
- **Volver a colocar sobrescribe** el monto y la frecuencia, en la misma escritura. Salir de Colocado no los borra.
- ~~El monto con `formatPesos` tal cual~~ **(reemplazado por P3, más abajo)**.
- **Quién lo autorizó:** basta con el actor del movimiento que ya guarda `FunnelStageChange`. Sin otra forma.
- **Etiquetas aprobadas por WD** (mensaje del 2026-12-10, al que WD contestó "ok"): "Monto autorizado", "Frecuencia" con las opciones "Semanal" / "Diario", y en la ficha "Autorizado: $X · Semanal" o "· Diario".
- **`PLACED_AMOUNT_MAX` va en los dos archivos de límites.** Zod lo aplica a lo que entra.
- **Quién más mueve a CREDITO_COLOCADO** (bot, acomodo, carga de clientes): lo dice el inventario. El 400 por faltar los datos es **solo de "Mover a…" del panel**; las otras rutas los dejan en null.

## Decisiones con el inventario del Implementador
- **Nada fuera del panel mueve a CREDITO_COLOCADO** (ni el bot, ni el acomodo, ni el bloqueo, ni los clientes cargados, ni los scripts). La regla vive en `funnelMoveBodySchema`: un segundo `.refine`, con los dos datos presentes si y solo si `to = CREDITO_COLOCADO`. Al fallar → 400 DATOS_INVALIDOS con el texto genérico (P4).
- **La misma escritura condicional:** `toFunnelStageUpdate` recibe `placed` y lo pone en su `$set`.
- **P1:** regresar de Perdido a Colocado **pide los dos datos otra vez**, con la misma regla. El diálogo los trae precargados con los anteriores.
- **P2:** se muestran **solo en la ficha**, como `placed: { amount, frequency } | null` en el detalle (sale a `funnelDetail.mapper`).
- **P3:** "**$15,000**", sin centavos, como lo vio WD. El `PESOS` de `pilotoPanel` sale a una pieza compartida en `client/src/lib/` con la opción de decimales. **El Piloto no cambia** ("$15,000.00").
- **P5:** sin historial del monto. Se guarda en el FunnelLead y quién lo movió queda en `FunnelStageChange`.
- **Etiquetas:** "Monto autorizado", "Frecuencia" (no "Frecuencia de pago"), "Semanal" / "Diario" y "Autorizado: $X · Semanal".

**OK DE EDICIÓN (2026-12-10)**, con la foto base-spec46.
- **P1 corregido: sin precarga (c).** Los campos salen siempre vacíos. La precarga fue idea mía, no de WD, y chocaba con P2: el diálogo se abre desde la tarjeta, que no trae el dato. Vacíos siempre es más simple y se porta igual desde cualquier lugar.
- **Para Tests:** la ficha muestra `placed` siempre que existan los datos, aunque la tarjeta ya haya salido de Colocado. `placed` va solo en la ficha (P2), nunca en `GET /api/funnel`.
- **IMPL LISTO:** sí va el `throw` en `toFunnelStageUpdate` cuando llega CREDITO_COLOCADO sin `placed`, igual que con PERDIDO sin motivo. Así queda consistente, y una ruta futura no puede colocar sin datos en silencio.

## ✅ PASA FINAL (Revisor, 2026-12-10)

- R1: un menor (`readAmountText` reusado) y el `throw`, los dos verificados.
- 4578/4578 en dos corridas y el toolchain en 0.
- Deploy: el servidor y el panel van juntos, sin migración.
