# spec-35 — Bloqueo de morosos y sospecha de fraude

**Estado:** aprobado por WD (confirmaciones al final). Se despacha cuando WD haga commit de spec-34.

## Por qué

WD (2026-12-09): "pensaba meter una opción de crédito o qué hacer cuando nos hablan personas y nos damos cuenta que: 1.- ya eran clientes nuestros y nunca nos pagaron, es un moroso buscando estafar. 2.- sospecha de estafa. ¿Qué recomiendas hacer aquí? Tengo uno ahorita que está en estatus visita y ahí nos dimos cuenta de ello."

## Aprobado por WD (2026-12-09)

Respuestas de WD: "1.- mensaje neutro. 2.- me gustan esas dos opciones. 3.- si. 4.- de forma manual".

1. **Botón "Bloquear"** en la ficha del embudo, con dos motivos: **"Cliente moroso"** y **"Sospecha de fraude"**, más una nota interna opcional.
2. **Al bloquear:**
   - la tarjeta pasa a Perdido con ese motivo;
   - si tenía visita o solicitud por confirmar, se cancela y sale de "Por confirmar";
   - se muestra un sello rojo **"🚫 Bloqueado · <motivo>"** en la tarjeta, la ficha y el chat.
3. **Si un bloqueado vuelve a escribir,** el bot no lo avanza en la solicitud y le contesta un **mensaje neutro**. Nunca dice "estafa" ni "moroso".
4. **No se manda a Meta:** ningún evento de conversión sale para un bloqueado. Si hay uno PENDING, se cancela; uno ya enviado no se puede borrar (no hay forma documentada, búsqueda del 2026-12-09).
5. **No entra al borrado de 30 días** (spec-34): se conserva como evidencia.
6. **Detección automática de morosos ("3.- si"):** si alguien escribe desde un número que ya está en la Cartera con pagos atrasados, el sistema lo marca solo como "Cliente moroso" y avisa en el panel.
7. **Desbloqueo manual ("4.- de forma manual"):** un botón "Desbloquear" en la ficha. Lo deja registrado en el historial (quién, cuándo y por qué).

**Fuera de alcance:** los eventos "Aprobado" y "Crédito colocado" a Meta. Son la parte C2 de spec-17, aprobada y en otra tarea.

## Reglas de seguridad del Arquitecto

- **Un moroso sigue pudiendo pagar.** El bloqueo solo frena el **flujo de solicitud de crédito**: cobranza, mandar comprobantes de pago y la atención con asesor siguen funcionando. Un cliente que escribe para pagar no puede recibir "no podemos continuar".
- **Auditoría:** cada bloqueo y desbloqueo guarda quién (del token, nunca del cliente), cuándo, el motivo y la nota (§18, §21).
- **La nota interna no sale en logs**, porque puede traer datos personales. Los logs solo llevan ids y el motivo.
- **Rutas nuevas con `requireAuth`**, y la identidad del actor sale del token (§23).
- **Escritura con whitelist:** solo el motivo y la nota; sin `req.body` crudo.

## Confirmaciones pendientes de WD

1. **El texto del mensaje neutro.** Propuesta: "Por el momento no podemos continuar con tu solicitud. Gracias por tu interés."
2. **Detección automática:** "pagos atrasados" son los que salen en la pestaña "Atrasados" de la Cartera. Propuesta: cuando un número con pagos atrasados **empieza una solicitud nueva**, queda marcado "Cliente moroso" en ese momento. Si solo escribe para pagar, no se le bloquea nada.

## Librerías evaluadas (Arquitecto, 2026-12-09)

- Es lógica de negocio sobre modelos y flujos que ya existen (FunnelLead, Conversation y la Cartera).
- Conclusión: ninguna librería nueva.

## Reglas (recordatorio)

- Types solo en `types/`.
- `*Input` en toda función nueva o tocada; sin `any`, `as` ni `interface`; TSDoc.
- Límites en los archivos de límites; regex en `utils/`.
- Archivo tocado = corregido completo.
- Tests con esperados literales:
  - bloquear → Perdido, motivo, visita cancelada y sin evento a Meta;
  - un bloqueado que escribe → mensaje neutro y no avanza;
  - un moroso que paga → cobranza normal;
  - detección automática;
  - desbloquear → historial;
  - excluido del borrado;
  - 401 sin token.

## Prueba manual de WD

1. Bloquea al prospecto de hoy como "Sospecha de fraude": pasa a Perdido con el sello rojo.
2. Si escribe, recibe el mensaje neutro.
3. Desbloquéalo y vuelve a bloquearlo: queda en el historial.

## Confirmaciones de WD (2026-12-09)

WD: "1.- si, 2.- si".
- **Mensaje neutro:** "Por el momento no podemos continuar con tu solicitud. Gracias por tu interés."
- **La detección automática** actúa cuando un número con pagos atrasados **empieza una solicitud nueva**. Un moroso que escribe para pagar sigue con la cobranza normal.
