# spec-21: el número de crédito tiene de 4 a 10 dígitos — APROBADO por WD (2026-12-08)

**Reporte de WD (2026-12-08):** al registrar un Pago físico sale "Revisa los datos e intenta de nuevo". Además: "no son de solo una cantidad de digitos en especifico, algunos pueden tener 4, 5, 6, 7 u hasta 10."

## Causa
- `CREDIT_NUMBER_LENGTH = 6` (`shared/credit.constants.ts:56`) se usa como largo **exacto** en dos lugares:
  1. **La Cartera** (`toPortfolioCreditNumber`, `mappers/portfolio.mapper.ts:54`): un número de crédito que no tiene 6 dígitos → 400. Fallan Pago físico, Actualizar monto y Recordatorio en esos renglones.
  2. **El bot** (`flows/cliente.flow.ts:199`): un cliente que escribe un número de crédito que no tiene 6 dígitos recibe "El número de crédito tiene 6 dígitos" y no puede seguir (datos de pago ni comprobante). **Mismo error, pero ya afecta a clientes.**
- El CSV acepta cualquier largo, así que la Cartera muestra los renglones, pero sus botones fallan.

## Propuesta
- Se reemplaza el largo exacto por un rango: `CREDIT_NUMBER_MIN_LENGTH = 4` y `CREDIT_NUMBER_MAX_LENGTH = 10`, los dos en `shared/limits.constants.ts`. Se borra `CREDIT_NUMBER_LENGTH`.
- Un solo mapper puro decide si el número es válido (solo dígitos, dentro del rango), y lo usan la Cartera y el bot (§6). Que el crédito exista lo sigue decidiendo la búsqueda: en la Cartera, 404.
- **Textos del bot (para aprobación de WD):**
  - el aviso pasa de "El número de crédito tiene 6 dígitos" a **"El número de crédito tiene de 4 a 10 dígitos"**;
  - en `CLIENTE_NO_ACTIVE_CREDIT_TEXT`, "(6 dígitos)" pasa a **"(de 4 a 10 dígitos)"**.
- **Pendiente de revisar en el inventario:** cualquier otro uso del largo, incluidos el CSV y el panel.
- **Pregunta a WD:** ¿hay números de crédito que empiecen en 0? Si el CSV los trae sin el 0 y el cliente lo escribe con 0, no coincidirían.

## Aprobado por WD (2026-12-08)
- **Cita de WD:** "no deberian de haber numeros de creditos que empiecen por 0 de momento. ok".
- Se aprueban el rango 4-10 y los dos textos:
  - "El número de crédito tiene de 4 a 10 dígitos";
  - "(de 4 a 10 dígitos)".
- **Ceros a la izquierda:** no se tratan de forma especial. Hoy no hay números de crédito que empiecen en 0; si un día los hay, se revisa en otra tarea.
- **Prioridad:** urgente, porque ya afecta a clientes en el bot.

## Inventario: decisiones del Arquitecto (2026-12-08)
Se aprueba el inventario: `isValidCreditNumber` en `mappers/credit.mapper.ts` con `CreditNumberInput` en types/credit.types.ts; los 2 textos armados con las constantes de limits; los comentarios corregidos; el panel no cambia.
- **A) El CSV no cambia en esta tarea.** Rechazar números fuera de 4-10 al subir el CSV necesita un texto nuevo y el OK de WD. WD dice que sus números ya son de 4 a 10, así que no bloquea el arreglo urgente. Queda como propuesta para WD.
- **B) Orden numérico, aprobado:** `collation: { locale: "en", numericOrdering: true }` en el aggregate del desempate de nombres (credit.service) y en el de la Cartera (portfolio.service).
  - Con largos distintos, el orden de texto deja de ser el numérico ("999" > "1000"), y el desempate de spec-16 ("el número de crédito más alto") lo necesita.
  - Se corrige el comentario de creditNamePipeline, que decía que todos son de 6 dígitos.
- **cliente.flow.ts:** solo se toca `handleWaitingCreditNumber`. Lint del archivo hoy en 0 (lo corrió el Arquitecto); debe seguir en 0.
- **B corregida (Arquitecto, a hallazgo del Implementador):** se descarta la collation, porque haría que los `$match` y `$lookup` dejaran de usar los índices de `Credit.waId`, `Credit.numeroCredito` y `CreditPayment.dueDay`. **Aprobado: ordenar por largo y luego por texto.**
  - En el pipeline puro va `$addFields numeroCreditoLength: { $strLenCP }` antes del `$sort`: en el desempate de nombres, `numeroCreditoLength: -1, numeroCredito: -1`; en los 3 órdenes de la Cartera, `numeroCreditoLength: 1, numeroCredito: 1`.
  - Equivale al orden numérico porque solo hay dígitos y no hay ceros a la izquierda (WD).
  - `CREDIT_NUMBER_NUMERIC_COLLATION` no existe.
  - El campo calculado no sale en el DTO (§23): se quita en la proyección, o la proyección ya existente no lo incluye.

## ✅ PASA FINAL del Revisor (2026-12-08)
- **Resultados:** 3562/3562 ×3; typecheck, deps y build en 0; el panel sin cambios; el CSV sin cambios.
- **Pruebas de WD:**
  - los botones de la Cartera con créditos de 4 a 10 dígitos;
  - el bot con 4 a 10 dígitos (con 3 u 11 sale el aviso);
  - en la Cartera, el 999 antes del 1000.
- **Propuesta abierta para WD:** que el CSV rechace los números fuera de 4-10.
