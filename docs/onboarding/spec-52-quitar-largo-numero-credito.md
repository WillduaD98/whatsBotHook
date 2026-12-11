# spec-52: El bot ya no dice cuántos dígitos tiene un número de crédito

**Estado:** APROBADO por WD (2026-12-11). Se despacha.
- WD: "si, apruebo" (que el largo equivocado cuente como intento, más el texto nuevo).
- WD (2026-12-11): "por alguna razon el chat manda en algun momento esto: El número de crédito tiene de 4 a 10 dígitos, eso es una filtracion, hay que quitarlo".
- **Condición: no se instala nada.**

## Hoy (viene de spec-21)
1. Si el cliente escribe algo que no tiene de 4 a 10 dígitos, el bot contesta "El número de crédito tiene de 4 a 10 dígitos" (`CREDIT_NUMBER_LENGTH_TEXT`, `cliente.flow.ts:201`). Ese intento **no** cuenta.
2. El aviso de "sin crédito ligado" (`CLIENTE_NO_ACTIVE_CREDIT_TEXT`) dice "escribe tu número de crédito (de 4 a 10 dígitos)".
- **Riesgo:** le dice a un extraño qué forma tienen los números de crédito. Además, como esos intentos no cuentan, alguien puede probar formatos sin límite.

## Propuesta
1. Un número con el largo equivocado se trata **igual que uno que no existe**:
   - mismo mensaje ("No encontramos ese número…", `buildNotFoundMessage`);
   - **sí cuenta** como uno de los 3 intentos de 24 h.
   - Un texto vacío se sigue volviendo a pedir sin contar.
2. `CREDIT_NUMBER_LENGTH_TEXT` desaparece.
3. Texto nuevo de "sin crédito ligado", sin el largo: "No encontramos un crédito ligado a este número de WhatsApp. Si ya eres cliente, toca Datos para pagar o Ya pagué y escribe tu número de crédito. Si no eres cliente, toca Menú principal." **APROBADO.**
   - Los nombres de los botones salen de las constantes, como hoy.
- El largo de 4 a 10 dígitos se sigue revisando por dentro. La Cartera, el CSV y el panel no cambian.
- **Cambio de esperado declarado:** los tests de spec-21 que fijan el aviso del largo y "no cuenta como intento" cambian.

## Decisiones del Arquitecto sobre el inventario (2026-12-11)
- Se acepta el inventario. El largo equivocado comparte la rama de "no existe" (`registerFailedAttempt`). La revisión del tope va primero, así que un número mal formado no consulta la base.
- **Q1:** un texto **sin ningún dígito** ("hola", "¿cuál es?") se trata como vacío: se vuelve a pedir el número sin contar. No es "un número con largo equivocado" y no revela nada. Así un cliente que pregunta no se queda bloqueado. Se le informa a WD.
- **Q2:** el texto de "sin crédito ligado" va **sin asteriscos**, con los títulos de los botones tal como hoy. Los asteriscos del spec eran solo de presentación.
- **Tests (a):** los títulos de los botones llevan su emoji, tal como están en las constantes. Así es "como hoy".
- **Tests (b):** si ya se alcanzó el tope y el texto no trae dígitos, se vuelve a pedir el número, como hoy. Es casi imposible que pase: al llegar al tope el cliente regresa al menú, y el botón le manda el mensaje del tope sin pedir el número. Se queda así y se fija en un test.

## PASA FINAL (Revisor, 2026-12-11)
- Una sola ronda, sin hallazgos. 4689/4689 en 3 corridas seguidas con exit 0. Sin instalar nada.
- **Deploy:** solo el servidor, sin migración.
