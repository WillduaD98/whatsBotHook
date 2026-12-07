# Spec-13: frases de campaña (exactas)

**Estado:** PASA (Revisor, 2026-12-07, después de la corrección). Aprobado por WD (2026-12-07). Implementador `whatsbothook-cd`, Tests `whatsbothook-fe` y Revisor `whatsbothook-ed`.

## Por qué
Los anuncios de Meta (Clic a WhatsApp) prellenan un mensaje como "¡Hola! Quiero APLICAR para un Crédito TandaYa". Hoy una palabra de campaña (spec-06) es **una sola palabra** (3–20 caracteres) y solo se reconoce si el mensaje **completo**, compactado, es igual a ella. El mensaje del anuncio no coincide: el cliente no entra directo al flujo de prospectos ni se cuenta para la campaña.

## Decisión de WD
- WD (2026-12-07): "las palabras las quiero cambiara frases, al parecer estan llegando de los adds como: ¡Hola! Quiero APLICAR para un Crédito TandaYa".
- WD descartó "contiene la frase" (opción B): "no me gusta la opcion B, por que si durante el flujo dice 'como aplico' o 'como aplicar' lo va a contar como parte de la campana".
- WD aprobó (2026-12-07): "si, A con 120". Es decir, **frase exacta** y **120 caracteres** como máximo.

## Regla
- El catálogo acepta **palabras o frases**: letras, números, espacios y signos.
- **Se reconoce solo si el mensaje completo es igual a la frase** después de normalizar ambos con `toCompactText` (`utils/normalize.ts`): sin acentos, sin mayúsculas, sin espacios ni signos. Es la misma comparación de hoy. Ejemplos con "¡Hola! Quiero APLICAR para un Crédito TandaYa":
  - "hola quiero aplicar para un credito tandaya" → sí;
  - "¿cómo aplico?" → no;
  - "Buenas, ¡Hola! Quiero APLICAR…" → no.
- Las palabras sueltas que ya existen siguen funcionando igual.
- **Largo:** mínimo 3 y máximo **120** caracteres, contados sobre la forma compactada. El tope vive en `shared/limits.constants.ts` (§4). Hoy está en `shared/campaign.constants.ts`; como ese archivo se toca, se muda.
- **Reservadas:** se mantiene el rechazo de una frase cuya forma compactada sea igual a una reservada (MENU, CLIENTE, RETOMAR…). Antes de editar, el Implementador revisa qué reglas de la escalera corren **antes** de la de campaña y comparan por "contiene" o "empieza con" (p.ej. `asksForInformation`, `startsWithSoloWord`, la salida al menú). Si alguna puede ganarle a una frase registrada, lo reporta para decidir.
- **Duplicados:** dos frases que compactan igual son la misma: la segunda se rechaza como DUPLICATE.
- **Cómo se guarda y se muestra (decisión técnica del Arquitecto):** hoy `keyword` se guarda ya compactada en MAYÚSCULAS, lo que en una frase se vería ilegible en el panel. Se guarda la frase **tal como la escribió el operador** para mostrarla, y aparte su forma compactada para comparar y evitar duplicados (índice único).
  - Las palabras que ya existen deben seguir funcionando y mostrándose igual. El Implementador propone cómo hacerlo sin perder datos ni el conteo de prospectos por palabra.
  - Si hace falta migrar datos, se lleva a WD antes de hacerlo.
- **Panel (`client/`):** el formulario de alta acepta frases de hasta 120 caracteres, con el tope en `client/src/lib/limits.ts`, y los mensajes de rechazo se actualizan: ya no dicen "una sola palabra". La tabla muestra la frase tal como se escribió.

## Librerías evaluadas (especialista, 2026-12-07)
| Pieza | Candidatas | Decisión |
|---|---|---|
| Normalizar | `toCompactText` propio, remove-accents 0.5.0 | Propio, ya existe (§6). |
| Comparación exacta | — | Propio: es una línea. |
| "Contiene" | — | Descartado por WD. |
| Tolerancia a cambios (fuzzy) | leven 4.1.0 (MIT, ESM, 0 dependencias), fastest-levenshtein, fuse.js, string-similarity (deprecada) | No en esta spec. Si algún día se quiere, leven 4.1.0 pinneada. |

Conclusión: **ninguna librería nueva.**

## Proceso
Tests fija primero cómo funciona hoy (alta, validación, reconocimiento y conteo) → el Revisor toma su foto → el Implementador manda su inventario en solo lectura → OK del Arquitecto → edición → Tests → Revisor.

**Cambio de comportamiento aprobado:** solo que el catálogo acepte frases y que se reconozcan cuando el mensaje completo es igual a la frase. Lo demás no cambia.

