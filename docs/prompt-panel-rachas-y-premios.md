# Prompt para el Arquitecto: panel de rachas, niveles y premios

> Copia todo lo que está debajo de la línea y pégaselo al Arquitecto/Planeador de whatsBotHook.

---

Eres el Arquitecto de whatsBotHook. Lee `CLAUDE.md` completo antes de proponer nada. Tu salida es **inventario → decisiones → preguntas → serie de specs** en `docs/onboarding/` (a partir de `spec-63`). **No escribas código de producción** hasta que WD apruebe cada spec.

## Objetivo

Que WD administre **desde el panel 🔥 Piloto, sin deploy**, todo el programa de rachas y niveles: niveles, hitos de racha, premios, reglas del comodín, stickers e imágenes, y los textos libres del bot. Parte ya existe (catálogo de niveles con imagen, spec-55). Hay que complementarlo, no rehacerlo.

## Decisiones ya tomadas por WD (no se reabren)

1. **El producto no cambia.** Tasa flat de 2.5% semanal y plazos de 4, 8, 12 y 16 semanas para todos. Ningún nivel ni premio toca la tasa ni crea plazos.
2. **Cero dinero.** No hay saldo a favor, descuentos ni bonificaciones. Lo único que se perdona es el día de atraso que cubre un comodín.
3. **Dos contadores separados:**
   - **Racha:** +1 por cada pago completo a tiempo (pagar antes cuenta igual). Se cae si paga 1 día hábil tarde sin comodín, o 2 o más días tarde. Da **cofres**: comodín, insignia (sticker) o diploma (imagen).
   - **Nivel:** +1 por cada renovación (como ya lo hace `moveProfileToNewCredit`). Nunca baja. Da **acceso y estatus**, no dinero.
4. **Comodín.** Si el pago llega 1 día hábil tarde y el cliente tiene comodín, se gasta solo y la racha sigue (hoy esa tolerancia de `STREAK_MAX_LATE_BUSINESS_DAYS = 1` se regala a todos; pasa a ser el comodín). Se gana en el pago 4 y luego cada 12 pagos. El tope que puede guardar depende de su nivel. No aplica a pagos parciales ni si ya hay otro pago atrasado.
5. **Colección.** Cada insignia y cada diploma se gana una sola vez, según su mejor racha (`rachaMaxima`). Los comodines sí se vuelven a ganar después de un reinicio.
6. **WhatsApp first.** No hay app: todo premio cabe en un mensaje.
   - Fuera de la ventana de 24 h solo se mandan plantillas aprobadas por Meta.
   - Los stickers e imágenes sueltas van dentro de la ventana: al validar el comprobante, o cuando el cliente toca "Ver mi racha".
   - Los textos de las plantillas viven en Meta y **no** se editan desde el panel.
7. **Mismo backend.** Todo vive en whatsBotHook como un dominio bien delimitado. Las reglas son puras en `mappers/` y no importan nada de envío a Meta, Express ni Mongoose. Si conviene, se vigila con dependency-cruiser, como onboarding.
8. **§21: ninguna decisión de crédito es automática.** Los plazos que "abre" un nivel y la cuota probada son **guía para el equipo** y se muestran en la Cartera o en la cita. El sistema solo aplica solo lo que no es crédito: comodines, insignias, diplomas y mensajes.

## Lo que ya existe (inventaríalo y confírmalo con archivo y línea)

- **Catálogo de niveles:**
  - `models/LoyaltyLevel.ts` (número, nombre y `reward`, que es una nota libre).
  - Imagen por nivel en disco (`LOYALTY_LEVEL_IMAGE_SUBDIR`).
  - Rutas `/piloto/niveles` en `routes/api/piloto.routes.ts`.
  - Panel: `client/src/components/piloto/LevelsSection.tsx`, `LevelRow.tsx`, `LevelForm.tsx` y `useLoyaltyLevels.ts`.
  - Siembra en `LOYALTY_LEVEL_SEED`.
