# spec-23: IA para entender lo que escriben (en vez de "no te entendí") — APROBADO por WD (2026-12-08): Anthropic Haiku 5.5, activación directa

**WD (2026-12-08):** "no quiero meter el de los comprobantes, de todos modos nosotros tenemos que verificar… 2.- me parece bien, en vez del 'no entendi' que lo dirija mejor. esa parte no me disgusta. el del resumen de la conversacion lo dejaremos de lado de momento".
- Descartados: la IA para comprobantes y el resumen del chat.

## Cómo funciona hoy
- `intentsStep` (`services/incomingSteps/intents.step.ts`) detecta la intención con reglas (`detectIntent`).
- Si fuera de un flujo da `UNKNOWN` → `answerUnknown`: "Ups, no te entendí del todo…" + menú. Al 3.º seguido ofrece teléfono y atención.

## Propuesta
- **Solo donde hoy sale "no te entendí"**, fuera de un flujo y en mensajes de texto. Antes de contestar eso, se le pregunta a la IA **a cuál destino existente** corresponde el mensaje.
- **La IA solo elige de una lista cerrada; nunca escribe al cliente.** El bot manda el texto o el menú que ya existe para ese destino. Así no inventa respuestas, montos ni promesas.
  - Lista de destinos: las intenciones de hoy (requisitos, quiero crédito, pagos, horarios, sucursal, montos/plazos, confianza…), más las acciones de cliente (datos de pago, mandar comprobante), Atención personalizada y "no sé".
  - La lista exacta sale en el inventario.
- **Si la IA dice "no sé"**, falla, tarda más del tope (p. ej. 5 s) o no está configurada: el "no te entendí" de siempre, con su contador.
- **Salida estructurada** (`output_config.format` con enum) validada con Zod (§17).
- **Le llega solo el mensaje actual**, recortado a un tope en limits; sin nombre, teléfono ni historial.
- **Logs:** el destino elegido y cuánto tardó, sin el texto (§18/§22).
- **Interruptor:** si falta la variable de la llave, queda apagado sin romper nada, como los eventos de Meta. Al arrancar se loguea "IA activada/desactivada".
- **Anti-abuso:** tope de consultas por número y ventana (reusar `rateLimit`).

## Decisiones de WD pendientes
1. **Proveedor y librería:** el SDK oficial de Anthropic (`@anthropic-ai/sdk`), versión pinneada. Necesita OK de WD (§13).
2. **Modelo:** Claude Opus 5.5 (el más preciso) o Claude Haiku 5.5 (más barato).
3. **Privacidad:** el texto del mensaje sale a Anthropic. El aviso de privacidad debe cubrir el uso de un proveedor de IA; se revisa la retención de datos de la cuenta API.
4. **Variable nueva** `ANTHROPIC_API_KEY`: WD la agrega en Render (nunca la pega en el chat).

## Preguntas de WD (2026-12-08): "dame otras opciones… se imparcial", costo y abuso
- **Proveedor intercambiable:** la IA va detrás de un contrato (como §16), así que cambiar de proveedor es cambiar un adaptador.
- **Selección por prueba, no por preferencia:** se toman mensajes reales que hoy dieron "no te entendí", anonimizados (sin nombre ni números), y se prueban 2-3 proveedores. Gana el que más acierte con su costo.
- **Candidatos** (precios de agregadores, dic 2026; verificar en las páginas oficiales):

| Proveedor y modelo | Entrada / salida por millón de tokens |
|---|---|
| Anthropic Claude Haiku 5.5 | $0.10 / $0.50 |
| OpenAI GPT-6 Luna | $0.10 / $0.50 |
| Google Gemini 3.1 Flash-Lite | $0.25 / $1.50 |
| Anthropic Claude Opus 5.5 (referencia de precisión) | $4 / $20 |

