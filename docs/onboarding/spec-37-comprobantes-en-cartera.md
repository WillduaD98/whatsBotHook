# spec-37 — Comprobantes de pago dentro de la Cartera y quitar la pantalla "Comprobantes de pago"

**Estado:** aprobado por WD. OK DE EDICIÓN el 2026-12-10, tras el PASA de spec-36. Se edita encima de spec-35 y spec-36 sin commit (WD hace un solo commit).

## Por qué

WD (2026-12-09): "lo mismo con los comprobantes de pago, en cartera que puedas ver los comprobantes de pago que se han ido acumulando".

WD (2026-12-09), sobre la propuesta del Arquitecto: "me parece bien. la quitamos del menú".

## Aprobado

1. **En cada cliente de la Cartera, un botón "Comprobantes"** que abre todos los comprobantes que ha mandado: fecha, monto, estado (validado, rechazado o por revisar) y la imagen. La imagen se pide con sesión (`AuthedMedia`); nunca es un archivo público.
2. **Revisar desde ahí:** validar con monto o rechazar, igual que hoy en "Comprobantes de pago". Se reusa la misma ruta del servidor y la misma lógica: `usePaymentProofReview`, `PaymentProofStatusSelect` y la aplicación a la cartera de spec-18, incluida la racha automática de spec-33.
3. **Contador en la Cartera:** "N comprobantes por revisar". Al darle clic, se ven solo los clientes que los tienen.
4. **Apartado "Sin crédito ligado"** en la Cartera, para los comprobantes de alguien que no está en la Cartera (número equivocado, foto que no es comprobante). Ahí se pueden revisar y rechazar, para que nada se pierda.
5. **Se quita del menú** "Comprobantes de pago" y se borra su código (`components/PaymentProofsPanel.tsx` y lo que solo use esa pantalla), cuando todo lo que hacía ya esté en la Cartera. El inventario confirma que no queda nada huérfano.

## Reglas

- Reusar `usePaymentProofList` y `usePaymentProofReview` (moverlos si hace falta), sin duplicar la revisión.
- "Por revisar" usa el mismo estado de hoy (`PAYMENT_PROOF_STATUS`).
- La relación comprobante → crédito usa lo que ya existe (`linkedCreditNumbers` y el dueño del comprobante, spec-18). El inventario lo confirma.
- Una sola lectura por página de la Cartera para los conteos, nunca una por cliente.
- `requireAuth` en todo; la PII de las imágenes solo con sesión.
- Types en `types/`, `*Input`, TSDoc. Archivo tocado = corregido completo.
- Tests del servidor con esperados literales; panel con tsc, lint y build.

## Librerías evaluadas (Arquitecto, 2026-12-09)

Nada genérico: es reacomodo de UI sobre lógica que ya existe. Ninguna librería nueva.

## Prueba manual de WD

1. En la Cartera, "Comprobantes" de un cliente muestra sus comprobantes con imagen y estado.
2. Validar uno desde ahí aplica el pago y sube la racha, si fue a tiempo.
3. El contador "N por revisar" filtra a quienes los tienen.
4. Un comprobante de un número que no está en la Cartera sale en "Sin crédito ligado".
5. "Comprobantes de pago" ya no sale en el menú.

## Decisiones del Arquitecto con el inventario del Implementador (2026-12-10)

La revisión, el pago y la racha ya pasan en el servidor al validar (`reviewPaymentProof` → `applyReviewToPortfolio` → `mutateCreditPayment` → racha). **Esa lógica no se toca.**

1. **"Sin crédito ligado" = el comprobante no sale en ninguna fila de la Cartera.** Entran ahí:
   - los que no tienen ningún crédito ligado con cartera;
   - los de un crédito inactivo o liquidado, porque la Cartera solo muestra créditos activos.

   Es lo que aprobó WD ("comprobantes de gente que no está en tu Cartera… para que nada se pierda").
