# spec-55: niveles administrables y gancho de renovación automático

**Estado:** APROBADO por WD (2026-12-14). E1 a inventario; el estado extra de la cita se define antes de E3.

## Lo que pidió WD (2026-12-14)

- WD: "que columnas nuevas quedamos para subir para que recuerde los recordatorios automaticos de renovaciones? … si un clinete esta a punto se terminar que sepa para mandarle la plantilla de piloto con la imagen correspondiente, me gustaria que dependiera del nivel que trae (por que en el csv todos empiezan con nivel 1) conforme haga una renovacion sube de nivel, al nivel 3 desbloquea algo nuevo, la imagen recuerda es un gancho tipo gamificacion".
- WD: "1.- con 1 pago restante, o que consideras mejor?, 2.- se sube de nivel por cada renovacion, a llegar a nivel 3 se obtiene la recompensa (al tercer credito), el tope de nivel no existe de momento. 3.- una por cada nivel. 4.- Segundo nivel desbloquea plazos, tercer nivel desbloquea un aumento pequeno de monto. etc, podemos ir inventando nuevas recompensas, algun congelador de racha, no se, ir disenandolo, investiga el estandar y lo que realmente sirva par que se motiven."
- WD: "Quiero un panel donde pueda administrarlo ahi directamente, esto para e vitar tener que hacer deploy cada que querramos anadir, quitar una racha, un nivel, etc. 1.- eso ya lo habiamos visto, no ? que si llega en su ultimo pago o con los pagos que ha hecho ya paga la cuota que debe o esta proximo, que sepa para ofrecerle renovacion automatica. 2.- las reglas las decido yo pero los recordatorios son automaticos, me explico?. 3.- la plantilla ya dice algo similar, dejemoslo como esta, igual la foto ayuda a dar a entender ya que es un cofre apunto de abrirse, cada nivel con un % lleno mas cercano. 4.- niveles sin tope me gustarian desde el panel de un inicio. 5.- lo dejamos al final de meter toda esta estructura y luego vemos como lo metemos".

## Lo que ya existe (no se rehace)

- spec-42: las columnas del CSV "Pagos totales", "Pagos realizados" y "Saldo"; el conteo automático de cada pago cubierto; la pestaña "Renovaciones" (`RENEWAL_REMAINING_PAYMENTS = 2`).
- ClienteCredito: `nivel` (hoy solo 1–4, `NIVELES_CONFIANZA`), `renovaciones`, `racha`, `limite` y `plazos`.
- La plantilla `prox_credito_gancho` (nombre, racha, nivel y límite), que hoy se manda a mano con **una sola** imagen (`ganchoImagen.service`, en el disco de Render).
- spec-50: el calendario único, el barrido cada 5 min, la bitácora de envíos, el tope de 3 por hora y el reporte "Recordatorios no enviados".

## Propuesta

1. **Catálogo de niveles en el panel, sin tope:** número, nombre, imagen (el cofre más lleno en cada nivel) y "recompensa" (texto libre, para el equipo). Se agrega, edita y quita sin deploy.
   - Un nivel que tienen clientes no se borra; solo se edita.
   - Si un nivel no tiene imagen, se usa la del nivel más alto anterior que sí tenga.
   - `nivel` deja de estar limitado a 1–4: cualquier entero ≥ 1. El CSV acepta cualquier nivel ≥ 1.
2. **Gancho automático:** se manda una sola vez por crédito, a las 9:00 del día hábil, cuando el crédito llega a su último pago: le queda 1 pago, o el saldo ya es igual o menor que una cuota.
   - No se manda si tiene pagos atrasados o está bloqueado.
   - Usa la misma bitácora, el mismo tope y el mismo reporte de no enviados de spec-50.
   - La imagen es la de su nivel. El texto de la plantilla no cambia (WD: "dejemoslo como esta").
3. **Subida de nivel automática en cada renovación.** La recompensa la aplica el equipo: el sistema la muestra en la Cartera, por ejemplo "Nivel 3 · recompensa: aumento de monto". WD: "las reglas las decido yo pero los recordatorios son automaticos". CLAUDE.md §21: ninguna decisión de crédito es automática.
4. **El congelador de racha va al final, en otra tarea.** WD: "lo dejamos al final".

## Investigación (resumen para WD)

- Escalera de crédito: es lo que más evidencia tiene contra el impago (Giné y otros; Management Science).
- Recordatorios: igual de efectivos que los premios en dinero (Cadena y Schoar; Brusa, Luo y Fang).
- Rifas: sin efecto en un estudio aleatorio (IPA). No se recomiendan.
- Quitar un premio prometido baja los pagos a tiempo (UC Davis): solo se prometen recompensas que se puedan sostener.

## Respuestas de WD (2026-12-14)

- WD: "1.- tenemos un apartado de 'agendar renovacion' pues con la agendada le ponemos en un estado de 'renovacion' si? o algo asi, 'acepto?' 'se renovo'? y cuando se pase a renovacion de forma manual se le cuenta nueva renovacion. 2.- no, de momento lo dejamos asi. 3.- cuando le queda 1 pago o su saldo ya es igual o menor a una cuota."
- **P1 → la renovación se marca a mano en la cita de renovación** (`RenovacionCita`, hoy `pendiente_confirmacion` | `pendiente_fecha`).
  - Propuesta de estados nuevos: **"Renovado"** (cuenta +1 renovación y +1 nivel en el perfil del cliente, `ClienteCredito`, que es uno por teléfono) y **"No renovó"** (cierra sin contar).
  - Regresar una cita de "Renovado" a otro estado deshace el +1, con el patrón de efectos de un solo uso de la racha (spec-33), para no contar doble.
  - **El CSV ya no baja el nivel:** la columna "nivel" solo se usa al crear el perfil. Un nivel que ya sube el sistema no lo regresa a 1 una carga nueva (como "sin retroceso" de spec-41).
- **P2 → las imágenes se quedan en el disco de Render.** Riesgo aceptado por WD: se borran en cada deploy y hay que volver a subirlas. Mientras falte la imagen de un nivel (y de los anteriores), el gancho no sale y aparece en "Recordatorios no enviados" con el motivo "falta la imagen del nivel".
- **P3 → "último pago":** le queda 1 pago, o su saldo ya es igual o menor a una cuota.

## Preguntas abiertas para WD (ya respondidas arriba)

- **P1: cómo se reconoce una renovación.** El crédito nuevo llega por CSV con otro número de crédito. Propuesta: si llega con el mismo teléfono que un crédito ya liquidado, cuenta como renovación y sube un nivel.
- **P2: dónde guardar las imágenes.** Hoy la imagen del gancho vive en el disco de Render, que se borra en cada deploy (estado-actual, 2026-12-04). Propuesta: guardarlas en la base de datos; son pocas y chicas, y no hace falta instalar nada.
- **P3: cuándo cuenta como "último pago".** Le queda 1 pago, o el saldo ya es igual o menor que una cuota; lo que pase primero.

## Entregas (después de la aprobación; cada una con foto, inventario y PASA)

- E1: catálogo de niveles con imágenes en el panel, y `nivel` sin tope.
- E2: gancho automático en el barrido.
- E3: renovación → subir nivel, y la recompensa en la Cartera.

## Aprobación de WD (2026-12-14)

- WD: "1.- me parece bien, 2.- ok, 3.- si, hayq ue meter de pendientes de confirmar renovacion o algo asi como un estado deferente, para poder llevar el control".
- Quedan aprobados los estados "Renovado" (+1) y "No renovó", el deshacer, que el CSV no baje el nivel, las imágenes en disco con el motivo "falta la imagen del nivel", y la regla del último pago.
- **Pendiente antes de E3:** un estado extra de control, entre la cita y "Renovado", que no cuenta. Se propone a WD "Por confirmar renovación" (el cliente aceptó, falta cerrar el crédito nuevo).

## E1: catálogo de niveles en el panel (a inventario, 2026-12-14)

- Colección de niveles: número (entero ≥ 1, único), nombre, recompensa (texto libre para el equipo) e imagen (JPG/PNG en disco, junto a la del gancho; mismo tope de bytes, `MAX_HOOK_IMAGE_SIZE_BYTES`, que ya está en limits).
- Rutas con requireAuth; las escrituras además con panelClicksLimit; Zod strict.
  - Alta y edición de nivel.
  - Subir o cambiar la imagen.
  - Borrar un nivel: si algún perfil lo tiene, 409.
- `nivel` sin tope: se quita el enum 1–4 (`NIVELES_CONFIANZA`) del modelo y del CSV; se acepta cualquier entero ≥ 1.
- La imagen que corresponde a un nivel: la suya, o la del nivel más alto anterior que tenga imagen; si ninguno tiene, `null`. Va como función pura, con tests.
- Textos nuevos del panel: el inventario los propone y van a WD antes del OK DE EDICIÓN.
- Fuera de E1: el envío automático (E2); los estados de la cita y el CSV que no baja el nivel (E3).
- **Bordes de E1 (Arquitecto, 2026-12-14):**
  1. Si ni ese nivel ni uno anterior tiene imagen → `null`. En E1 no se manda nada; en E2 ese `null` es el motivo "falta la imagen del nivel".
  2. CSV: un nivel 0, negativo, con decimales o texto rechaza la fila con su motivo, como hoy. El texto propuesto, "nivel debe ser un entero mayor o igual a 1", va a WD con los del inventario.
  3. El **número** de un nivel es su identidad y no se edita: solo se editan el nombre, la recompensa y la imagen. Para cambiar el número se crea otro nivel. Así un perfil nunca queda apuntando a un nivel que cambió de número.
  4. Un perfil con un nivel que no está en el catálogo es válido (sin tope). Su imagen sale por la regla del nivel anterior.