- **Motor de racha (spec-33):**
  - `mappers/creditStreak.mapper.ts` (`coverChangeOf`, reinicio automático al 3er día hábil).
  - `services/creditStreak.service.ts` (efectos con clave, escritura atómica).
  - Perfil `models/ClienteCredito.ts` (`racha`, `nivel`, `renovaciones`, `plazos`, `limite`).
- **Textos fijos en código que deben salir de la configuración:**
  - `mappers/rachaMensajes.mapper.ts`: los 3 mensajes de "¿Para qué sirve mi racha?".
  - `buildValidatedMessage` en `mappers/paymentProof.mapper.ts`: el mensaje de pago validado.
  - `PILOTO_REMINDER_BENEFITS` en `shared/portfolio.constants.ts`. La opción "un monto más alto" **se elimina**. El beneficio del día −2 lo calcula el sistema con el próximo hito.
- **Plantillas:** `shared/pilotoTemplates.constants.ts` y el barrido de recordatorios de spec-50.
- **Envíos posibles hoy** (`services/whatsappMessage.service.ts`): texto, botones, listas y plantillas con imagen. **No** se pueden mandar una imagen, un sticker ni un documento sueltos.
- **Inconsistencia de textos:** el gancho dice "al tercer crédito subes de nivel", la explicación de la racha dice "3 créditos desbloquean plazos" y la siembra dice que el nivel 2 desbloquea plazos. Tiene que quedar una sola fuente.

## Qué debe poder administrar WD en el panel

1. **Niveles** (se extiende lo que existe):
   - Nombre e imagen (ya existen).
   - **Beneficios estructurados** en lugar de la nota libre. Cada beneficio lleva el texto que ve el cliente y su tipo:
     - *automático*, que aplica el sistema; por ahora, el tope de comodines guardados;
     - *guía para el equipo*, que solo se muestra; por ejemplo, plazos sugeridos de 4/8/12/16, renovación exprés o calcomanía.
   - Plazos sugeridos: solo un subconjunto de `PLAZOS_SEMANAS`.
   - Tope de comodines que guarda en ese nivel.
   - Texto de "subiste de nivel".
2. **Hitos de racha** (nuevo). Una tabla editable con:
   - número de pago;
   - nombre;
   - tipo de premio: comodín, insignia (sticker), diploma (imagen) o solo mensaje;
   - texto del mensaje;
   - sticker o imagen ligada;
   - activo o inactivo.

   Se pueden agregar, editar y desactivar. Dos hitos no pueden tener el mismo número de pago.
3. **Reglas del comodín** (nuevo):
   - en qué pago se gana el primero;
   - cada cuántos pagos se gana otro;
   - encendido o apagado global.

   La ventana de 1 día hábil sigue siendo un límite en `limits.constants.ts`. Propón si debe ser editable y por qué.
4. **Biblioteca de medios** (nuevo):
   - stickers WebP de 512 × 512 (estático de hasta 100 KB, animado de hasta 500 KB);
   - fondos de diploma;
   - imágenes de nivel (ya existen).

   Valida formato y tamaño en el servidor (Zod en la frontera). Los topes van en `server/src/shared/limits.constants.ts` y en `client/src/lib/limits.ts`. Revisa cómo quedó el disco permanente de spec-61 y si el aviso del panel "las imágenes se borran en cada actualización" sigue siendo cierto.
5. **Textos libres del bot** (los que van dentro de la ventana): pago validado, "¿Para qué sirve mi racha?" y la respuesta al comando "racha".
   - Usan variables con nombre (`{nombre}`, `{racha}`, `{faltan}`, `{proximoPremio}`, `{nivel}`, `{comodines}`).
   - El servidor rechaza variables desconocidas.
   - Respetan los límites de WhatsApp: texto de hasta 4096 caracteres, botones de hasta 20.
6. **Vista previa:** cómo se ve cada mensaje en WhatsApp con un cliente de ejemplo, antes de guardar.
7. **Plantillas de Meta (solo lectura):** cuáles usa el programa y qué variables manda cada una, para que WD sepa qué dar de alta en WhatsApp Manager.
8. **Ficha del cliente** (lectura en Cartera o en el perfil): racha, mejor racha, comodines, insignias y diplomas ganados, nivel y beneficios guía de su nivel.

