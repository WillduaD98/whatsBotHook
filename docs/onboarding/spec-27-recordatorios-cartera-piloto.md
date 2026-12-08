# spec-27: recordatorios de la Cartera con las plantillas del piloto — APROBADO por WD (2026-12-08)

## Decisiones de WD (citas)
- "para todos los recordatorios usamos los de piloto, los de -2 dias y -1 dia y el dia del pago."
- "1, no se mandan hasta que falten 2 dias. 2.- para pagos atrasados se manejan los que tenemos ahorita unicamente. 3.- se pregunta o sea visa que no tiene racha, no se puede mandar hasta que se le pongan los datos y le dice que datos faltan de ese cliente"

## Regla (por días respecto de la fecha de pago, en hora de México, como hoy en `reminderKindFor`)
| Días | Qué hace el botón "Recordatorio" |
|---|---|
| Faltan más de 2 | **No se manda.** El botón queda deshabilitado con el aviso "Aún no toca: se puede mandar desde 2 días antes". El servidor también lo rechaza (409), por si se llama directo. |
| Faltan 2 | `faltan_dos_dias_pago_racha` |
| Falta 1 | `streak_alert` |
| Día de pago | `due_date_action` |
| 1 o más de atraso | **Sin cambio:** los genéricos actuales (atraso, atraso2, atrasolargo). |

- **Datos de la plantilla:** salen de la Cartera, sin que el operador escriba nada. El monto es `amountDueOf`; la fecha, `formatSpanishDay` del `dueDay`; el nombre, de Credit; la racha, de ClienteCredito.
- **Se reutiliza** `buildPilotoTemplate` y el envío de `sendPilotoTemplateToClient` (Meta + historial del chat). No se duplica (§6).
- **Faltan datos del piloto:** el cliente no tiene ClienteCredito (sin racha, nivel ni límite). No se manda; el panel muestra qué falta, por ejemplo: "No se puede mandar: a este cliente le falta racha, nivel y límite. Cárgalos en el CSV de Créditos". Es el mismo caso que hoy `CLIENTE_NO_EN_PILOTO`, con el texto que nombra los datos.
- **Beneficio de la plantilla de −2 días (WD). Cita:** "A.- que de a elegir las 2 opciones. Diferentes plazos en tu proximo credito o un monto mas alto para tu proximo credito."
  - **Cuando toca la de −2**, el panel pide elegir entre 2 opciones fijas antes de mandar (dos botones o un selector; nada de texto libre):
    1. `diferentes plazos en tu próximo crédito`
    2. `un monto más alto para tu próximo crédito`
  - Las 2 opciones van como constante en `shared/` (servidor) y su espejo en `client/src/lib/`.
  - El servidor acepta **solo** esas 2 (Zod enum) y rechaza cualquier otro texto con 400.
  - Como queda en minúscula, el texto entra bien en "puedes desbloquear: *{beneficio}* 🎁".
  - Para −1 y el día de pago no se pide nada.

## Diseño técnico (para el inventario)
- **Server:**
  - `sendPortfolioReminder` decide entre piloto y genérico con una función pura nueva junto a `reminderKindFor` (mapper de portfolio). Devuelve:
    - "aún no toca" si faltan más de 2 días;
    - la plantilla del piloto para −2, −1 y 0;
    - el genérico de atraso si ya pasó la fecha.
  - El límite de 2 días va en `limits.constants`.
  - "Aún no toca" → `PortfolioError` 409, con texto seguro.
  - Faltan datos del piloto → error 409, con el texto que nombra los datos que faltan.
  - El body del recordatorio (`portfolioReminderBodySchema`) suma `benefit` opcional, como enum de las 2 opciones. Es obligatorio cuando toca −2 y se ignora en los demás.
  - El envío reutiliza el armado y el envío del piloto. Si hace falta, se extrae de `sendPilotoTemplateToClient` una función que reciba los datos ya resueltos, sin duplicar.
- **Panel (PortfolioPanel):**
  - el botón "Recordatorio" se deshabilita con el aviso si faltan más de 2 días;
  - en −2 pide elegir el beneficio;
  - muestra el error del servidor tal cual (faltan datos).
  - El cálculo de "faltan N días" ya viene del servidor en el DTO de la Cartera, o se agrega ahí. No se recalcula la fecha en el panel.
- Los genéricos de "antes" y "hoy" quedan sin uso desde la Cartera. **No se borran en esta tarea:** se anotan como deuda.
- **Verificación en navegador:** un cliente a −3 (botón deshabilitado), −2 (elige el beneficio), −1, día 0, atrasado y uno sin ClienteCredito.

## Inventario del Implementador: aprobado (Arquitecto, 2026-12-08)
- **Funciones y reutilización:**
  - `portfolioReminderPlanFor` es una unión discriminada NOT_YET / PILOTO / GENERIC;
  - la tabla de días → plantilla va en shared y `PORTFOLIO_PILOTO_REMINDER_DAYS_BEFORE = 2` en limits;
  - se extrae `sendPilotoTemplateWithClient` (reutilizado por el piloto y la Cartera);
  - el DTO `reminder` pasa a ser una unión con `needsBenefit`;
  - el panel usa PortfolioBenefitChoice con 2 opciones fijas.
- **Decisiones:**
  1. **Monto en 0:** un 409 nuevo, `SIN_MONTO_POR_COBRAR`: "Este pago ya no tiene monto por cobrar; revisa la Cartera". Se revisa antes de armar la plantilla, para que nunca salga el "Escribe el monto" del piloto.
  2. **`FALTA_BENEFICIO_RECORDATORIO`** (400) sí: "Elige el beneficio de la plantilla de 2 días antes". Nunca sale el "Escribe el beneficio" del piloto.
- **IMPL LISTO (2026-12-08).** Detalles de diseño aceptados por el Arquitecto:
  1. Las plantillas por día van en un arreglo por posición (0, 1 y 2 días antes), en shared.
  2. "Aún no toca…" va como etiqueta del renglón y como title del botón, no repetido junto al botón.
- 13 tests del comportamiento viejo cambian a propósito, con fuente en la tabla de este spec. Los ajusta Tests.
- **Textos del panel aprobados por WD (2026-12-08). Cita:** "si, apruebo los textos".
  - Etiquetas del renglón: "Aún no toca: se puede mandar desde 2 días antes", "no rompas tu racha (2 días antes)", "aviso de mañana con su racha" y "aviso de hoy con su racha".
  - Las 3 frases del diálogo ("Se le enviará por WhatsApp …").
  - Los errores SIN_DATOS_PILOTO, SIN_MONTO_POR_COBRAR y FALTA_BENEFICIO_RECORDATORIO, tal como están en el código.

## ✅ PASA FINAL del Revisor (2026-12-08)
- 3796/3796 ×3; typecheck, deps y build en 0; panel con tsc, lint y build en 0.
- **WD hace las pruebas manuales:** −3 o antes apagado, −2 con elección de beneficio, −1, día 0, atrasado y un cliente sin datos del piloto.
- **Deuda:** las plantillas genéricas "antes" y "hoy" ya no se usan desde la Cartera.