- **Inventario de E1, decisiones del Arquitecto (2026-12-14):**
  - Modelo `LoyaltyLevel` (colección `loyaltylevels`): `number` (único, entero ≥ 1), `name`, `reward`. La imagen no se guarda en BD: su presencia se lee del disco, que se borra en cada deploy. Types en `types/loyaltyLevel.types.ts`.
  - Imágenes: se extrae `services/diskImage.service.ts` (buscar, guardar y borrar con carpeta y nombre) y `ganchoImagen.service` queda como llamador delgado (§6). Se reusan `hookImageUploadMiddleware` y `MAX_HOOK_IMAGE_SIZE_BYTES` (ya en limits). Las imágenes van en `uploads/piloto/niveles/nivel-<n>`, públicas como la del gancho: no son PII (spec-00-F1).
  - Rutas en `piloto.routes.ts`: GET, POST, PATCH `/:number` (solo nombre y recompensa), POST `/:number/imagen` y DELETE `/:number`. Errores en `PilotoErrores`: `NIVEL_DUPLICADO` 409, `NIVEL_EN_USO` 409 y `NIVEL_NO_ENCONTRADO` 404.
  - Carrera aceptada: si un perfil toma el nivel entre el chequeo y el borrado, no pasa nada grave porque la imagen cae al nivel anterior.
  - Se quitan `NIVELES_CONFIANZA`, `NivelConfianza` e `isNivelConfianza`. El modelo queda en `min: 1` con validador de entero; el CSV usa la misma validación única (`isLoyaltyLevelNumber` en `utils/loyaltyLevel.ts`, para que los modelos no dependan de un mapper, §5; ver "Notas del Revisor").
  - Pura: `levelImageFor` en `mappers/loyaltyLevel.mapper.ts`.
  - Límites: nombre 40, recompensa 200, con espejo en el panel.
  - Ninguna librería nueva.
- **Para WD antes del OK DE EDICIÓN:** los textos de la pantalla, el tope de entrada del número (propuesta: 100) y la siembra de los niveles 1–4 con sus nombres.
- **Para E2:** si la imagen única del gancho (`prox_credito_gancho`) se retira o se queda como último respaldo.
- **Notas del Revisor, resueltas por el Arquitecto (2026-12-14):**
  - **Una sola validación "entero ≥ 1"** para el CSV, el modelo y la ruta. El mínimo va con nombre en un solo lugar (`MIN_LOYALTY_LEVEL = 1`, en `shared/`). Es regla de negocio, no límite.
  - **Carrera de DELETE contra el CSV:** si un perfil toma el nivel mientras se borra, queda con un nivel fuera del catálogo. Eso ya es válido (borde 4: sin tope) y su imagen cae al nivel anterior. No queda ningún perfil roto, así que no hace falta atomicidad entre colecciones.
  - **El nombre del archivo** sale del número ya validado, nunca de texto del cliente.
  - **El DTO** identifica el nivel por `number`: no expone `_id` ni `__v`.
  - **Tests de pruebas que cambian, declarados:** los casos de `isNivelConfianza` se van, y el nivel 5 en el CSV pasa a ser válido.
- **Respuestas de WD para E1 (2026-12-14):** WD: "1.- si, se fve bien. 2.- maximo de 24, equivalente a 2 anos, de momento. 3.- ok, pero editables".
  - Los textos de la pantalla se aprueban tal cual el inventario, junto con el del CSV ("nivel debe ser un entero mayor o igual a 1").
  - Tope de entrada del número: `MAX_LOYALTY_LEVEL_NUMBER = 24` en limits, con espejo en el panel. El texto de validación no cambia.
  - Siembra al arrancar con el catálogo vacío: 1 Arranque; 2 Constante ("desbloquea plazos"); 3 Confianza ("aumento pequeño de monto"); 4 Socio. Todos editables y sin imagen.
- **OK DE EDICIÓN E1 (Arquitecto, 2026-12-14).**
- **Borde (Arquitecto, 2026-12-14):** la recompensa es texto y puede ir vacía (`""`, nunca `null`); el nombre no puede ir vacío. En la siembra, la recompensa de los niveles 1 y 4 es `""`.
- **Bordes del tope y la siembra (Arquitecto, 2026-12-14, por notas del Revisor):**
  - El tope de 24 aplica a lo que **captura una persona**: la ruta del catálogo (Zod `.max`) y la columna "nivel" del CSV. El fin es evitar un dedazo, como prometimos a WD.
  - El **modelo** `ClienteCredito` y `isLoyaltyLevelNumber` no llevan máximo: E3 sube el nivel por renovación sin tope.
  - El CSV solo pone el nivel al crear el perfil (E3), así que un perfil que el sistema subió a 25 nunca se valida contra el tope.
  - **Siembra:** "catálogo vacío → insertar los 4" con `insertMany` (`ordered: false`). El índice único de `number` es la guarda si dos arranques corren a la vez, y el 11000 se atrapa solo ahí.
  - No va un upsert por número, porque revivía un nivel que WD borró.
  - Test: catálogo con niveles → no siembra nada.
- **Textos con el tope (WD, 2026-12-14):** WD: "si, van los dos así". Reemplazan a los anteriores:
  - CSV: "nivel debe ser un entero de 1 a {MAX}" → "nivel debe ser un entero de 1 a 24".
  - Panel: "El nivel debe ser un número entero del 1 al {MAX}." → "El nivel debe ser un número entero del 1 al 24."
  - El número sale de `MAX_LOYALTY_LEVEL_NUMBER` (o de su espejo en el panel), no escrito a mano. En los tests el esperado va literal.
- **Textos de E1 aprobados por WD (2026-12-14, "1.- si, se fve bien"), tal cual se le mostraron:**
  - Título "Niveles del cliente".
  - Explicación: "Cada renovación sube un nivel. La imagen es el encabezado del gancho de ese nivel; si un nivel no tiene imagen, se usa la del nivel anterior que sí tenga. La recompensa es una nota para el equipo: el sistema no la aplica sola."
  - Columnas "Nivel", "Nombre", "Recompensa", "Imagen".
  - Sin imagen: "Sin imagen (usa la del nivel {N})" o "Sin imagen".
  - Botones "Agregar nivel", "Guardar", "Cancelar", "Editar", "Cambiar imagen", "Subir imagen", "Borrar".
  - Campos "Número de nivel", "Nombre (p. ej. Constante)", "Recompensa (p. ej. desbloquea plazos)".
  - Confirmación al borrar: "¿Borrar el nivel {N} ({nombre})? Su imagen también se borra."
  - Errores del servidor:
    - `NIVEL_DUPLICADO` 409: "Ya existe el nivel {N}."
    - `NIVEL_EN_USO` 409: "Ese nivel lo tienen clientes: no se puede borrar, solo editar."
    - `NIVEL_NO_ENCONTRADO` 404: "Ese nivel ya no existe."
  - Sin niveles: "Aún no hay niveles."
  - Aviso: "Las imágenes se borran en cada actualización del sistema; vuelve a subirlas si faltan."
  - "Escribe un nombre."
  - El texto de validación del número es el de "Textos con el tope".
- **Respaldos de red aprobados por WD (2026-12-14, "si"):** "Error al cargar los niveles" y "Error al guardar el nivel".
- **PATCH /:number con `number` en el body → 400** (Zod strict).
- **Texto alternativo de la imagen (WD, 2026-12-14, "si, va así"):** "Imagen del nivel {N}".
- **Siembra al arrancar (Arquitecto, 2026-12-14):** corre en el arranque junto a las otras siembras. Si falla por algo que no es el 11000, el error sube y el servidor no arranca (§9), como `activeFrom` de spec-50: una falla de la BD al arrancar es nuestra y debe verse.
- **R1 (Arquitecto, 2026-12-14, por el NO PASA del Revisor):**
  - El DTO del nivel trae `imageUrl` (solo la imagen propia) e `imageFromLevel: number | null`: el nivel del que sale la imagen que se usa, calculado en el servidor con `levelImageFor`. El panel solo lo muestra.
  - Una sola regla para el nivel capturado por una persona: `isCapturedLoyaltyLevel`, en utils.
  - Un solo chequeo del archivo subido: `toUploadedImage`.
- **PASA E1 (Revisor, 2026-12-14, ronda 2):** 5180/5180 en 3 corridas (base 5063, +117). Toolchain limpio en server y client. No se instaló nada.
  - Observación pasada a Tests: fijar que la siembra llame a `insertMany` con `{ ordered: false }`.

## E2: gancho automático (a inventario, 2026-12-14)