2. **La liga se calcula una sola vez, con la regla que ya existe.** No se copia en el pipeline. Un comprobante cuenta para **un solo** crédito: el que usaría el servidor al aplicarlo (`linkedCreditNumbers` + el dueño, o el primero ligado con cartera). Cómo se arma:
   - se leen los comprobantes pendientes en una sola consulta;
   - se calcula su crédito con las funciones existentes (`linkedCreditNumbers`, `readCreditNamesByWaId`, `findProofOwner` o su equivalente puro). Se aceptan las dos formas del waId (52/521, `waIdVariants`);
   - de ahí salen el conteo por `numeroCredito`, el total de la Cartera y el de "Sin crédito ligado".

   La página de la Cartera recibe el conteo de cada fila por `numeroCredito`. El filtro "solo con pendientes" pasa a `buildPortfolioPipeline` como `numeroCredito $in`. **No se hace un `$lookup` por waId,** porque contaría el comprobante en todos los créditos de esa persona.
3. **Dos contadores:**
   - "N comprobantes por revisar" en la Cartera, de las filas visibles en las 3 pestañas;
   - el número de pendientes en "Sin crédito ligado".
4. **Comprobantes de un cliente:** una ruta (o un parámetro validado con Zod de `GET /api/payment-proofs`) lee los candidatos (`numeroCredito` de ese crédito, o el waId en sus dos formas) y se queda con los que la misma regla del punto 2 liga a ese crédito.
   - El orden: primero los por revisar, después los más nuevos.
   - Lleva `requireAuth`. El crédito se valida en el servidor: nunca se confía en un id del cliente sin revisar que existe.
5. **El monto al validar** sale en un diálogo con el estilo nuevo, como `PortfolioPhysicalDialog`, no en `window.prompt`.
6. **Panel:**
   - las piezas que se reusan se mueven a `components/portfolio/proofs/`;
   - la tabla vieja (`PaymentProofsTable`, con el CSS viejo) se reemplaza por una lista con el estilo nuevo (`tw:`) y se borra;
   - se borran `PaymentProofsPanel`, su fila en `lib/routes.ts` y lo que quede huérfano, como `PAYMENT_PROOF_STATUS_OPTIONS` si nadie lo usa;
   - `lib/paymentProof.ts` pasa de type guards a mano a Zod (`schemas/paymentProof.schema.ts`), porque un archivo tocado se corrige completo.
7. **Deuda:** ningún archivo candidato pasa de 300 líneas de código. Si alguno las pasa al editar, se parte.

**WD aprueba las decisiones (2026-12-10):** "listo, se ven bien los cuatro detalles que decidiste. Apruebo".

## Bordes para Tests (Arquitecto, 2026-12-10)

- **Ruta:** se reusa `GET /api/payment-proofs`, con la misma paginación y el mismo tope de 100 de hoy. Lleva **exactamente uno** de estos dos parámetros, validados con Zod:
  - `numeroCredito`: los comprobantes de ese cliente;
  - `unlinked=true`: el apartado "Sin crédito ligado".

  El filtro por `status` sigue siendo opcional. Sin ninguno de los dos, o con los dos → 400, porque la lista general solo la usaba la pantalla que se quita. Un `numeroCredito` que no existe → 404. `duePayment` se queda en la respuesta. Los esperados de "GET /api/payment-proofs" que hoy no mandan parámetro cambian a propósito: se declaran.
- (a) **Un crédito activo que no sale en la página por la búsqueda o la pestaña** sigue en la Cartera: cuenta en "N por revisar" y no en "Sin crédito ligado". Los dos totales no dependen de la búsqueda.
- (b) **"Por revisar" = solo el estado pendiente** de `PAYMENT_PROOF_STATUS`.
- (c) **Si la regla no puede elegir entre dos créditos ligados,** se usa el primero ligado con cartera, igual que al aplicar.
- (d) **Orden de los comprobantes de un cliente:** primero los pendientes y después los más nuevos.
- **Precisiones (Arquitecto, 2026-12-10):**
  - `unlinked` solo acepta el literal `true`. Cualquier otro valor da 400 por valor inválido, y nunca se lee como "todos".
  - **Se quita el filtro `status`** (corrige lo de "sigue opcional" de arriba). El panel nuevo no lo usa, porque el orden ya pone primero los pendientes, y dejarlo sería un camino muerto. Un `status` en la query → 400, igual que cualquier campo desconocido, si el schema es estricto. Si el schema de la query no es estricto hoy, se ignora; el Implementador confirma cuál de los dos es.