## Después: RECHAZADO por WD (2026-12-07)
WD: "si a todo menos a agergar el plan de t area de leer la etiqueta del anuncio que manda meta, despues de esta". No entra al plan. Queda solo como nota técnica:
Leer los datos del anuncio que Meta manda en el webhook (`referral`: id, título y texto del anuncio, `ctwa_clid`) para ligar cada anuncio a una campaña sin depender del texto. La documentación oficial lo confirma para mensajes que vienen de un anuncio de Clic a WhatsApp (developers.facebook.com, webhooks/reference/messages/text). Falta confirmar con un clic real si llega solo en el primer mensaje.

## Inventario del Implementador (2026-12-07) y decisiones
**Decidido por el Arquitecto (técnico o por regla):**
- **Guardado sin migración:**
  - `keyword` se queda como la llave compactada en MAYÚSCULAS, con el mismo índice único. No cambian el reconocimiento, `CampaignTouch` ni el conteo.
  - Campo nuevo opcional `phrase`: la frase tal como se escribió, con trim. Se guarda con `$setOnInsert` al dar de alta; en la semilla, `phrase` es la misma palabra.
  - El DTO muestra `phrase ?? keyword`, así que las palabras viejas se ven igual. `CampaignKeywordPhrase` es un type con nombre.
- **INVALID_CHARS desaparece:** ahora se aceptan espacios y signos. Un texto sin letras ni números ("!!!", solo emojis) da TOO_SHORT.
- **Tope de 120:** se cuenta sobre **el texto tal como se escribe**, espacios y signos incluidos. Es lo que WD tiene en mente al decir "120" y lo que limita el input del panel (`maxLength`). El mínimo de 3 se cuenta sobre la forma compactada, para que haya letras o números. No se agrega un segundo tope.
- **Constantes a `limits.constants.ts`** (§4): `CAMPAIGN_KEYWORD_MIN_LENGTH`, `CAMPAIGN_KEYWORD_MAX_LENGTH` y `CAMPAIGN_KEYWORD_CACHE_TTL_MS`. En `client/src/lib/limits.ts` van los dos de largo.
- **Zod en los bodies de alta y de activar** (`schemas/campaignKeyword.schema.ts`): el mapper se toca y se corrige completo (§17). Se mantienen los mismos mensajes y códigos 400.
- **Dato:** el conteo de campaña corre antes de la escalera (`incomingMessage.service`). Una frase registrada siempre cuenta, aunque otra regla gane la ruta.

**APROBADO POR WD (2026-12-07):** "si a todo menos a agergar el plan de t area de leer la etiqueta del anuncio que manda meta, despues de esta". Se aprueban los tres puntos siguientes.
- **Textos de rechazo del panel**, propuestos por el Arquitecto: "La palabra o frase debe tener al menos 3 letras o números" / "La palabra o frase debe tener como máximo 120 caracteres" / "Esa palabra o frase ya la usa el bot para otra cosa; elige otra" / "Esa palabra o frase ya existe en el catálogo".
- **P2. Frases que otra regla anterior del bot atendería primero:**
  - frases con "cliente" van al menú de cliente;
  - frases con "retomar" mandan el texto de retomar;
  - frases que empiezan con "Solo…" piden usar los botones;
  - frases que son solo números;
  - "renovar" y "regresar al menú", exactas.

  Aprobado (a): rechazarlas al dar de alta como RESERVED (mismo texto de reservada), reusando las mismas funciones de la escalera (§6), sin duplicar lógica ni regex.
- **P5. Panel de prospectos:** hoy muestra la llave compactada de la campaña. Aprobado: mostrar la frase, buscándola por la llave y con la llave como respaldo.

**P2, movimiento por capas (decisión técnica del Arquitecto, 2026-12-07):** isClienteText y sus regex pasan de services/router.service.ts a utils/textPatterns.ts, con `TextInput` y sin reexportar. router.service solo pierde esas 3 piezas: no se corrige completo, porque es código que reemplaza el flujo nuevo (regla de WD 2026-12-01). isResumeCommand, isSoloPrefixText e isTakenByEarlierRule van a mappers/incomingText.mapper.ts. keywords.step y menuShortcuts.step se corrigen completos. El bot se comporta igual.

## Corrección después del NO PASA (2026-12-07)
Aprobado por WD: "si a las dos".
1. Se quita la señal `acceptedPrivacy`, que nadie usa: sale de `IncomingTextSignals` y de `readTextSignals`, y `privacy.constants.ts` vuelve a como estaba. El usuario no nota ningún cambio. Tests cambia `incomingText.mapper.test.ts`: la línea 67 y los casos de las líneas 80 a 93.
2. El placeholder del formulario de campañas queda como "Nueva palabra o frase". El texto de ayuda de abajo se aprueba tal como está: "Una palabra o frase de hasta {MAX} caracteres, con al menos {MIN} letras o números. Cuenta solo si el mensaje completo es igual a la frase (sin importar acentos, mayúsculas, espacios ni signos)."