- **WD (2026-12-14):** "a, no quiero que se manden ganchos sin imagenes que no les corresponden". **Se quita la imagen única del gancho** (`prox_credito_gancho`, la sección "Imagen del gancho", su ruta y su servicio). El gancho, automático o a mano, sale solo con la imagen de los niveles. Sin imagen no sale: en el automático va a "Recordatorios no enviados" con el motivo "falta la imagen del nivel"; en el manual, 409 con su texto.
- **Pendiente de WD:** si el respaldo a la imagen del nivel anterior (aprobado en E1) sigue valiendo para el envío o si solo cuenta la imagen del propio nivel.
- **Alcance:**
  - Disparo: crédito activo con 1 pago restante, o con saldo ≤ una cuota (P3).
  - A las 9:00, en día hábil (calendario único de spec-50), **una vez por crédito**.
  - No se manda si tiene pagos atrasados (la regla de la pestaña "Atrasados") o está bloqueado.
  - No se manda con límite 0 (`RENOVACION_NO_AUTORIZADA`), ni si faltan datos del piloto.
  - Cuenta para el tope de 3 por hora.
  - Reusa el barrido, la bitácora (`PaymentReminderLog`, con turno propio) y el reporte "Recordatorios no enviados" de spec-50, sin copiar su lógica (§6). Los motivos nuevos van a WD.
- **Fuera de E2:** los estados de la cita y la subida de nivel (E3); el congelador de racha.
- **Bordes de E2 (Arquitecto, 2026-12-14):**
  1. **"Una vez por crédito" = una vez ENVIADO.**
     - Si queda NO_ENVIADO (sin imagen, sin teléfono, tope o rechazo de Meta), se reintenta el siguiente día hábil mientras siga cumpliendo el disparo.
     - ENVIO_INCIERTO no se reintenta nunca: es el "como mucho una vez" de spec-50.
  2. **Ventana:** la de la mañana de spec-50 (9:00 a 12:00). Lo que no salió al cierre va al reporte de ese día.
  3. **Disparo:** basta una de las dos condiciones.
     - "Saldo ≤ una cuota" compara contra el monto programado del pago (la cuota, `originalAmount` del ciclo), no contra lo que falta del pago vigente.
     - Sin avance cargado → no dispara (spec-42, punto 5).
     - Con 0 restantes o liquidado → no dispara.
  4. **"Con acuerdo"**: pendiente de WD.
  5. **El gancho mandado a mano cuenta como "la vez" del crédito:** reclama la misma fila de la bitácora y el automático ya no sale. El texto del 409 manual sin imagen sale del inventario y va a WD.
  6. **Cambio declarado:** al quitar la imagen única se borran sus tests (`ganchoImagen.service`, el 400 `IMAGEN_GANCHO_INVALIDA` y los casos que leen `prox_credito_gancho`).
- **Inventario de E2, decisiones del Arquitecto (2026-12-14):**
  - Turno nuevo `GANCHO_RENOVACION`, solo en la ventana de la mañana. La clave de la fila de la bitácora no cambia.
    - "Un solo ENVIADO por crédito": campo `hookOnceKey` (= numeroCredito), que se pone solo en el claim del gancho, con índice único parcial. Se quita si la fila termina NO_ENVIADO con un motivo normal; con ENVIADO o ENVIO_INCIERTO se queda.
    - **TTL de 90 días: se acepta sin cambio.** Un crédito no puede pasar 90 días en "último pago" sin atrasarse: su día de pago llega en una o dos semanas y, si no paga, queda atrasado y excluido.
  - Selección pura `selectHookTargets` junto a `selectReminderTargets`, con el mismo `ReminderTarget`. **Prioridad:** en la misma ventana van primero los recordatorios de pago y después el gancho. **Uno por teléfono por día:** si un teléfono tiene dos créditos que disparan, sale uno y el otro se intenta el siguiente día hábil.
  - El tope de 3 por hora es **por cliente** (`consumeClientTemplateOrLog`): el día del deploy no hay embudo global.
  - Disparo: `isRenewalHookDue` pura, en `creditProgress.mapper`, sobre `paymentProgressOf`. No reusa la constante de la pestaña "Renovaciones", que es otra regla (≤ 2).
  - **Atrasado:** se excluye si el **teléfono** tiene cualquier pago atrasado, con el mismo sentido que el bloqueo de moroso. Se extrae `isLateDueDay` pura y el pipeline toma la misma comparación de un solo lugar. Bloqueado: `isBlockedContact`. Ninguno de los dos va al reporte.
  - Límite 0: se omite sin ir al reporte. Sin perfil del piloto: FALTAN_DATOS. Sin teléfono: SIN_TELEFONO.
  - Imagen: `readLevelImages` + `levelImageFor`, una lectura por pasada.
    - **La subida de la imagen a Meta va antes del claim:** si falla, no salió ningún mensaje y el día siguiente se reintenta.
    - Se sube en cada envío: Meta no documenta reusar un mismo id de media en varios envíos de plantilla, y los ids de la API vencen a los 30 días (developers.facebook.com/docs/whatsapp/cloud-api/reference/media).
  - El motivo "falta la imagen del nivel" lleva el nivel en un campo propio de la fila (`level`), no dentro de `missingFields`.
  - Al quitar la imagen única: `HookImage` → `LevelImage`, el middleware y sus TSDoc dicen "imagen de nivel", y `toUploadedImage` pierde el parámetro `errorCode`. El archivo viejo `prox_credito_gancho.*` se queda en disco (se avisa a WD; se va con el próximo deploy).
  - Ninguna librería nueva.
- **Para WD antes del OK DE EDICIÓN:** respaldo al nivel anterior; "Con acuerdo"; si el gancho manual se puede volver a mandar después de enviado; los textos nuevos.
- **Correcciones por notas del Revisor (Arquitecto, 2026-12-14):**
  - **Atrasado:** no hay `isLateDueDay` en JS. Se reusa `hasLatePayment`, o una variante por lote en `portfolio.service` (teléfonos candidatos con `$in`, la misma etapa y la misma L), así la regla queda en un solo lugar.
  - **Orden del envío:** cupo → claim → subida de la imagen → `sendTemplate`.
    - Si falla la subida, la fila termina NO_ENVIADO con un motivo recuperable y libera `hookOnceKey`.
    - La línea de P4 (META_RECHAZO o ENVIO_INCIERTO) queda en `sendTemplate`, que es donde de verdad sale un mensaje.
  - **Reglas de negocio que van a WD con su aprobación:**
    - uno por teléfono por día;
    - atrasado en cualquier crédito del teléfono;
    - atrasado, bloqueado y límite 0 no aparecen en el reporte;
    - primero los recordatorios de pago y después el gancho;
    - "una cuota" = la cuota programada;
    - un crédito liquidado no lo recibe.
  - **Motivo nuevo propuesto:** `SUBIDA_IMAGEN_FALLO`, "No se pudo subir la imagen a WhatsApp" (es recuperable: se reintenta el siguiente día hábil). Va a WD con los demás textos.
- **Respuestas de WD para E2 (2026-12-14):** WD: "1.- si, 2.- no. 3.- si. 4.- si. 5.- si".
  - (2) "Con acuerdo" **no** recibe el gancho automático: se omite y no va al reporte.
  - (3) El gancho **se puede reenviar a mano** después de enviado, como la plantilla del día de pago. El envío manual no exige el disparo. El automático sale una sola vez.
  - (4) Textos aprobados:
    - motivo "Falta la imagen del nivel {N}";
    - motivo "No se pudo subir la imagen a WhatsApp";
    - turno "Gancho de renovación";
    - 409 manual: "Falta la imagen del nivel {N}: súbela en 🔥 Piloto → Niveles del cliente antes de mandar el gancho.";
    - ayuda: "Imagen de su nivel + racha, nivel y límite. Su botón abre el flujo de renovación."
  - (5) Se aprueban las reglas de a quién le llega.
  - (1) **"si" a una pregunta de a/b: se le confirma a WD antes del OK DE EDICIÓN.**
- **(1) WD (2026-12-14):** "No le llega, que avise que falta la imagen del nivel 3". **No hay respaldo al nivel anterior:** cuenta solo la imagen propia del nivel.
  - Sin ella el gancho no sale. En el automático va al reporte ("Falta la imagen del nivel {N}"); en el manual, 409.
  - **Esto revierte lo de E1 que suponía el respaldo:**
    - `levelImageFor` pasa a ser "la imagen propia o null", o se borra si ya no aporta nada;
    - sale `imageFromLevel` del DTO;
    - el panel muestra solo "Sin imagen";
    - la explicación de la sección cambia; el texto nuevo va a WD.
- **OK DE EDICIÓN E2 (Arquitecto, 2026-12-14).** Solo falta aprobar el texto nuevo de la explicación de "Niveles del cliente".
- **Manual contra automático (Arquitecto, 2026-12-14; aclara el borde 5 y la respuesta 3 de WD):**
  - Un gancho manual ENVIADO **sí** cierra el automático: pone `hookOnceKey` si está libre.
  - Si `hookOnceKey` ya lo tiene otra fila (el automático ya salió, o un manual anterior), el manual **igual sale** (reenvío) y no lo exige. Un reenvío nunca reabre el automático.
  - ENVIANDO → 409, como los turnos del día de pago.
- **Revisión 1 de E2 (Arquitecto, 2026-12-14):**
  - **Orden real del envío:** claim → cupo → subida → envío, porque se reusa `sendReadyTarget` de spec-50. Corrige "cupo → claim" de las correcciones. Si no hay cupo, la fila vuelve a PENDIENTE, suelta `hookOnceKey` y no se sube nada.
  - **META_RECHAZO en el gancho se reintenta** al siguiente día hábil, como todo NO_ENVIADO normal, mientras siga en último pago. Esa ventana es corta: si no paga, se atrasa y queda excluido. Cada día deja su fila en el reporte, y así el equipo lo ve y lo atiende. ENVIO_INCIERTO sigue siendo final.