**IMPL LISTO (2026-12-10), decisiones del Arquitecto:**
- **Schema estricto:** `status` o cualquier campo extra → 400. Se acepta.
- **El filtro "solo con pendientes"** filtra items y total; los conteos de pestaña y lo pendiente de atrasados no cambian. Se acepta, porque las pestañas siguen mostrando la Cartera completa.
- **Rendimiento (se corrige):**
  - **Al cargar la Cartera solo se leen los comprobantes PENDIENTES**, que son pocos.
  - Leer **todos** los comprobantes para armar la lista "Sin crédito ligado" se hace **solo al abrir ese apartado**, no en cada carga de la Cartera. Los comprobantes se acumulan para siempre.
  - Si el Implementador ve que esa lectura completa también va a crecer, propone un tope o un campo guardado en una tarea aparte. No se hace ahora.
- **Textos provisionales:** pendientes de WD.
- **Rendimiento verificado (Arquitecto, con grep):** el código ya cumplía y no hubo cambio. Al cargar la Cartera solo corre `readPendingProofCounts` (`proofLink.service.ts:79`), que lee pendientes con `waId` y `numeroCredito`. `PaymentProof.find({})` está solo en `readScopedProofs` para `unlinked=true` (`proofLink.service.ts:110`).
- **Deuda:** esa lectura completa crece con el tiempo. Si "Sin crédito ligado" se vuelve lento, se abre una tarea para guardar la liga o filtrar en la consulta.

## Ronda 1 del Revisor: NO PASA (2026-12-10)

- **B1/B2 (Arquitecto: se extrae):** "esa lógica no se toca" quería decir que **no cambia lo que hace**, no que no se pueda reordenar. Para cumplir la decisión 2 ("una sola vez"):
  - el filtro del dueño queda en una sola función (varios ids → un id es un caso);
  - la regla "el dueño primero, si no el primero ligado con cartera" queda en una función pura (`proofCandidateNumbers` o similar), que usan `proofCreditTarget` y `applyProofReviewSafely`.

  **Condición:** los tests actuales de aplicación (`creditPayment.service`, `paymentProofPortfolio`, `credit.service`, `creditPayment.mapper`) pasan **sin cambiar ningún esperado**. Esa es la prueba de que no cambió el comportamiento.
- **B3:** se borra `DuePaymentDto` del panel.
- **Deuda:** el 404 escrito a mano en `paymentProof.controller` sigue el patrón del archivo. Se anota como deuda de §9 (debería ser un `DomainError`), salvo que el Implementador lo pueda pasar a `DomainError` sin cambiar respuestas.
- **El 404 (Arquitecto, corrige lo anterior):** se pasa a `DomainError`, que es lo que pide §9, con code `CREDITO_NO_ENCONTRADO` y el mensaje "Crédito no encontrado". El mensaje se suma a la tabla de textos para WD. Tests fija el status y el code, y el mensaje cuando WD lo apruebe.

## ✅ PASA del Revisor (ronda 2, 2026-12-10), código

- **Toolchain:** 4196 tests; servidor y panel en 0. No se instaló nada.
- **Deploy:** servidor y panel juntos, sin migración.
- **Deuda:**
  - `proofOwnerFilter` tiene dos ramas: igualdad con un id y `$in` con varios;
  - "Sin crédito ligado" lee toda la historia de comprobantes al abrirse.
- **Pendiente de WD:** los textos provisionales y "Crédito no encontrado". Si cambia alguno, hay una ronda corta.

## ✅ Textos aprobados por WD (2026-12-10)

WD: "acepto los textos, implementémoslo". Los provisionales quedan como definitivos: "N comprobantes por revisar", "Sin crédito ligado (N)", "Comprobantes · {nombre}", "Comprobantes sin crédito ligado", "Monto con que se valida", "Validar", "Marcar pendiente/validado/rechazado", "Cargar más (x de y)" y "Crédito no encontrado".

## ✅ PASA FINAL (Revisor, 2026-12-10), con los textos aprobados por WD y el 404 fijado literal