- **Abuso:**
  - la IA solo devuelve un destino de la lista (enum validado con Zod) y nunca texto para el cliente; una pregunta fuera de tema da "no sé", y el cliente recibe "no te entendí";
  - un intento de manipularla ("ignora tus instrucciones…") en el peor caso manda a un menú equivocado;
  - además: tope de largo del mensaje, tope de consultas por número y ventana (`rateLimit`), límite de gasto mensual en la consola del proveedor y el interruptor de apagado.

## Estándar de la industria y cómo medir (Arquitecto, 2026-12-08), a pregunta de WD
WD: "como sabemos que este es lo mejor para nuestro embudo? no me investigaste ningun estandar de la industria".

**Hallazgos** (fuentes en su mayoría de proveedores, direccionales; no se encontró un estándar específico de crédito o cobranza):
- **Modelo híbrido:** primero reglas y flujos, la IA solo como respaldo. Un reporte 2026 (n=487) da +12 puntos de contención frente a solo IA. Es el diseño de este spec.
- **Tasa de "no entendí":** meta < 10%, excelente < 5%. Arreglar los 10 temas más frecuentes de "no entendí" suele bajarla 30-50%.
- **Escalar a una persona tras 2-3 fallas seguidas:** ya existe (al 3.º, spec-14).
- **Revisión semanal** de los "no entendí" más comunes.
- **Medir la precisión** contra ejemplos etiquetados, no a ojo.

**Plan propuesto:**
1. **Medir hoy:** el % de mensajes que terminan en "no te entendí" y sus temas más frecuentes.
2. **Lo barato primero:** los temas repetidos se resuelven con reglas, sin IA.
3. **Prueba fuera de línea:** 50-100 mensajes reales anonimizados, etiquetados por WD, contra 2-3 proveedores; se compara la precisión.
4. **Modo sombra:** la IA corre en silencio y registra su elección, mientras el cliente sigue recibiendo "no te entendí". WD revisa una o dos semanas.
5. **Se activa** si la precisión pasa la meta que fije WD.
- **Indicadores:** % de "no entendí", % que llega a Atención y la conversión del embudo, que no debe bajar.