- **Textos del panel aprobados por WD (2026-12-14, "1.- si, 2.- si"):**
  - Explicación de "Niveles del cliente": "Cada renovación sube un nivel. La imagen es el encabezado del gancho de ese nivel; si un nivel no tiene imagen, a sus clientes no se les manda el gancho y aparece en "Recordatorios no enviados". La recompensa es una nota para el equipo: el sistema no la aplica sola."
  - Subtítulo de 🔥 Piloto: "Niveles del cliente y citas de renovación agendadas por el bot".
- **Status del manual cuando falla la subida (Arquitecto, 2026-12-14):** `SUBIDA_IMAGEN_FALLO` responde **502**. Es una falla del proveedor de en medio (Meta), no del usuario; el mensaje es seguro y la fila se reintenta.
- **PASA E2 (Revisor, 2026-12-14, ronda 2):** 5243/5243 en 3 corridas (base 5180, +63). Toolchain limpio en server y client. No se instaló nada.
  - Deploy: crea el índice parcial de `hookOnceKey` en `paymentreminderlogs`. Hay que subir las imágenes de los niveles antes del primer barrido.

## E3: renovación manual (2026-12-14)

- **WD (2026-12-14):** "si pero si detecta el pagto correspondiente pasa de por confirmar renovacion a 'renovado'? no, por que yo tengo que poner manualmente si se le entrego renovacion o no al cliente y el monto para que se actualice, al igual que los plazos y fecha para que detecte cuando tiene que mandarle los recordatorios, cuantos pagos le falta o monto en si, no /"
- **WD (2026-12-14):** "1.- ok. 2.- yo lo capturo manualmente en el panel. 3.- no, no puede renovar hasta que termine el credito actual. 4.- los datos son los mismos, se mantienen. 5.- te contradices, como que el CSV es la fuente oficial pero nunca retrocede pagos ya hechos? entonces cual es la fuente oficial haha? hay que feromular esta parte. pero sigamos con lo que ya tenemos definido para ir avanzando"
- **Se parte en dos:**
  - **E3a, ya definida:** los estados de la cita y la subida de nivel.
    - Estados nuevos: "Por confirmar renovación" (no cuenta), "Renovado" (+1 renovación y +1 nivel en `ClienteCredito`, uno por teléfono) y "No renovó" (cierra sin contar). Todos los mueve una persona a mano; nada cambia solo.
    - Si se regresa de "Renovado", se deshace el +1 (efecto de un solo uso, como la racha de spec-33).
    - El CSV ya no baja el nivel: "nivel" solo se usa al crear el perfil.
    - La recompensa del nivel se ve en la Cartera.
  - **E3b, por definir:** capturar el crédito nuevo al marcar "Renovado".
    - Se captura: número de crédito (lo escribe WD), monto, plazo en semanas (= número de pagos) y fecha del primer pago. La cuota la calcula el sistema con la fórmula de la cotización del bot y se muestra para confirmar.
    - CLABE y referencia se copian del crédito anterior.
    - No se puede renovar hasta que termine el crédito actual.
    - **Pendiente de reformular con WD:** quién manda entre el CSV y lo capturado a mano o lo que cuenta el sistema (WD señaló la contradicción).
- **Bordes de E3a (Arquitecto, 2026-12-14):**
  1. **Transiciones:** de cualquier estado a cualquiera. Es control manual y el equipo corrige errores. Solo "Renovado" tiene efecto.
  2. **Efecto por cita:** al entrar a "Renovado", +1 renovación y +1 nivel, si esa cita no tiene el efecto puesto. Al salir de "Renovado", −1 y −1 sobre el valor actual, si lo tiene. Volver a entrar vuelve a sumar una vez. El nivel nunca baja de 1 y las renovaciones nunca de 0.
  3. **Repetidos:** marcar dos veces la misma cita (doble clic o carrera) suma una sola vez; la marca se pone atómica en la cita. Dos citas distintas del mismo teléfono, ambas "Renovado", suman +2: cada cita es una renovación.
  4. **Sin perfil del piloto** para ese teléfono → 409; no se marca. El texto va a WD.
  5. **Bloquear "Renovado" si el crédito de la cita no está liquidado:** se propone a WD dentro de E3a.
  6. **CSV en un perfil existente:**
     - un nivel válido distinto se ignora, sin error ni aviso;
     - un nivel inválido (0, 25, texto) rechaza la fila igual que hoy: la validación es de la fila.
  7. **Renglón de la Cartera:**
     - `level: number | null`: null sin perfil;
     - `levelName: string | null` y `levelReward: string | null`: null si el nivel no está en el catálogo. Una recompensa vacía se queda `""`.
     - El texto del panel va a WD.
- **Inventario de E3a, decisiones del Arquitecto (2026-12-14):**
  - Tres estados nuevos en `RENEWAL_APPOINTMENT_STATUS`, con espejo en el panel. Campo nuevo `renewalApplied` en la cita, que es la marca de un solo uso.
  - **Ruta nueva** `PATCH /api/piloto/citas/:id/status`: requireAuth y panelClicksLimit; Zod strict `{status}`; el `:id` se valida como ObjectId; si no existe, 404 `CITA_NO_ENCONTRADA`.
  - En el panel, un selector "Estado" por renglón que guarda al cambiar, con confirmación al entrar a "Renovado" y al salir de él.
  - **Efecto:**
    - Primero el claim atómico en la cita (`renewalApplied`); después el `updateOne` del perfil con pipeline y pisos.
    - Sin transacción: se revisa el perfil antes. Si la escritura del perfil falla, se revierte la marca de la cita y sube el 500.
    - Salir de "Renovado" sin perfil cambia el estado y quita la marca, sin −1, con log sin PII.
    - No se reusa `streakEffects`: aquí es un efecto por cita, no una lista.
  - **CSV:** `nivel` y `renovaciones` van en `$setOnInsert`, mediante un campo opcional `insertOnly` en `toUpsertOperation`. La validación no cambia.
  - **Cartera:** `buildStreakStages` → `buildPilotoProfileStages`, con `$lookup` a `loyaltylevels`, en la misma lectura después de paginar.
  - Ninguna librería nueva.
- **Para WD antes del OK:**
  - los textos;
  - si se bloquea "Renovado" mientras el crédito no está liquidado, y qué pasa sin cartera;
  - que el CSV tampoco cambie "renovaciones" en un perfil existente.
- **Compensación de E3a (Arquitecto, 2026-12-14, por notas del Revisor):**
  - El estado y `renewalApplied` cambian en el **mismo** `findOneAndUpdate`. Al revertir, la cita regresa a su estado anterior y a su marca anterior.
  - Si el `updateOne` del perfil no encuentra ningún documento (`matchedCount === 0`, no `modifiedCount`: con los pisos ya alcanzados se encuentra pero no se modifica) al entrar a "Renovado", se revierte y se responde el 409 de "sin perfil".
  - Si no encuentra ninguno al salir de "Renovado", se queda el estado nuevo, se quita la marca y se deja un log sin PII.
  - Las dos cosas llevan su test.
- **El bot con una renovación en curso (inventario, 2026-12-14):**
  - Hoy el bot nunca mira las citas anteriores. Con los estados nuevos, una cita en "Por confirmar renovación" se duplicaría si el cliente vuelve a escribir "renovar" o toca el gancho.
  - **Propuesta para WD:** si el cliente tiene una cita abierta (pendiente de confirmar, pendiente de fecha o por confirmar renovación), el bot no entra al flujo y responde "Ya tienes una renovación en curso; un asesor te contacta pronto."
  - Las citas cerradas ("Renovado", "No renovó") no bloquean.
  - **Cambio para WD:** hoy un cliente con una cita pendiente puede volver a agendar y la reemplaza (cambia monto, plazo o día). Con la propuesta ya no puede: el cambio lo hace el asesor.
- **Respuestas de WD para E3a (2026-12-14):** WD: "un detalle, quiza que puedan cambiar la fecha ya despues de confirmada unicamente. 1.- no dejar marcar renovado mientras el credito no este liquidado y cuando no aparece en la cartera. 2.- Si, 3.- si. 4.- si pero lo que te comente en un inicio de este prompt".
  - (1) **"Renovado" se bloquea** si el crédito de la cita no está liquidado o si no aparece en la Cartera: 409 `CREDITO_SIN_LIQUIDAR`, "Este cliente todavía no termina de pagar su crédito actual; márcalo como Renovado cuando quede liquidado." (mismo texto en los dos casos). Quitar "Renovado" nunca se bloquea.
  - (2) El CSV no cambia `renovaciones` en un perfil existente (`$setOnInsert`, igual que `nivel`).
  - (3) Textos aprobados:
    - estados "Por confirmar renovación", "Renovado", "No renovó";
    - columna y selector "Estado", que guarda al cambiar;
    - confirmaciones "¿Marcar como Renovado? Sube un nivel y una renovación a este cliente." y "Esto le quita el nivel y la renovación que se le sumaron.";
    - "Este cliente no tiene perfil del piloto; súbelo en el CSV antes de marcarlo como Renovado.";
    - "La cita ya no existe.";
    - Cartera: "🏅 Nivel {N} · {nombre}", "🎁 {recompensa}" y "🏅 Nivel {N}".
  - (4) Se aprueba el bloqueo del bot con cita abierta, **con un ajuste: el cliente sí puede cambiar la fecha** ("quiza que puedan cambiar la fecha ya despues de confirmada unicamente"). El detalle se aclara con WD antes de despachar esa parte.