## Valores con los que arranca (siembra, solo si está vacío)

**Niveles:**

| # | Nombre | Plazos sugeridos | Comodines | Beneficios |
|---|---|---|---|---|
| 1 | Arranque | 4, 8 | 1 | Ver su racha y abrir cofres desde el pago 1 |
| 2 | Constante | 4, 8, 12 | 1 | Renovación exprés: cita al día siguiente, sin volver a entregar papeles (guía) |
| 3 | Confianza | 4, 8, 12, 16 | 1 | Calcomanía "Negocio puntual TandaYa" (guía); desembolso prioritario (guía) |
| 4 | Socio | 4, 8, 12, 16 | 2 | Elige su día de pago (guía) |
| 5 | Mayorista | 4, 8, 12, 16 | 2 | Botón "Invitar a un negocio"; insignia "Padrino" cuando su invitado liquida su primer crédito |
| 6 | Embajador | 4, 8, 12, 16 | 3 | Asesor directo sin fila (guía); su nivel en el saludo del bot |
| 7 | Leyenda | 4, 8, 12, 16 | 3 | Placa "Leyenda TandaYa" (guía) |

**Hitos de racha:**

| Pago | Premio |
|---|---|
| 1 | Mensaje "Primera flama" |
| 2 | Mensaje "Constancia" |
| 4 | Comodín |
| 8 | Insignia "2 meses sin fallar" |
| 12 | Insignia "En llamas" |
| 16 | Comodín + insignia "4 meses" |
| 20 | Insignia "Imparable" |
| 26 | Diploma "Medio año puntual" |
| 39 | Insignia "9 meses" |
| 52 | Diploma "Un año puntual" |
| 78 | Insignia "Año y medio" |
| 104 | Diploma "Dos años" |

**Comodín:** el primero en el pago 4 y luego cada 12 pagos (16, 28, 40…).

## Bordes que el spec debe resolver

- **Editar o desactivar un hito que algunos clientes ya ganaron:** nunca se les quita. Los cambios aplican hacia adelante.
- **Mover el número de pago de un hito:** quien ya lo pasó no lo vuelve a ganar ni lo pierde.
- **Borrar un nivel con clientes:** no se permite (igual que spec-55).
- **Bitácora de cambios** del panel con el actor sacado de la sesión del servidor, nunca del cliente (ver `ChangeActorSchema`).
- **Una sola fuente:** el motor, los mensajes y el panel leen la misma configuración. Nada de copias en constantes.
- **Si falta un sticker o una imagen, el mensaje sale sin ella.** El programa nunca se detiene por un medio faltante.
- **Caché:** si la configuración se cachea, que un cambio en el panel se vea en el siguiente mensaje.

## Cómo partirlo

- **Pasos chicos.** Una idea por paso, unas 60 líneas de producción y no más de 3 archivos. Propón el orden.
- **Orden sugerido:**
  1. Configuración en BD con su siembra (hitos y comodín) y lectura tipada.
  2. Panel de hitos y comodín.
  3. Biblioteca de medios.
  4. Beneficios estructurados de nivel.
  5. Textos libres configurables con vista previa.
  6. Ficha del cliente.

  Las piezas del motor (gastar el comodín con un efecto nuevo tipo `FREEZE`, `rachaMaxima`, detectar el cruce de hitos, enviar media suelta, generar el diploma) van en specs aparte, ligadas a esta configuración.
- **Tests:** las funciones puras (validar la configuración, resolver el próximo hito, el tope de comodines) llevan tests. El esperado sale de la regla de negocio de este prompt, nunca de correr el código.
- **Reglas del repo:** types en `server/src/types/`, entradas `*Input`, nada de `any`/`as`/`interface`, regex solo en `utils/`, Zod en la frontera, límites en el archivo de límites, y `tsc`, lint y `deps:check` limpios.

## Entrega

1. **Inventario de solo lectura** con archivo y línea de cada pieza que ya existe.
2. **Decisiones que propones**, con su porqué.
3. **Una sola pregunta a la vez** para lo que falte decidir.
4. **La serie de specs** para que WD la apruebe.

No codifiques sin orden explícita de WD.