## Aprobación de WD (2026-12-08, vía su sesión whatsbothook-2b)
- WD aprueba la propuesta y da OK al **paso 1 (medir)**: solo lectura y sin datos personales en el reporte. Los pasos 2 a 5 necesitan su OK cuando lleguen.
- **WD sobre los datos personales:** "el bot no pide CURP, INE ni nada parecido", así que no ve datos personales que se puedan filtrar a los proveedores de IA en la prueba del paso 3.
- **Nota del Arquitecto:** aun así, el texto libre puede traer nombres, teléfonos, números de crédito o direcciones que el cliente escriba por su cuenta. Por eso el reporte y la muestra del paso 3 tapan los dígitos (# en lugar de números) y nunca llevan el waId.

## Paso 1: reporte de "no te entendí" (diseño, para despachar)
- **Script de solo lectura** `server/src/scripts/unknown-messages-report.ts`, con el mismo patrón que los scripts `migrate:*` (npm script `report:unknown`). WD lo corre con su propio entorno; ningún agente lee el .env.
- **Fuente:** los mensajes salientes con el texto `UNKNOWN_INTENT_TEXT` (y los del 3.º, `sendUnknownEscalation`). Para cada uno, el último mensaje entrante de texto de esa misma conversación justo antes.
- **Salida (archivos locales, no se suben al repo):**
  1. **Resumen:**
     - por semana, el total de mensajes de texto entrantes, cuántos terminaron en "no te entendí" y el %;
     - cuántos llegaron al 3.º (escalamiento).
  2. **Muestra anonimizada** (CSV): el texto del entrante con los dígitos tapados y el largo recortado (tope en limits), la fecha (solo el día) y si era cliente o no.
     - Sin waId, nombre ni teléfono.
     - Con una columna vacía `destino_correcto` para que WD la etiquete en el paso 3.
- **Prohibido:** escribir en la BD; poner PII en logs; usar un `.lean()` sin tipar (§1).
- El script no abre ninguna ruta ni puerto (§23).
- **Cita textual de la aprobación del paso 1** (mensaje de la sesión de WD, whatsbothook-2b, 2026-12-08): "WD aprueba la propuesta de spec-23 (IA en lugar de "no te entendí") y da OK para empezar por el paso 1: medir cuántos mensajes terminan hoy en "no te entendí" y de qué temas, en solo lectura y sin datos personales en el reporte. … Los pasos 2 a 5 siguen requiriendo su OK cuando lleguen."

## Paso 1: precisiones del Arquitecto (a pregunta de Tests, 2026-12-08)
- **(a) Semana:** empieza en lunes, en hora de México (`America/Mexico_City`). La etiqueta es la fecha del lunes en `YYYY-MM-DD`.
- **(b) Escalamiento (3.º):** cuenta en los dos lados. Está en "terminaron en no te entendí", porque el mensaje no se entendió, y además en "llegaron al 3.º".
- **(c) Cliente:** existe un `Credit` con ese `waId`, la fuente de verdad de spec-16. No se usa `clienteVerificado` ni el piloto.
- **(d) Recorte:** a `UNKNOWN_REPORT_MAX_TEXT_LENGTH = 300` caracteres (en limits), con "…" al final si se cortó.
- **(e) Tapar dígitos:** se tapan las secuencias de **4 o más dígitos**, cada dígito por "#": teléfonos, números de crédito, montos y cuentas. Los números cortos ("2 fotos", "a las 5") se quedan, porque ayudan a entender el mensaje y no identifican a nadie. La regex va en utils/ con TSDoc (§4); antes de crearla, revisar con grep si ya existe una parecida (logger.ts tapa 10+).
- **(d) Exacto:**
  - con ≤ 300 caracteres el texto queda igual, sin "…" (300 exactos también);
  - con ≥ 301, los primeros 300 más "…", 301 en total. Se recorta después de tapar los dígitos.
  - Se cuentan code points, no unidades UTF-16, para no partir un emoji.

## Paso 1: decisiones del Arquitecto sobre el inventario (2026-12-08)
Se aprueba el inventario (identificación por texto exacto y prefijo, el aggregate con `$lookup` al entrante anterior, el patrón de los scripts `migrate:*`, los archivos nuevos), **con estas correcciones al spec**:
- **Tapar dígitos:** NO cada dígito. Solo las secuencias de **4 o más**, cada dígito por "#" (precisión e). La regex con nombre va en utils/normalize.ts con TSDoc.
- **Recorte:** `UNKNOWN_REPORT_MAX_TEXT_LENGTH = 300` por code points, con "…" si se cortó ("(d) Exacto"). No 200, ni `.slice` sobre UTF-16.
- **Cliente:** existe un `Credit` con ese `waId` (precisión c, spec-16), no `ClienteCredito`. El `$lookup` va a `credits` por `waId`, que está indexado. La aclaración "cliente al momento de correr el script" va en el encabezado del resumen.

Decisiones:
1. **Salida:** `--out <carpeta>` obligatorio; sin él, el script se niega y muestra el uso. Además se niega si la carpeta resuelta queda dentro del repo.
2. **Muestra:** los más recientes, hasta `UNKNOWN_REPORT_SAMPLE_MAX_ROWS = 500` (en limits). Solo entrantes `type: "text"`; los demás tipos cuentan en el resumen, con su columna `tipo`.
3. **Ventana de emparejamiento:** `UNKNOWN_REPORT_REPLY_WINDOW_MS = 10 min`, en limits.
4. **Opcional `--since YYYY-MM-DD`:** aprobado.
5. **El encabezado del resumen avisa** que antes del 2026-12-07 no se puede medir "llegó al 3.º".
6. **server/.gitignore:** se corrige la línea pegada `*.suoclient/.gitignore`, separándola en sus dos reglas. Es un arreglo mecánico; WD lo ve en el diff.
7. **Escribir el CSV:** pieza genérica, consultada con el especialista en librerías (§13). Pendiente su reporte y, si es una librería, el OK de WD.
- **7. CSV, decidido (especialista en librerías, 2026-12-08): se hace en casa.**
  - **Por qué no una librería:** csv-stringify no protege contra fórmulas de Excel y papaparse no es ESM. Son pocas líneas de lógica estable (RFC 4180). No se instala nada y no hace falta el OK de WD para una librería.
  - **Dónde:** `serializeCsv(input: CsvSerializeInput): string` en el `server/src/utils/csv.ts` que ya existe. Reutiliza `BYTE_ORDER_MARK`. Los types van en types/ (antes de crearlos, grep de csv.types).
  - **Reglas:**
    1. toda celda va entre comillas dobles;
    2. cada `"` se duplica, con `replaceAll`, sin regex;
    3. las celdas se separan con `,` y toda fila termina en `\r\n`, incluida la última; los saltos de línea dentro de una celda se dejan tal cual;
    4. el archivo empieza con el BOM, sin la línea `sep=`;
    5. las celdas de texto que empiezan con `= + - @ \t \r` llevan un `'` adelante (inyección CSV, OWASP), con ese conjunto como constante con nombre en utils/; los números (`number`) no;
    6. no se aceptan null ni undefined (el type lo impide);
    7. el texto no se recorta ni se normaliza;
    8. la escritura del archivo (`fs.writeFile` en utf8) va en el script, no en utils/.
  - **Una tabla sin filas** devuelve solo el BOM.
  - **Ojo:** `parseCsv` no sirve para releer celdas con saltos de línea, así que ningún test debe escribir con `serializeCsv` y leer con `parseCsv`.
  - **Casos de prueba:** los del reporte del especialista (texto simple, coma, comillas, `"` solo, `\n` y `\r\n` en la celda, emojis compuestos, celda vacía, cada carácter de fórmula, `=HYPERLINK("…")`, `a=b` sin apóstrofo, -3, 0 y 12.5 como números, el archivo completo y el vacío).
- **Aprobado por el Arquitecto, lo que Tests fijó sin fuente escrita:**
  1. los mensajes de rechazo de los argumentos y la línea de uso, como están (herramienta interna de WD);
  2. los encabezados del resumen, las columnas de la muestra en orden (fecha, texto, cliente, destino_correcto) y "sí"/"no" en la columna cliente;
  3. el % con 1 decimal (1 de 3 → 33.3); sin entrantes en la semana, la celda del % va vacía.
- **Formato:** si WD pide otro al usar el reporte, se cambia en una tarea chica.

## ✅ Paso 1: PASA FINAL del Revisor (2026-12-08)
- **Resultados:** 3666/3666 ×3; typecheck, deps y build en 0. Solo lectura y sin PII.
- **Lo corre WD:** `cd server && npm run report:unknown -- --out ~/Desktop/reporte-no-entendi`, con `--since` opcional.
- **Siguiente:** con el resultado, WD decide el paso 2 (resolver con reglas los temas repetidos) y etiqueta la muestra para el paso 3.
- **Barrida pendiente:** la regla `client/.gitignore` dentro de server/.gitignore no hace nada (legado).

## Decisión de WD: saltarse la medición (2026-12-08)
- **Cita** (vía whatsbothook-2b): "WD responde: no necesita los porcentajes ni el reporte de medición; quiere implementar ya la IA en lugar del "no te entendí"."
- **Pasos que se saltan:** el 2 (reglas) y el 3 (prueba de proveedores con muestra etiquetada). El reporte del paso 1 queda disponible por si se quiere usar después.
- **Proveedor:** se elige con la evaluación del especialista en librerías y con criterios públicos (salida estructurada, privacidad, costo y latencia), no con una prueba propia.

## Propuesta de camino corto (Arquitecto, 2026-12-08), pendiente del OK de WD
**Evaluación del especialista en librerías** (imparcial, con fuentes oficiales, 2026-12-08):
- **1.ª opción: OpenAI `openai@7.71.0` (pinneada), modelo `gpt-6-luna`** con `reasoning.effort: "none"`, salida estructurada `strict` con el enum, `timeout: 5000` y `maxRetries: 0`.
  - Latencia medida por un tercero: 1.15 s.
  - Costo: ≈ $0.08 USD por 1,000 llamadas.
  - 0 dependencias transitivas, sin avisos de seguridad, tope de gasto duro, no entrena con los datos y retiene ≤30 días.
  - **Condición:** el servidor en Render debe correr Node ≥22.
- **2.ª opción: Anthropic `@anthropic-ai/sdk@1.18.0`, `claude-haiku-5-5`** con el razonamiento apagado.
  - Mismo precio, el tope de gasto más firme (créditos prepagados) y no pide versión de Node.
  - No hay medición independiente de su latencia con el razonamiento apagado.
- **Descartada: Gemini 3.5 Flash-Lite.** Su latencia (≈5 s) queda al límite, cuesta de 3 a 4 veces más, retiene 55 días, trae los logs encendidos por defecto y arrastra unas 30 dependencias.

**Diseño:**
- El LLM va detrás de un port propio (`IntentClassifierPort`), así cambiar de proveedor es cambiar un adaptador.
- Un timeout, un error, un rechazo o una respuesta fuera del enum terminan en `NO_SE`, y el cliente recibe el "no te entendí" de siempre con su contador.
- **Encendido:** con la variable de la llave puesta; sin ella, apagado. Al arrancar se loguea "IA activada/desactivada".
- **Anti-abuso:**
  - solo mensajes de texto fuera de un flujo, recortados a 300 caracteres;
  - tope de consultas por número y hora (`rateLimit`, en limits);
  - tope de gasto mensual en la cuenta del proveedor.
- **Logs:** el destino elegido y cuánto tardó, sin el texto.
- **Lista de destinos:** el Arquitecto la propone con descripción y ejemplos, a partir de las intenciones y acciones que ya existen. WD la aprueba antes de despachar.

**Decisiones de WD pendientes:**
1. el proveedor;
2. el OK para instalar la librería con su versión exacta;
3. activación directa o modo sombra corto;
4. el tope por número;
5. la lista de destinos.

**Tareas de WD:**
- confirmar la versión de Node en Render;
- crear la cuenta y poner un tope duro de gasto;
- poner la llave en Render (y en su .env para local);
- revisar que el aviso de privacidad mencione proveedores de IA.

## Decisión de WD: proveedor (2026-12-08)
- **Cita** (vía whatsbothook-2b): "WD decide: proveedor Anthropic (Claude Haiku 5.5)."
- Modelo `claude-haiku-5-5` con el razonamiento apagado. La librería `@anthropic-ai/sdk@1.18.0` está pendiente del OK de instalación.

## Lista de destinos propuesta (pendiente del OK de WD)
Cada destino ejecuta algo que **ya existe** en el bot.

| Destino | Qué hace el bot | Descripción para la IA | Ejemplos |
|---|---|---|---|
| QUIERO_CREDITO | entra al flujo de prospectos (el botón "Quiero un crédito") | quiere pedir un crédito o préstamo | "me pueden prestar", "ocupo un préstamo pa mi negocio" |
| REQUISITOS | manda el texto de requisitos | pregunta qué papeles o condiciones piden | "q ocupo para el credito", "piden aval?" |
| MONTOS_PLAZOS | manda el texto de montos | pregunta cuánto prestan, a cuántas semanas, cuánto se paga | "hasta cuanto dan", "cuanto pago a la semana" |
| COMO_FUNCIONA | manda el texto de cómo funciona | pregunta cómo funciona el crédito o el proceso | "como es el tramite", "como le hago" |
| CONFIANZA | manda el texto de quiénes somos | duda si es real, si es fraude, quiénes son | "es seguro?", "no es estafa?" |
| HORARIOS | manda el texto de horarios | pregunta a qué hora atienden | "a q hora abren", "atienden sabado?" |
| SUCURSAL | manda el texto de la sucursal | pregunta dónde están o la dirección | "donde estan ubicados", "tienen oficina en leon?" |
| DATOS_PAGO | lo mismo que el botón "💳 Datos para pagar" | quiere saber a dónde pagar, la cuenta, la CLABE, la referencia o cuánto debe | "a q cuenta deposito", "pasame la clabe" |
| YA_PAGUE | lo mismo que el botón "🧾 Ya pagué" (pide el comprobante) | dice que ya pagó o quiere mandar su comprobante | "ya deposite en oxxo", "te mando mi ticket" |
| ATENCION | entra a Atención personalizada | pide hablar con una persona, o tiene una queja o un problema que el bot no resuelve | "quiero hablar con alguien", "me cobraron de mas" |
| SALUDO | manda el menú principal | solo saluda o agradece, sin pedir nada | "buenas tardes", "ok gracias" |
| NO_SE | "no te entendí" de siempre | cualquier otra cosa, o si no está claro | "como ves esta linea de codigo", "jajaja" |

- **Dónde vive:** las instrucciones y la lista viven en el código, en un archivo de constantes (`shared/`), versionado en git. La IA no aprende sola ni guarda nada entre mensajes.
- **Cómo se cambia:** WD pide el cambio ("agrega este ejemplo" o "este mensaje debió ir a X"). Sigue el flujo normal: spec → implementador → revisión → OK de WD → deploy.
- **Cómo se detecta un error:** el log de cada consulta guarda el destino y cuánto tardó, sin el texto. Además, en la conversación del panel se ve qué contestó el bot.

## ✅ Aprobado por WD para construir (2026-12-08)
- **Cita:** "1.- si, 2.- si, 3.- revioosamos a la semana. 4.- si". Respuesta a: (1) la lista de 12 destinos, (2) instalar la librería oficial de Anthropic, (3) directo con revisión a la semana, (4) tope de 10 consultas por hora por persona.
- **Librería:** `@anthropic-ai/sdk@1.18.0`, pinneada exacta. La instala el Implementador y el Revisor verifica la versión y `npm audit`.
- **Modelo:** `claude-haiku-5-5` con `thinking: {type: "disabled"}` y effort ≤ high; sin `temperature` ni `top_p`. Salida estructurada (`output_config.format`) con el enum, validada con Zod (§17). Cliente con `timeout: 5000` y `maxRetries: 0`. OpenTelemetry apagado (`openTelemetry: false`, si el SDK lo expone).
- **Límites en limits.constants:**
  - `AI_ROUTER_TIMEOUT_MS = 5000`;
  - `AI_ROUTER_MAX_TEXT_LENGTH = 300`;
  - `AI_ROUTER_MAX_CALLS_PER_HOUR = 10` por número.
- **Variable:** `ANTHROPIC_API_KEY`, opcional y leída en config/env.ts. Sin ella la IA queda apagada, con el log "IA activada" o "IA desactivada" al arrancar. Ningún agente toca `.env*`; WD la agrega en Render y en su `.env`.
- **Activación directa.** Revisión con WD a la semana del deploy: qué destinos eligió (desde los logs) y casos mal enviados.
- **Arquitectura:**
  - `IntentClassifierPort` (type) con un adaptador de Anthropic;
  - la lista de destinos, las descripciones y los ejemplos en `shared/` como constantes;
  - el prompt armado por un mapper puro;
  - el mapeo destino → acción existente, sin duplicar handlers (§6);
  - solo se llama donde hoy sale "no te entendí" (fuera de un flujo, texto). Un `NO_SE`, un error, un timeout o el tope por número terminan en el `answerUnknown` de siempre, con su contador.
- **Logs:** el destino y los ms, sin el texto ni el waId.
- **Tareas de WD:**
  - crear la cuenta en la consola de Anthropic, cargar créditos y poner un tope de gasto mensual (~$10 USD);
  - crear la llave y ponerla en Render como `ANTHROPIC_API_KEY`;
  - revisar el aviso de privacidad.
- **Precisiones del Arquitecto, a pregunta de Tests (2026-12-08):**
  - **(a) QUIERO_CREDITO:** se comporta igual que E30 "solicitud". Se reutiliza `askedToApply`: un no cliente entra a prospectos y un cliente registrado va al menú principal (WD, spec-12).
  - **(b) Tope de 10 por hora:**
    - cuenta **cada llamada** a la IA, incluidas las que fallan, tardan o dan NO_SE, porque el costo y el abuso son por llamada;
    - la ventana es **fija**: empieza con la 1.ª llamada y dura 1 hora;
    - se guarda de forma **atómica en Mongo**, por número, para que sobreviva a un reinicio y no dependa de la memoria del proceso;
    - `rateLimitByKey` no sirve tal cual, porque es un middleware HTTP;
    - el Implementador propone en el inventario dónde se guarda: en `Conversation`, sin PII, o en una colección propia.
  - **(c) Contador de "no te entendí":** cuando la IA dirige a una acción (no NO_SE), se reinicia igual que con un mensaje que las reglas sí entienden. NO_SE, un error, un timeout o el tope suman al contador como hoy.
- **Tope por número: rateLimit no se toca (Arquitecto, 2026-12-08).**
  - `middleware/rateLimit.ts` es legado de spec-15: su `Bucket` está en APPROVED_DEBT y no tiene `*Input`. Extraer algo de ahí lo deja tocado y obliga a corregirlo completo, lo que agranda esta tarea.
  - Si hace falta una pieza pura de ventana o de tope, se escribe nueva en utils/, con `*Input` y TSDoc. El contador de la IA vive en Mongo, atómico.
  - **Deuda anotada:** cuando se limpie rateLimit en su tarea, que adopte esa pieza de utils. Hasta entonces, la coincidencia de lógica es aceptada y está documentada aquí.

## Inventario de construcción: decisiones del Arquitecto (2026-12-08)
Se aprueba el inventario del Implementador:
- el enganche en `answerIntent` → `answerUnknownText`, dentro de intents.step;
- el mapa destino → acción con funciones que ya existen: `replyWithIntent`, `askedToApply`, `mainMenuHandled`, `enterAttention`, `answerUnknown`;
- los archivos nuevos: types, shared, mapper del prompt, schema, adaptador y service;
- la variable opcional y el log de arranque.

**Correcciones:**
- **El tope NO usa memoria y NO toca `middleware/rateLimit.ts`** (ver "Tope por número: rateLimit no se toca"). El contador va en `Conversation` con dos campos sin PII, `aiRouterWindowStartedAt: Date` y `aiRouterCalls: number`.
  - Se actualiza con una sola escritura atómica: un `findOneAndUpdate` con pipeline que abre una ventana nueva si no hay o si venció (`AI_ROUTER_RATE_WINDOW_MS`), y si no, suma 1 solo si va por debajo de `AI_ROUTER_MAX_CALLS_PER_HOUR`.
  - El resultado dice si se permitió.
  - La decisión de la ventana, si se separa, va como pieza pura nueva en utils/.
  - Sobrevive a reinicios y deploys.

**Decisiones:**
1. **Thinking:** `{type: "disabled"}` con effort `"low"`, como dice el spec, por latencia: es una clasificación de una palabra. `AI_ROUTER_MAX_OUTPUT_TOKENS = 256`.
2. **DATOS_PAGO y YA_PAGUE:** opción (a), `handlePilotoPaymentButton`. Atiende al cliente ligado sin pedirle nada y al no ligado lo lleva al menú de cliente. cliente.flow.ts no se toca.
3. **Regla en dependency-cruiser: sí.** `@anthropic-ai/sdk` solo se importa desde el adaptador; es la frontera del proveedor (espíritu §16).
4. **Tapar dígitos antes de mandar a Anthropic: sí.** `maskLongDigitRuns` (secuencias de 4 o más) y luego el recorte a 300. Es minimización de datos (§18).
5. **.env.example:** ningún agente lo toca. El Arquitecto le pasa a WD el nombre `ANTHROPIC_API_KEY` (ya se lo pasó).
6. **Rechazo, `max_tokens`, `parsed_output` null o cualquier error del SDK** → NO_SE, con un log seguro (`toSafeErrorFields`) sin el texto.
- **Tope, versión final (Arquitecto, 2026-12-08):**
  - **Dónde se guarda:** en Conversation, con dos campos: `aiRouterWindowStartedAt: Date | null` (default null) y `aiRouterCalls: number` (default 0, min 0). No se crea una colección propia.
  - **El pipeline del update:** va en `services/aiRouterLimitPipeline.ts` (§15, puro y testeable).
  - **La comparación `calls <= max`:** se queda dentro del service. No se crea `utils/fixedWindow.ts`, porque es una línea sin regex ni transformación reutilizable.
  - **Cada llamada cuenta**, también las que pasan del tope. La ventana es fija. Sin conversación → NO_SE.
  - **El reinicio de "no te entendí"** ya lo hace `incomingMessage.service.ts:86` cuando el paso devuelve HANDLED. No se agrega una segunda llamada.
- **IMPL LISTO (2026-12-08).** Desviaciones aceptadas por el Arquitecto:
  - **(1)** Los destinos quedan en `shared/aiRoutes.constants.ts`, aparte de `aiRouter.constants.ts`, para cortar un ciclo constants ↔ types. Es el mismo patrón que intent/intentReplies.
  - **(2)** Los 2 campos de Conversation van sin default: quedan ausentes hasta que se escriben, igual que en spec-20. El pipeline los lee con `$ifNull`.
  - **npm audit:** los mismos 12 avisos del legado, ninguno nuevo por el SDK.
- **Revisión de producción sin bloqueantes. Decisiones del Arquitecto sobre las notas:**
  - **(1)** `takeAiRouterCall` lleva `{ timestamps: false }`, el mismo criterio que la cola (A5a): un contador técnico no mueve `updatedAt`.
  - **(2)** Los campos sin default quedan aprobados (ver "IMPL LISTO").
- **Decisiones del Arquitecto a pregunta de Tests (2026-12-08):**
  1. **Log de arranque:** queda el texto del código, más claro: "IA para entender mensajes activada" / "IA para entender mensajes desactivada". El spec se corrige con esto.
  2. **(a)** Sin Conversation → NO_SE, logueado como "en el tope". Aprobado.
  3. **(b) El adaptador valida él mismo** (§17, defensa propia): pasa `parsed_output` por `aiRouteSchema.safeParse`, y si no pasa → FAILED `INVALID_OUTPUT`. Así no se depende de cómo valide el SDK por dentro.

## ✅ Construcción: PASA FINAL del Revisor (2026-12-08)
- 3734/3734 ×3; typecheck, deps (con la regla `anthropic-sdk-only-in-adapter`) y build en 0. npm audit igual a la línea base.
- **WD:**
  - antes de activarla: cuenta en la consola de Anthropic con tope de gasto (~$10 USD), `ANTHROPIC_API_KEY` en Render y revisar el aviso de privacidad;
  - al desplegar: confirmar el log "IA para entender mensajes activada";
  - pruebas manuales;
  - revisión a la semana con los logs "IA eligió destino".
- **En producción (2026-12-08):** WD confirmó la IA funcionando ("listo, estuvo bien"). El primer intento falló con 400 porque la llave no pertenecía a un workspace; se resolvió con una llave creada dentro de un workspace, sin cambio de código. **Revisión con WD: ~2026-12-15.**