- **OK DE EDICIÓN E3a (Arquitecto, 2026-12-14),** sin la parte del bot. Esa va como suma cuando WD aclare el cambio de fecha.
- **Revisión 1 de E3a (Arquitecto, 2026-12-14):** el perfil se busca con el mismo filtro que el resto del piloto (`clienteWaIdFilter`, que solo normaliza 521 → 52; al entrar se le agrega `activo: true` como en `findClienteCreditoByWaId`, de preferencia reusándolo). Al entrar solo cuenta el perfil activo (uno inactivo es "sin perfil"); al salir, ver el ajuste siguiente. Los textos "Aceptar"/"Cancelar", "Error al guardar el estado de la cita" y "Estado de cita inválido." están con WD.
  - **Ajuste (Arquitecto, 2026-12-14):** al **entrar** a "Renovado" solo cuenta el perfil activo. Al **salir**, el −1 se aplica sobre el perfil de ese teléfono aunque esté inactivo, para que no quede un +1 pegado si lo desactivaron entre medio. Las dos con `clienteWaIdFilter` exportado; no se escribe un filtro propio.
- **Textos de E3a aprobados por WD (2026-12-14, "1.- si, 2.- si, 3.- si"):** "Aceptar"; "Error al guardar el estado de la cita"; STATUS_CITA_INVALIDO → "Estado de cita inválido."

## E3c: la cita de renovación en el bot y su cambio de fecha (2026-12-14)

- **WD:** "mientras yo le confirmo la cita, o sea el flujo es que la plantilla le dice quieres agendar tu renovacion para manana? el dice si o para otro dia, y luego le dice que se le va a confirmar. si durante que yo no le confirmo el puede cambiar la fecha si gusta o sea dar como esa opcion".
- **WD:** "a.- si, b.- si, c.- si. d.- si. … y tambien aunque este c onfirmada poderla cambiar de forma manual (asi como con las citas de visitas de prospectos) por si se comunican y la cambiamos manual y que el bot le mande el aviso".
- **Aprobado:**
  - Estado nuevo **"Cita confirmada"**, que marca el asesor. El orden es: pendiente → Cita confirmada → Por confirmar renovación → Renovado / No renovó.
  - **Cita abierta sin confirmar** (pendiente de confirmar o pendiente de fecha): si el cliente escribe "renovar" o toca el gancho, el bot no abre otra renovación. Responde "Ya tienes una renovación en curso; un asesor te confirmará tu cita pronto. Si quieres cambiar la fecha, toca el botón." con el botón **"Cambiar fecha"**. Ahí vuelve a elegir "mañana" u "otro día", la cita sigue pendiente y no cambian el monto ni el plazo.
  - **Cita confirmada o por confirmar renovación:** "Ya tienes una renovación en curso; un asesor te contacta pronto." Sin botón.
  - Las citas cerradas ("Renovado", "No renovó") no bloquean.
  - **Cambio de fecha a mano en el panel, en cualquier estado abierto (aunque esté confirmada),** igual que las citas de visita de prospectos, y el bot le manda el aviso al cliente. Se reusa el mecanismo de las visitas; el inventario dice cuál es y si el aviso necesita una plantilla de Meta fuera de las 24 h.
- **Inventario de E3c, decisiones del Arquitecto (2026-12-14):**
  - `cita_confirmada` sin efecto de nivel.
  - Listas `UNCONFIRMED_` y `OPEN_RENEWAL_APPOINTMENT_STATUSES`, y `findOpenRenewalAppointment`, con el mismo filtro normalizado de teléfono que el perfil si la cita guarda otro formato.
  - En el bot: paso `RENOVACION:cambiar_fecha` con `citaId` en slots. Cambiar la fecha actualiza **esa** cita con escritura condicional (solo si sigue sin confirmar); si perdió la carrera, va el texto B. Monto, plazo, tasa y cuota no se tocan.
  - Cambio a mano en el panel: `PATCH /api/piloto/citas/:id/date`, solo en estados abiertos.
    - La regla del día (pasado o el mismo día) se sube a una pieza pura compartida con spec-45 (§6); cada dominio conserva su código de error.
    - Escritura condicional; si pierde, 409.
    - Se agrega el registro `RenewalAppointmentDateChange` (cita, teléfono, de, a, actor, cuándo), igual que las visitas.
  - El aviso al cliente es **texto libre** con `sendPanelNotice`, el criterio de WD en spec-44/45. Fuera de las 24 h Meta lo rechaza (131047) y el panel lo dice con `PanelNoticeBanner`. No hay plantilla nueva.
- **Para WD:** el texto del aviso; qué estado queda cuando el asesor pone fecha a una cita "pendiente de fecha"; el texto "Ya tiene la cita ese día."; aceptar que fuera de las 24 h el aviso puede no llegar.
  - **Paso `cambiar_fecha`:** no hay vencimiento por tiempo (no existe en ningún paso `RENOVACION:*`). Cualquier entrada que no sea el botón sale del flujo y el mensaje sigue su camino normal, así el paso no se queda atorado. No se agrega un vencimiento nuevo.
  - **Diálogo del panel:** se reusan "Reagendar", "Reagendando…", "Cancelar", "Error al reagendar la cita" y los avisos de spec-45. Título "Reagendar cita de {nombre}" (sin nombre, el teléfono). **Nuevo para WD:** la descripción del día para el lector de pantalla, "Día nuevo de la cita".
- **Respuestas de WD para E3c (2026-12-14):** WD: "1.- si, 2.- si, 3.- si. 4.- si. 5.- si continua".
  - Aviso al cliente: "📅 Cambiamos tu cita de renovación para el *{día}*. Un asesor te contactará ese día."
  - Se acepta que fuera de las 24 h el aviso pueda no llegar; el panel lo dice.
  - Una cita "pendiente de fecha" a la que el asesor le pone fecha queda en **"Cita confirmada"**.
  - Mismo día: "Ya tiene la cita ese día."
  - Descripción del día: "Día nuevo de la cita".
- **OK DE EDICIÓN E3c (Arquitecto, 2026-12-14),** que arranca después del PASA de E3a y de la foto del Revisor.
- **Bordes de E3c (Arquitecto, 2026-12-14):**
  1. Cambio de fecha en el panel: solo `pendiente_fecha` pasa a `cita_confirmada`. `pendiente_confirmacion`, `cita_confirmada` y `por_confirmar_renovacion` conservan su estado.
  2. Textos del panel:
     - cita cerrada → 409 con código propio (`CITA_CERRADA`); su texto va a WD;
     - día pasado y carrera: se reusan los textos de spec-45 si no dicen "visita". Si la dicen, van a WD adaptados.
  3. Cambio de fecha en el bot: igual que el alta. "Mañana" → `pendiente_confirmacion` con la fecha de mañana; "Otro día" → `pendiente_fecha` con `fechaCita` null.
  4. Con dos citas abiertas, `findOpenRenewalAppointment` toma la más reciente (`createdAt`).
  5. El aviso fuera de las 24 h: el cambio queda guardado y la respuesta es 200 con el resultado del aviso (`PanelNoticeBanner`), como spec-45.
  6. Bloqueo del bot: el mensaje del cliente se guarda como siempre. El texto A deja el paso `cambiar_fecha`; el texto B no deja ninguno.
- **PASA E3a (Revisor, 2026-12-14, ronda 3):** 5292/5292 en 3 corridas (base 5243, +49). Toolchain limpio en server y client. Sin instalaciones; el bot no se tocó.
- **Notas del Revisor para E3c:**
  - el reagendado de visitas de spec-45 pasa a usar la regla del día compartida;
  - al tocar el botón, la cita del slot se vuelve a validar: que siga abierta y sea de ese teléfono (§23);
  - el "{día}" sale del formateador que ya existe.
- **IMPL E3c, decisiones del Arquitecto (2026-12-14):**
  - Cambio de fecha en el panel: la escritura condicional usa el **status exacto que se leyó** (más estricto que "∈ OPEN"), para no pisar un cambio de estado hecho entre la lectura y la escritura. Se acepta.
  - La etiqueta "Cita confirmada" ya la aprobó WD ("a.- si").
  - Backlog: 5 copias viejas de `REJECTION_STATUSES` en `client/src/lib/` se pasan a `readRejectableSchemaResponse` cuando se toquen.
- **Textos de E3c aprobados por WD (2026-12-14, "si a las dos"):** CITA_CERRADA "Esta cita ya está cerrada (Renovado o No renovó); no se le puede cambiar la fecha."; CITA_YA_CAMBIO "La cita cambió mientras la editabas. Recarga la lista."
- **PASA E3c (Revisor, 2026-12-14, ronda 2):** 5333/5333 en 3 corridas (base 5292, +41). Toolchain limpio en server y client. Sin instalaciones. Las otras 4 copias de REJECTION_STATUSES (portfolio, contactBlockActions, funnel, calendar) van al backlog.

## E3b: inventario (Implementador, 2026-12-14)
- **CSV:**
  - la llave es `numeroCredito` y hace upsert;
  - pisa nombre, CLABE y referencia, y el waId solo si viene;
  - no toca `activo`;
  - un crédito que no viene en el CSV se queda igual;
  - el archivo no trae fecha de corte.
- **Avance:** `paymentProgressOf` = base del CSV + pagos cubiertos después de la carga (comprobantes, pagos físicos) + liquidación posterior.
  - `rebaseProgress`: si el CSV trae menos pagos realizados de los que ya lleva el sistema, se conserva lo del sistema; si trae igual o más, manda el CSV.
- **`settledAt`** lo pone el último pago cubierto o un CSV con 0 restantes, y lo quita un comprobante deshecho o un CSV con una fecha más nueva.
- **En el panel no existe crear ni editar un crédito.** Hoy todo entra por el CSV.
- **Alta mínima:**
  - `Credit`: número, nombre, CLABE, referencia y waId;
  - `CreditPayment`: `scheduledDay`, `dueDay` y `originalAmount`, más `progressBase` para que tenga avance y algún día se liquide;
  - en `ClienteCredito`, apuntar `numeroCredito` al crédito nuevo.
- **Cuota:** `calculateWeeklyPayment` es pura (`mappers/cuota.mapper.ts`). La cita guarda monto, plazo, tasa y cuota, así que se puede precargar el formulario desde la cita.
- **Regla propuesta a WD (Arquitecto):** "El CSV manda siempre que trae el dato; el panel solo llena lo que el CSV todavía no trae". Esto es lo mismo que ya hace el sistema hoy, explicado en una sola frase, y se aplica igual al crédito capturado a mano.
- **WD (2026-12-14):** "te habia dicho que el numero de credito se mantiene igual, monto y plazo si puede cambiar, la fecha del primer pago lo tiene que calcular con la fecha de desembolso, la cuota la calcula y CLABE y referencia se mantienen. Me gustaria no tener que subir siempre un csv cada que una persona renueva [...] me gustaria que al momento de capturar la renovacion manual se guardara en la DB, pero como l oves tu ?"
  - **Corrección:** el número de crédito **no se captura**, se conserva. Lo de "lo escribe WD" estaba mal. Monto y plazo se pueden editar. El primer pago se calcula a partir de la fecha de desembolso. La cuota la calcula el sistema. CLABE y referencia se conservan.
  - **Consecuencia técnica:** como el número es el mismo y `Credit` y `CreditPayment` son únicos por número, la renovación **reinicia el mismo crédito** con un ciclo nuevo: monto, cuota, avance en 0 de plazo, `settledAt` vacío y el primer pago. El ciclo anterior queda en un historial.
  - **Propuesta del Arquitecto (para WD):** el CSV manda sobre el ciclo que describe. Una fila cuyo `fechaPago` es anterior al primer pago del ciclo nuevo es del ciclo viejo y no toca la renovación; así un CSV viejo no la deshace.
  - **Preguntas a WD:**
    - ¿El primer pago es el desembolso más 7 días, recorrido si cae en día inhábil?
    - ¿La fecha de desembolso la captura WD, con hoy por defecto?
    - ¿Se conserva la racha?
- **WD (2026-12-14):** "no me parece la mejor regla, entonces hagamos lo siguiente. haremos unos cambios: Vamos a tener Numero de Cliente y Numero de credito, el cliente se va a identificar con su numero de cliente, el numero de credito es interno. o como lo ves ?"
  - Se descarta la regla de ignorar las filas del ciclo viejo del CSV.
  - **Arquitecto:** de acuerdo, es el estándar (un cliente con varios créditos). Cada renovación sería un crédito nuevo con su propio número, ligado al mismo número de cliente. Así el CSV no choca: cada fila es de un crédito.
  - **Preguntas abiertas a WD:**
    - ¿el número de cliente ya existe en su sistema y vendrá en el CSV?
    - ¿quién asigna el número del crédito nuevo?
    - ¿CLABE y referencia son del cliente?
    - ¿qué número ve el cliente en los mensajes?
    - ¿de dónde sale el número de cliente de los clientes de hoy?
  - Es un cambio de modelo de datos; probablemente va en su propio spec, antes de E3b. E3b queda en pausa.
- **Respuestas de WD (2026-12-14):** "1.- El numero de cliente en mi sistema ya existe. 2.- el numeroCredito es el que usamos actualmente para identificar los numeros de telefonos con un credito, hay que estar al pendiente de ese cambio. 3.- CLABE y referencai se mantienen igual siemrpe. 4.- su numero de cliente, NO de credito. 5.- Esos van a salir cuando subamos el proximo CSV con el formato nuevo"
  - El número de cliente existe en su sistema y vendrá en el CSV con el formato nuevo.
  - CLABE y referencia son del cliente.
  - El cliente ve su número de cliente, nunca el de crédito.
  - Hoy `numeroCredito` liga el teléfono con el crédito: el cambio tiene que cuidar todo lo que lo usa como identidad.
  - **Abierta:** quién asigna el número del crédito nuevo al renovar.
- **WD (2026-12-14):** "si, el sistema pide la captura del nuevo. Nuestro sistema NUNCA lo genera."
  - Al marcar "Renovado", WD escribe el número del crédito nuevo que le dio su sistema. Nuestro sistema nunca genera números de crédito (ni de cliente).
  - **Orden:** primero spec-56 (Número de cliente), luego E3b (captura de la renovación como crédito nuevo del mismo cliente).
- **WD (2026-12-14):** "Primer pago cual crees que es, ya lo habiamos definido".
  - No hay una regla escrita en los specs que tengo a la vista. Se toma la que el sistema ya usa para el pago siguiente (`closeIfCovered`: +7 días, recorrido por días inhábiles): **primer pago = fecha de desembolso + 7 días**, recorrido al siguiente día hábil si cae en inhábil. WD puede corregirla.

## E3b, reanudada (WD, 2026-12-15): "me hacen sentido ambos. dale"
- **Flujo aprobado por WD:** la captura del crédito nuevo se hace **al marcar "Renovado"**, sin estado nuevo. Se abre un formulario con:
  - el NumeroCredito nuevo, que escribe WD (nuestro sistema nunca lo genera);
  - la fecha de desembolso;
  - monto y plazo, ya llenos y editables.
- El sistema calcula la cuota y el primer pago (desembolso + 7 días, recorrido al siguiente día hábil si cae en inhábil).
- Se conservan CLABE, referencia, NumeroCliente, nivel y racha.
- **Regla de WD (2026-12-15):** el crédito viejo tiene que quedar **siempre liquidado antes** de una renovación. "Renovado" ya está bloqueado sin liquidar (`CREDITO_SIN_LIQUIDAR`).
- Pendiente de reformular, de antes: quién manda entre el CSV y lo capturado. Regla propuesta (L365): "el CSV manda siempre que trae el dato; el panel solo llena lo que el CSV todavía no trae".
- **Siguiente paso:** inventario de solo lectura del Implementador y foto del Revisor.
- **Riesgos del Revisor antes del diseño (2026-12-15):**
  1. El cn duplicado se revisa con la misma regla de "número tomado" de E1, reusada. Si choca, 409 con un texto para WD.
  2. **CSV posterior con otro número** (WD teclea 5678 y el CSV trae 5687 con el mismo NumeroCliente): sin regla, quedarían 2 sin liquidar y el cliente quedaría ambiguo en el bot. Va a WD junto con la regla de L365.
  3. Todo o nada en una transacción (Credit, CreditPayment, perfil y estado de la cita), idempotente ante doble clic.
  4. La cuota se calcula con la función que ya existe, y el primer pago con el calendario único de días hábiles de spec-50 E1.
  5. Lecturas con 2 Credit en el mismo waId (nombre, bot, Cartera, Renovaciones, gancho del crédito nuevo).
  6. Los textos van literales a WD.
- **Inventario de E3b (Implementador, 2026-12-15) y decisiones del Arquitecto:**
  - Una transacción, igual que `runStepsInTransaction`: estado de la cita + Credit(cn) + CreditPayment(cn) + perfil (numeroCredito = cn, +1/+1). Reemplaza la compensación de hoy. El 11000 se traduce a 409 de dominio.
  - Credit nuevo: copia NumeroCliente, nombre, CLABE, referencia y waId del viejo. **Sin campo de monto en Credit:** el monto vive en la cita, como hoy.
  - CreditPayment(cn): primer pago con `nextWeeklyDueDay`, cuota con `calculateWeeklyPayment`, totalPayments = plazo, paymentsMade 0 y **balance = cuota × plazo**.
  - El cn se revisa con `readExistingNumbers` y la regla pura de E1, con una fila sintética, sin copia.
  - Con el CSV siguiente, el cn sale como ACTUALIZAR y el CSV manda cuando trae el dato. Eso **cierra la regla pendiente de L365** sin regla nueva.
  - **spec-56 E3 no hace falta:** nivel y racha ya viven en el perfil de la persona. Quedan dos bordes raros. La racha tardía del cv **se corrige más abajo** (corrección de racha); NO es inofensiva. El teléfono viejo del cv recibiría "No tienes un crédito activo…" aunque la persona tiene el cn en otro teléfono: es raro y se le dice a WD en el reporte. Se descarta.
  - **Pendientes de WD:**
    1. ¿El crédito viejo se queda visible en la Cartera, en Liquidados?
    2. ¿El primer pago en sábado o domingo se recorre?
    3. ¿Escribir el NumeroCredito nuevo dos veces, contra el error de dedo?
    4. ¿Deshacer "Renovado" conserva el crédito capturado?
    5. Los textos del formulario.
- **Correcciones a las decisiones de E3b (Revisor; Arquitecto, 2026-12-15):**
  - **Error de dedo:** la opción (c) del Revisor ya se le presentó a WD junto con la 3. En la clasificación de E1, una fila NUEVA cuyo NumeroCliente ya tiene un crédito vigente se rechaza ("Ese NumeroCliente ya tiene un crédito vigente con otro NumeroCredito"). Si WD la aprueba, la clasificación de E1 la aplica, reusada en la vista previa y en aplicar.
  - **Racha tardía del cv:** corrige L419, que no es inofensiva. Un pago del cv validado **después** de "Renovado" no movería la racha, y eso va contra "la racha se conserva al renovar" (WD, spec-56 L62). **Se arregla en E3b:** el efecto de racha encuentra el perfil por **la persona** (el NumeroCliente o el waId del crédito, con la misma lectura de perfil que ya existe), no por el `numeroCredito`. Es técnico, respeta la regla de WD y no hace falta preguntarle. Lleva test: comprobante del cv validado después de renovar → la racha se mueve.
  - **Condiciones del Revisor para la racha (aceptadas):**
    - El orden para encontrar el perfil:
      1. por `numeroCredito`, como hoy;
      2. si no aparece, por el NumeroCliente del crédito;
      3. si el crédito no tiene NumeroCliente, por su waId con `clienteWaIdFilter` (521↔52), nunca con un waId crudo.
    - Los tests de racha de spec-33 siguen en verde sin cambiar ningún esperado.
- **WD responde E3b (2026-12-15):**
  1. "no tiene por qué llenarnos el panel. El panel de cartera es solo para créditos activos, se guarda en DB únicamente y ya." → al capturar, el Credit viejo pasa a **`activo: false`**: se queda en la BD y sale de la Cartera y de Créditos. Para E2 sigue contando como "registrado", y no cambia nada.
  2. "No deben de haber pagos que caigan en sábado o domingo, nunca se van a crear clientes con fecha que no sea de lunes a viernes." → la fecha de desembolso se valida **de lunes a viernes** (texto de error para WD). Con eso, +7 días cae entre semana y `nextWeeklyDueDay` solo recorre festivos, como hoy.
  3. No la entendió: se le vuelve a explicar con un ejemplo.
  4. "se quita el nivel que avanzó al renovarlo, pero se queda su racha y nivel donde estaba hasta que cumpla la condición de un pago no hecho en tiempo como lo tenemos ahorita" → deshacer "Renovado" = −1 nivel y −1 renovación, como hoy. La racha no se toca y sigue la regla de spec-33 (con su perdón). El crédito capturado se queda.
  5. No vio los textos: se le muestran otra vez, como formulario.
- **WD APRUEBA (2026-12-15): "Me parece bien eso de escribirlo dos veces del punto 3 y me parece bien el error de la vista previa. 5.- apruebo."**
  - **Protección 1:** el NumeroCredito nuevo se escribe dos veces en el formulario.
  - **Protección 2 (opción (c) del Revisor):** en la clasificación de E1, reusada en la vista previa y en aplicar, una fila NUEVA cuyo NumeroCliente ya tiene un crédito vigente (activo y sin liquidar) en la BD se rechaza con el motivo literal "Ese NumeroCliente ya tiene un crédito vigente con otro NumeroCredito".
  - **Textos del formulario aprobados (literal):**
    - título "Capturar crédito nuevo";
    - nota "Sube un nivel y una renovación a este cliente.";
    - campos "NumeroCredito nuevo", "Confirma el NumeroCredito", "Fecha de desembolso" (hoy por defecto), "Monto" y "Plazo (semanas)", con monto y plazo de la cita;
    - calculados "Cuota semanal: $X" y "Primer pago: {día abreviado} {día} {mes abreviado}";
    - botones "Guardar y marcar Renovado" y "Cancelar";
    - errores "Los dos NumeroCredito no coinciden", "Ese NumeroCredito ya existe", "NumeroCredito inválido (solo números, de 4 a 10)" (con los límites tomados de limits) y "La fecha de desembolso tiene que ser de lunes a viernes".
  - **Lugar:** en Citas, al elegir "Renovado", el diálogo reemplaza la confirmación de hoy.
- **Alcance completo de E3b:**
  - una transacción con el estado de la cita, Credit(cn), CreditPayment(cn), el perfil (cn y +1/+1) y el Credit viejo en `activo:false`;
  - colisiones con `readExistingNumbers` + la regla de E1;
  - la protección 2 en la clasificación de E1;
  - la racha por persona, con el orden escrito;
  - deshacer = −1/−1, sin tocar la racha ni el crédito;
  - el diálogo en el panel.
  Si queda grande, se parte en servidor y panel.
- **E3b se parte en tres (Implementador; aprobado):** E3b-1 (la protección 2 + la racha por persona), E3b-2 (la ruta de captura en transacción, Zod y deshacer) y E3b-3 (el diálogo del panel). Cada una con su PASA y un solo deploy al final.
- **Riesgo y condiciones del Revisor (Arquitecto, 2026-12-15):**
  - **Volver a "Renovado" después de deshacer:** la cita guarda el cn que capturó (`capturedCreditNumber`). Si ya lo tiene, volver a "Renovado" **no abre el formulario**: solo reaplica +1/+1, con la confirmación de hoy. Así no se atora ni se duplica. Esto sale de lo que WD ya decidió ("deshacer no toca el crédito"), y se le avisa en el reporte.
  - **Validación también en el servidor (Zod en la frontera):** cn de 4 a 10, desembolso de lunes a viernes, monto y plazo válidos (límites en limits) y cn no tomado. "No coinciden" es solo del panel. **Un festivo entre semana se acepta como desembolso:** WD solo dijo lunes a viernes, y el pago ya se recorre con `nextWeeklyDueDay`.
  - **cv en `activo:false`:** está confirmado con la respuesta 1 literal de WD ("no tiene por qué llenarnos el panel. El panel de cartera es solo para créditos activos, se guarda en DB únicamente y ya"), en "WD responde E3b".
- **Bordes de E3b (subidos por Tests; Arquitecto, 2026-12-15):**
  1. **Segundo "Renovado" con la cita ya en Renovado:** responde igual que hoy (idempotente: `renewalApplied` ya puesto → sin efecto). No se crea otro crédito ni otro +1/+1, y no hay error nuevo.
  2. **Deshacer:** solo toca la cita, el nivel y las renovaciones. El cv sigue en `activo:false` y el perfil sigue en cn.
  3. **Volver a "Renovado":** reusa el `capturedCreditNumber` de la cita, sin formulario (decidido arriba).
  4. **Desembolso:** cualquier día de lunes a viernes, festivo incluido, sin tope de fecha pasada ni futura.
  5. **Monto y plazo:** las reglas, textos y codes que ya existen para la cita.
  6. **Protección 2:** "vigente" = activo y sin liquidar, con la misma función de E1c/E2. Aplica solo a las filas NUEVO.
  7. **Racha tardía:** si la búsqueda por NumeroCliente encuentra más de un perfil, la racha no se mueve y queda un log sin números.
  8. **CreditPayment(cn):** `originalAmount` = cuota, y `scheduledDay`/`dueDay` = el primer pago, como un pago recién cargado por el CSV.
  - **Test de punta a punta (Revisor):** capturar → deshacer → volver a Renovado → 200 con +1/+1, sin formulario, sin crédito nuevo y sin tocar la racha, con el cv ya en `activo:false`. Si `requireRenewable` falla en ese camino, se ajusta esa lectura reusándola, sin una copia.
- **H1 de E3b-1 (Revisor; Arquitecto, 2026-12-15): opción (a).** Se **quita** el paso por waId de la racha, porque es demasiado amplio: le movería la racha a otra persona que comparte el teléfono. Para un cv sin NumeroCliente se sigue el **enlace de la renovación**: la cita con `numeroCredito` = cv y `capturedCreditNumber` = cn → el perfil por cn. Entra con E3b-2, que es donde nace `capturedCreditNumber`. Orden final: numeroCredito → NumeroCliente (con un solo perfil) → enlace de la renovación. Corrige el orden de "Condiciones del Revisor para la racha".
- **Proceso:** el Implementador editó 3 archivos por script (clientNumber.types, clientNumber.mapper, credit.constants) y no como diff del IDE, contra §20. El Revisor los revisó completos. Se le informa a WD.
- **WD (2026-12-15): "acepto"** los 3 archivos editados por script (clientNumber.types, clientNumber.mapper, credit.constants) en E3b-1. Es una excepción puntual; la regla de editar solo como diff del IDE sigue en pie.

## PASA E3b-1 (Revisor, 2026-12-15)
- 5552/5552 en 3 corridas. Toolchain en 0. Sin instalaciones. Ningún esperado cambiado.
- Sigue E3b-2 (captura en el servidor, capturedCreditNumber, volver a Renovado y el enlace de la racha).
- **Cuota y primer pago en el formulario (Revisor; Arquitecto, 2026-12-15): opción (a).** Ruta privada de solo lectura `GET /api/piloto/citas/:id/renewal-quote` (requireAuth, Zod en la query: monto, plazo, desembolso de lunes a viernes; la tasa sale de la cita). Devuelve la cuota y el primer pago con **las mismas** funciones que usa la captura (`calculateWeeklyPayment`, `nextWeeklyDueDay`), sin copia en el panel. Usa el mismo límite de clics del panel. El panel la llama con retraso (debounce) al cambiar los campos. Va en E3b-2 (servidor); el uso, en E3b-3.
  - **Ajustes a la cotización (Revisor; Arquitecto):** el panel la llama solo al terminar de escribir (debounce, con su constante en `client/src/lib/limits.ts`) y lleva **su propio contador** (`rateLimitBy` con su regla y su tope en `limits.constants.ts`), para no gastar el tope de las escrituras. La cita tiene que existir (404). No se restringe por estado, porque es de solo lectura y las transiciones son libres. La respuesta solo trae cuota y fecha, sin datos personales.
- **Diseño de E3b-2 (Implementador), decisiones del Arquitecto (2026-12-15):**
  - Misma ruta PATCH de estado, con `capture` opcional en Zod estricto. Diseño de pasos a–e aprobado. `runStepsInTransaction` se extrae para reusarlo, sin copia.
  - La cotización usa su **propio** contador, no `panelClicksLimit` (corrige el diseño). Responde en cualquier estado. Cita inexistente o id inválido → el 404 que ya existe en piloto/citas.
  - **Tasa:** la de la cita, que es la que se le cotizó al cliente.
  - **Tope técnico del monto:** constante nueva `RENEWAL_AMOUNT_MAX` en limits, con TSDoc. No se reusa la de otro concepto.
  - **balance = cuota × plazo**: se mantiene lo ya decidido (L416), no null.
  - **La cita se actualiza** con el monto, el plazo y la cuota capturados.
  - Los 400 técnicos de `capture` (falta o sobra) usan el genérico `INVALID_DATA_MESSAGE`; el panel nuevo no los ve.
  - **Pendientes de WD:** ¿el monto puede pasar del límite del cliente? ¿El plazo puede ser cualquiera, o solo los plazos del cliente? Con su respuesta salen los textos de error.
  - **Decisiones del Implementador validadas (a–g):** un capture repetido se ignora; el doble clic sobre la misma cita con el mismo cn responde la cita; un cn inválido da el texto aprobado; `PROFILE_CHANGE_BY_EFFECT` pasa al mapper; `runInTransaction` se crea en utils y `runStepsInTransaction` la reusa; balance = round2(cuota × plazo); sin el crédito viejo → el 404 que ya existe. Pendientes de WD: RENEWAL_AMOUNT_MAX, RENEWAL_QUOTE, monto contra límite y plazos. Si WD acepta cualquier plazo, revisar la validación de plazo del modelo de la cita antes de guardar el capturado.
- **WD (2026-12-15), plazo:** "los plazos para la renovación se aceptan solo los que tiene asignados ese cliente, si queremos meterle algún otro plazo de esos 4 … hay que ir al panel de admin de cambiar los plazos permitidos para que lo deje" → la captura valida el plazo contra los plazos del cliente (`clientTerms`, como el bot). El texto del error va a WD.
- **WD (2026-12-15):**
  1. "si": texto aprobado → PLAZO_NO_PERMITIDO "Ese plazo no está entre los plazos del cliente. Cámbialos primero en Créditos."
  2. "aplica lo mismo, panel admin de plazos y montos permitidos para cambiarle" → el monto capturado tiene que ser > 0 y ≤ el **límite del cliente** (`limite` del perfil). Texto propuesto a WD: "El monto pasa del límite del cliente. Cámbialo primero en Créditos."
  3. Sobre los $500,000: no quedó claro. **Decisión del Arquitecto:** sin número nuevo. El tope técnico de Zod reusa la constante que ya topa el campo "límite" del catálogo, porque el monto nunca puede pasar del límite. No se crea `RENEWAL_AMOUNT_MAX`.
  4. Sobre el tope de la cotización: confundido. Se le explica con un ejemplo.
  - **Corrección del punto 3 (Arquitecto):** no existe una constante que tope el campo "límite" (el Implementador lo verificó). No se reusa la de otro concepto ni se inventa un número. En Zod, el monto es `positive().finite()` **sin .max**: el tope real es el ≤ límite del perfil, que se revisa siempre antes de escribir. No queda ningún número suelto, así que no hace falta otro límite. Un tope para el campo "límite" del CSV del piloto va a backlog.
- **WD (2026-12-15):**
  1. "si": aprobado el texto MONTO_FUERA_DE_LIMITE "El monto pasa del límite del cliente. Cámbialo primero en Créditos."
  2. "creo que si": aprobada la regla RENEWAL_QUOTE `{ windowMs: ONE_MINUTE_MS, max: 120, maxKeys: 1_000 }`, por usuario del panel. Se le explicó de nuevo en palabras simples.
- **H1 de E3b-2 (Revisor; Arquitecto, 2026-12-15):** al capturar, si el cv no tiene numeroCliente, se le pone numeroCliente = cv.numeroCredito al cv **y** al cn, en la misma transacción. Es la regla de WD de spec-56: "el numeroCredito de hoy pasa a ser el NumeroCliente". Así, el primer CSV nuevo da ACTUALIZAR y no rechaza la fila. Test de punta a punta: capturar sin numeroCliente → vista previa y aplicar del primer CSV nuevo → ACTUALIZAR, sin rechazo. Se le informa a WD.
- **Revisor, sobre reusar panelClicksLimit en la cotización:** riesgo bajo; no lo bloquea. Condiciones, si se hace: (1) quitar COMPLETOS renewalQuoteLimit y RATE_LIMIT_RULES.RENEWAL_QUOTE; (2) que el debounce del panel exista de verdad, con una constante en client/src/lib/limits.ts (~400-600 ms), lo cual se revisa en E3b-3; (3) con un 429, el formulario muestra el mensaje de siempre y no se queda "calculando". Pendiente: la respuesta de WD a A/B.
  - **Detalles del Implementador, aprobados:** (1) el perfil también recibe numeroCliente = cv.numeroCredito si no lo tenía, para que la racha lo encuentre en el paso 2; (2) cn = cv cuenta como ocupado de forma explícita. La función pura clientNumberOfRenewal es la única que convierte el número. Test: después de capturar, el comprobante tardío del cv mueve la racha del perfil.
  - **Tests, 8 casos de E3a (aprobado):** se siembran como los deja la app después de capturar y deshacer (con capturedCreditNumber puesto y renewalApplied false), sin cambiar esperados. La primera entrada con captura va en un archivo nuevo, y se agrega el caso "primera entrada sin capture → 400".
  - **Paso 3 de la racha (enlace por la cita), quitado (Arquitecto):** con el H1 es inalcanzable, porque la captura siempre le pone NumeroCliente al cv y nada de E3b se ha desplegado, así que no hay datos de antes del H1. Se quita findProfileByRenewal con su lectura. La racha queda numeroCredito → NumeroCliente. capturedCreditNumber se queda, porque sirve para volver a Renovado.

## PASA E3b-2 (Revisor, 2026-12-15)
- 5587/5587 en 3 corridas. Toolchain en 0. 28 archivos del servidor. Sin instalaciones.
- Pendiente: la respuesta de WD a A/B sobre el freno de la cotización. Si es A, va una ronda corta que quita RENEWAL_QUOTE completo.
- Sigue E3b-3: el diálogo del panel, con los textos aprobados (L441+), cotización por GET, debounce con su constante en client/src/lib/limits.ts (~500 ms) y un 429 que muestre el mensaje de siempre.
- **E3b-3, decisiones (Arquitecto, 2026-12-15):** (bloqueo) el DTO de la cita suma `capturedCreditNumber` opcional, con el type de concepto, no string suelto, en el servidor y en el schema del panel; solo sale si existe. (1) El plazo es un select con 4/8/12/16 (espejo de PLAZOS_SEMANAS en lib, con TSDoc), que empieza en el plazo de la cita; el servidor y la cotización avisan PLAZO_NO_PERMITIDO en vivo. (2) formatFechaCita suma `withYear` opcional (por defecto true) para "lun 21 dic", sin otra copia.
  - Precisiones del Revisor aceptadas. El select de los 4 plazos se queda así: la cotización ya muestra PLAZO_NO_PERMITIDO en vivo, antes de guardar, así que no hace falta mandar los plazos del cliente en el DTO.
- **WD (2026-12-15): "apruebo"** → RENEWAL_QUOTE_ERROR_MESSAGE "No se pudo calcular la cuota semanal ni el primer pago. Intenta de nuevo." El freno RENEWAL_QUOTE se queda en 120 por minuto: aprobado en "creo que si", y WD no eligió cambiarlo.

## PASA E3b-3 (Revisor, 2026-12-15): E3b COMPLETA
- 5589/5589 en 3 corridas. Toolchain del servidor y del panel en 0. Sin instalaciones.
- Deploy: spec-56 completa (E1+E2) + spec-55 E3b, juntas, servidor y panel a la vez.
- Backlog: traer los plazos del cliente en el DTO de la cita (opcional).
