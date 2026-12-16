// Límites numéricos del servidor en un solo lugar (CLAUDE.md §4): cada uno con su nombre y para qué sirve. Se creó
// con spec-10 (cobertura configurable); los límites que hoy viven en otros archivos se mueven aquí en su tarea propia
// (deuda de spec-09).

// --- Sesión del panel ---

/**
 * Largo máximo del usuario del login y dentro del token del panel: el mismo 64 de la regla de usuarios
 * (`isValidUsername` en utils/authFormat.ts).
 */
export const MAX_AUTH_USERNAME_LENGTH = 64;

/** Largo máximo del password del login (spec-48: se rechaza antes de contar el intento). */
export const MAX_AUTH_PASSWORD_LENGTH = 256;

/**
 * Duración del token del panel (spec-49, WD: "una hora lo uses o no lo uses"): fija desde que entra, sin renovación.
 * Al vencer, el servidor responde 401 y el panel regresa al login.
 */
export const PANEL_SESSION_TTL_SECONDS = 60 * 60;

/**
 * Cuánto se guarda en memoria la fecha "sesiones válidas desde" (spec-49) para no leer la base en cada petición. Tras
 * "Cerrar todas las sesiones", otro servidor tardaría a lo más esto en verla; este la actualiza al momento.
 */
export const SESSIONS_VALID_FROM_CACHE_MS = 5_000;

// --- Chat y estadísticas del panel (spec-49) ---

/** Mensajes que trae cada página del chat del panel si no se pide otro número (como WhatsApp: los últimos 50). */
export const CHAT_PAGE_SIZE = 50;

/** Máximo de mensajes que puede pedir una página del chat (`limit` en `GET /api/messages/:waId`, §24). */
export const MAX_CHAT_PAGE_SIZE = 100;

/** Conversaciones que lista la pantalla de Estadísticas, las más recientes; los conteos cuentan todas (§24). */
export const MAX_STATS_ITEMS = 500;

// --- Uploads del panel (routes/api/uploads.ts) ---

/** Tamaño máximo del video del header de una plantilla: WhatsApp acepta hasta 16 MB. */
export const MAX_TEMPLATE_VIDEO_SIZE_BYTES = 16 * 1024 * 1024;

/** Tamaño máximo del CSV de créditos que sube el panel. */
export const MAX_CREDITS_CSV_SIZE_BYTES = 5 * 1024 * 1024;

/**
 * Campos de texto que acepta el upload del CSV de créditos además del archivo (spec-60): solo `confirmaciones`, las
 * filas que WD confirmó como "mismo cliente" al Aplicar. Cada campo, como mucho de `MAX_CREDITS_CSV_SIZE_BYTES`.
 */
export const MAX_CREDITS_CSV_TEXT_FIELDS = 1;

/**
 * Tamaño máximo de la imagen de un nivel, el encabezado de la plantilla prox_credito_gancho (piloto, spec-55): Meta
 * acepta hasta 5 MB en el encabezado de imagen de una plantilla.
 */
export const MAX_HOOK_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

// --- Plantillas del piloto (mappers/pilotoTemplate.mapper.ts) ---

/**
 * Largo máximo del beneficio que escribe el operador para la plantilla faltan_dos_dias_pago_racha: en una sola línea
 * se lee bien dentro de la plantilla.
 */
export const MAX_PILOTO_BENEFIT_LENGTH = 60;

// --- Catálogo de niveles del cliente (spec-55 E1, valores aprobados por WD) ---

/**
 * Número más alto de nivel que escribe una persona (WD: 24): el alta en el catálogo (Zod `.max`) y la columna "nivel"
 * del CSV. El nivel que sube el sistema en cada renovación no tiene tope (`isLoyaltyLevelNumber`).
 */
export const MAX_LOYALTY_LEVEL_NUMBER = 24;

/** Largo máximo del nombre de un nivel ("Constante"): se lee en una celda de la tabla del panel. */
export const MAX_LOYALTY_LEVEL_NAME_LENGTH = 40;

/** Largo máximo de la recompensa de un nivel: una nota corta para el equipo ("desbloquea plazos"). */
export const MAX_LOYALTY_LEVEL_REWARD_LENGTH = 200;

// --- Cobertura configurable (spec-10, valores aprobados por WD) ---

/** Radio mínimo de un círculo de cobertura, en metros. */
export const COVERAGE_MIN_RADIUS_METERS = 100;

/** Radio máximo de un círculo de cobertura, en metros (una ciudad completa cabe en 30 km). */
export const COVERAGE_MAX_RADIUS_METERS = 30_000;

/**
 * Estados activos a la vez: la lista de WhatsApp acepta 10 opciones y una es "Otro estado".
 */
export const MAX_ACTIVE_COVERAGE_STATES = 9;

/** Ciudades activas por estado: la lista de WhatsApp acepta 10 opciones y una es "Otra ciudad". */
export const MAX_ACTIVE_COVERAGE_CITIES_PER_STATE = 9;

/** Largo máximo del nombre de un estado, una ciudad o una zona (círculo). */
export const MAX_COVERAGE_NAME_LENGTH = 60;

/**
 * Largo máximo del `place_id` de Google que se guarda con una zona (tope de entrada de Zod, §17; WD, spec-10): Google
 * no fija un largo y los ids reales rondan 27–200 caracteres.
 */
export const MAX_GOOGLE_PLACE_ID_LENGTH = 512;

/** Cambios de la cobertura que muestra el panel (los más recientes; WD, spec-10). */
export const MAX_COVERAGE_CHANGES_PANEL = 200;

// --- Envíos a WhatsApp ---

/**
 * Tiempo máximo de espera de un envío a la Graph API de Meta, en milisegundos: textos, botones, listas, "pedir
 * ubicación" y plantillas (services/whatsappMessage.service.ts).
 */
export const WHATSAPP_SEND_TIMEOUT_MS = 10_000;

/** Tiempo máximo de espera al subir un archivo (imagen o video) a Meta, en milisegundos. */
export const WHATSAPP_UPLOAD_TIMEOUT_MS = 20_000;

/** Botones mínimos de un mensaje con botones de WhatsApp. */
export const WHATSAPP_MIN_BUTTONS = 1;

/** Botones máximos de un mensaje con botones de WhatsApp (límite de Meta; para más, una lista). */
export const WHATSAPP_MAX_BUTTONS = 3;

// --- Pausas del piloto (flows/pilotoPago.flow.ts y flows/pilotoRacha.flow.ts) ---

/**
 * Pausa entre los datos de pago y el botón del comprobante, en milisegundos: para que el cliente alcance a copiar CLABE
 * y referencia.
 */
export const PILOTO_PAUSE_BEFORE_RECEIPT_BUTTON_MS = 4000;

/**
 * Pausa entre los mensajes de la explicación de la racha, en milisegundos: para que lleguen en orden y dé tiempo de
 * leer cada uno.
 */
export const PILOTO_PAUSE_BETWEEN_STREAK_MESSAGES_MS = 2500;

// --- Citas de renovación del piloto (panel) ---

/** Citas de renovación que muestra el panel (las más recientes; para el piloto no hace falta paginar). */
export const MAX_RENEWAL_APPOINTMENTS_PANEL = 200;

/** Largo máximo del `?status=` de la lista de citas antes de compararlo con los estados conocidos (tope de Zod, §17). */
export const MAX_APPOINTMENT_STATUS_QUERY_LENGTH = 50;

// --- Verificación del flujo de cliente (flows/cliente.flow.ts) ---

/** Desde este intento fallido el aviso de número no encontrado agrega el teléfono de contacto. */
export const CLIENTE_CONTACT_FROM_ATTEMPT = 2;

/**
 * Al llegar a este número de intentos fallidos en la ventana se da el teléfono de contacto y se regresa al menú
 * (rareza #6); por número de WhatsApp, sin reiniciarse al volver al menú (spec-48).
 */
export const MAX_CLIENTE_VERIFICATION_ATTEMPTS = 3;

/** Ventana de los intentos fallidos de verificación (spec-48): 24 h desde cada intento. */
export const CLIENTE_VERIFICATION_WINDOW_MS = 24 * 60 * 60 * 1000;

// --- Escalera de un mensaje entrante (services/incomingSteps) ---

/**
 * Largo máximo (en forma `menuCandidate`) de un texto que empieza con "solo" y NO cuenta como E26 ("usa los
 * botones"): con 4 caracteres es la palabra "solo" sola; desde 5 se pide usar los botones del menú.
 */
export const SOLO_TEXT_IGNORED_MAX_LENGTH = 4;

// --- Palabras y frases de campaña (spec-06, spec-13) ---

/** Letras o números mínimos de una palabra o frase de campaña, contados sobre su forma compactada (`toCompactText`). */
export const CAMPAIGN_KEYWORD_MIN_LENGTH = 3;

/**
 * Largo máximo de una palabra o frase de campaña, contado sobre el texto tal como se escribe (con trim; espacios y
 * signos incluidos). Es el mismo tope del campo del panel (WD, spec-13).
 */
export const CAMPAIGN_KEYWORD_MAX_LENGTH = 120;

/** Cuánto vive en memoria el catálogo de palabras activas antes de volver a leerlo de BD (60 s, spec-06). */
export const CAMPAIGN_KEYWORD_CACHE_TTL_MS = 60_000;

// --- Media de WhatsApp (services/media.service.ts) ---

/**
 * Redirects que se siguen como máximo al descargar media de Meta (el default de axios). Cada uno se valida contra la
 * allowlist de orígenes antes de pedirlo (§24, SSRF).
 */
export const MAX_MEDIA_REDIRECTS = 5;

/**
 * Bytes de archivos que se guardan por número de WhatsApp en la ventana de abajo (spec-48, WD: 300 MB, sin tope por
 * archivo). Lo que pase de aquí no se guarda y el cliente recibe el aviso (una vez por ventana).
 */
export const MAX_INBOUND_MEDIA_BYTES_PER_DAY = 300 * 1024 * 1024;

/** Ventana móvil del tope de archivos y de su aviso al cliente (spec-48): las últimas 24 h. */
export const INBOUND_MEDIA_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Tiempo máximo de una descarga de media de Meta, de la petición al último byte (spec-48): una conexión colgada no
 * atora los mensajes de ese número.
 */
export const MEDIA_DOWNLOAD_TIMEOUT_MS = 60 * 1000;

/** Tiempo máximo de la consulta a Graph por la URL y el peso de un media (spec-48): Meta caído no atora al número. */
export const MEDIA_URL_TIMEOUT_MS = 15 * 1000;

// --- Bot de prospectos (spec-11) ---

/**
 * Largo máximo del texto de "Otro estado" / "Otra ciudad" que escribe el prospecto: lo que pasa del tope se recorta
 * en silencio (es dato para marketing, no se vuelve a pedir; Arquitecto, spec-11). Mismo largo que el nombre de un
 * estado o ciudad del panel.
 */
export const MAX_PROSPECT_OTHER_PLACE_LENGTH = 60;

/**
 * Largo máximo del título de una opción de lista de WhatsApp (límite de Meta): el nombre de un estado o ciudad del
 * panel puede ser más largo (hasta `MAX_COVERAGE_NAME_LENGTH`), así que se recorta y el nombre completo va en la
 * descripción de la opción.
 */
export const WHATSAPP_LIST_ROW_TITLE_MAX_LENGTH = 24;

// --- Bot de prospectos, parte 2 (spec-12) ---

/** Largo máximo de "¿qué vendes o a qué te dedicas?" (N1): lo que pasa del tope se recorta en silencio. */
export const MAX_PROSPECT_BUSINESS_DESCRIPTION_LENGTH = 300;

/** Dígitos mínimos de un número de crédito (WD, spec-21: "algunos pueden tener 4, 5, 6, 7 u hasta 10"). */
export const CREDIT_NUMBER_MIN_LENGTH = 4;

/** Dígitos máximos de un número de crédito (WD, spec-21). */
export const CREDIT_NUMBER_MAX_LENGTH = 10;

/** Dígitos mínimos del número de cliente del CSV, ya en solo dígitos (WD, spec-56: "pueden ser de 4-10"). */
export const CLIENT_NUMBER_MIN_LENGTH = 4;

/** Dígitos máximos del número de cliente del CSV (WD, spec-56). */
export const CLIENT_NUMBER_MAX_LENGTH = 10;

/** Largo máximo del nombre completo (D1): lo que pasa del tope se recorta en silencio. */
export const MAX_PROSPECT_FULL_NAME_LENGTH = 120;

/** Fotos del negocio que pide F1 (fachada, adentro y mostrador): con esta cantidad se pasa a D1; las demás se ignoran. */
export const PROSPECT_PHOTO_COUNT = 3;

/**
 * Espera desde la última foto del negocio antes de avisar cuántas faltan (spec-20, WD: "espera 1 minuto"): si en ese
 * tiempo no llega otra y van menos de 3, el barrido manda "Recibí N de 3 fotos".
 */
export const PROSPECT_PHOTOS_NOTICE_DELAY_MS = 60 * 1000;

/** Cada cuántos segundos corre el barrido del aviso de fotos (spec-20): el aviso sale entre 60 y 75 s después. */
export const PROSPECT_PHOTOS_SWEEP_EVERY_SECONDS = 15;

/**
 * Ventana de WhatsApp para escribirle sin plantilla: 24 horas desde su último mensaje (`lastUserInteractionAt`). Pasada
 * la ventana, el panel no puede confirmar la visita (C2 no saldría) ni mandar el aviso de "No cumplió condiciones"
 * como texto (spec-44) hasta que vuelva a escribir.
 */
export const WHATSAPP_FREE_TEXT_WINDOW_MS = 24 * 60 * 60 * 1000;

// --- Días inhábiles de la Cartera (spec-50 E1) ---

/** Primer año que se puede pedir en la lista de días inhábiles (antes no hay cartera). */
export const NON_WORKING_DAYS_MIN_YEAR = 2020;

/** Último año que se puede pedir en la lista de días inhábiles (tope para no recorrer años sin sentido). */
export const NON_WORKING_DAYS_MAX_YEAR = 2100;

// --- Recordatorios a prospectos atorados (spec-53, números aprobados por WD) ---

/** Primer recordatorio: 3 horas después del último mensaje del cliente. */
export const REMINDER_FIRST_AFTER_MS = 3 * 60 * 60 * 1000;

/** Último recordatorio: 23 horas después del último mensaje del cliente (antes de que se cierre su ventana). */
export const REMINDER_LAST_AFTER_MS = 23 * 60 * 60 * 1000;

/** Separación mínima entre el primer recordatorio que sí salió y el último (P1); si no cabe, el último se omite. */
export const REMINDER_MIN_GAP_MS = 3 * 60 * 60 * 1000;

/**
 * Margen antes de que se cierren las 24 h: pasado `último mensaje + 24 h − margen` ya no sale nada (se revisa otra vez
 * justo antes de mandar, por si Meta tarda).
 */
export const REMINDER_WINDOW_MARGIN_MS = 15 * 60 * 1000;

/** Inicio del horario silencioso, en minutos del día en hora de México: 9 p.m. */
export const REMINDER_QUIET_START_TIME = 21 * 60;

/** Fin del horario silencioso, en minutos del día en hora de México: 8 a.m. (un primero de noche sale a esta hora). */
export const REMINDER_QUIET_END_TIME = 8 * 60;

/**
 * A qué hora sale un último recordatorio que caería de noche (o de 8:30 a 9 p.m.), en minutos del día en hora de
 * México: 8:30 p.m. Media hora antes de las 9 p.m. para que un barrido atrasado todavía salga antes del horario
 * silencioso.
 */
export const REMINDER_LATE_FALLBACK_TIME = 20 * 60 + 30;

/** Cada cuántos minutos corre el barrido de recordatorios (un recordatorio sale a lo más 5 minutos tarde). */
export const REMINDER_SWEEP_EVERY_MINUTES = 5;

// --- Embudo de crédito (spec-14 tarea A) ---

/**
 * Una tarjeta del tablero está "atorada" si lleva más de 24 horas en la misma etapa (WD 2026-12-07: "24 horas, 1
 * dia"). El servidor la marca en la respuesta (`stale`).
 */
export const FUNNEL_STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/** Tarjetas que devuelve el tablero por columna (etapa, motivo o lista), las más viejas primero (tope de respuesta, §24). */
export const MAX_FUNNEL_ITEMS_PER_STAGE = 200;

/** Cambios de etapa que devuelve la ficha de una persona, los más recientes primero (tope de respuesta, §24). */
export const MAX_FUNNEL_HISTORY_LISTED = 100;

// --- Bloqueo de contactos (spec-35) ---

/**
 * Un bloqueado recibe el mensaje neutro como máximo una vez en este plazo (WD 2026-12-09: una vez cada 24 h). El mismo
 * plazo limita la marca de atención de un moroso desbloqueado a mano: como mucho un registro cada 24 h (WD 2026-12-10).
 */
export const CONTACT_BLOCK_NEUTRAL_REPLY_INTERVAL_MS = 24 * 60 * 60 * 1000;

/**
 * Un prospecto que el bot cerró y vuelve a escribir recibe el texto de su cierre como máximo una vez en este plazo
 * (spec-43: una ráfaga de fotos → un solo mensaje). Nombre propio: cambiarlo no mueve el del bloqueo.
 */
export const CLOSED_PROSPECT_REPLY_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Caracteres de la nota interna opcional al bloquear o desbloquear (lo que entra del panel, §24). */
export const CONTACT_BLOCK_NOTE_MAX_LENGTH = 500;

/** Bloqueos y desbloqueos que devuelve la ficha de un contacto, los más recientes primero (tope de respuesta, §24). */
export const MAX_CONTACT_BLOCK_HISTORY_LISTED = 50;

/**
 * El aviso del tablero muestra los morosos detectados solos en este plazo (los de los últimos 7 días): los que bloqueó
 * y los que solo marcó para atención.
 */
export const AUTO_BLOCK_NOTICE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** Contactos que lista el aviso de morosos detectados, los más recientes primero (tope de respuesta, §24). */
export const MAX_AUTO_BLOCK_NOTICE_LISTED = 20;

/**
 * Largo máximo del `ctwa_clid` que manda Meta en el `referral` de un clic a WhatsApp desde un anuncio: un valor más
 * largo no es un clid válido y no se guarda (tope de lo que entra, §17).
 */
export const MAX_CTWA_CLID_LENGTH = 512;

// --- Atención personalizada (spec-14 A4a) ---

/** Largo máximo del nombre que da la persona al pedir atención (lo que entra, §17); más largo se ignora. */
export const MAX_ATTENTION_NAME_LENGTH = 120;

/** Largo máximo del motivo ya juntado (todos sus mensajes); lo que pase del tope se ignora sin contestar. */
export const MAX_ATTENTION_REASON_LENGTH = 2000;

/** Mensajes que se suman al motivo mientras la persona escribe; los que pasen del tope se ignoran sin contestar. */
export const MAX_ATTENTION_REASON_MESSAGES = 10;

/**
 * Conversaciones de la pestaña "Atención personalizada" que se leen para su contador, su orden y sus mensajes sin
 * responder (spec-14 A6b, tope de lectura): las de actividad más reciente. Si se llega al tope, el contador y el orden
 * cubren solo esas.
 */
export const MAX_ATTENTION_TAB_READ = 500;

/**
 * Ventana de mensajes que se revisan en la cola vieja sin solicitud (spec-14 A6b): solo los de los últimos 7 días, para
 * nunca agrupar todo su historial.
 */
export const LEGACY_PENDING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Mensajes sin responder que se mandan en la ficha de una persona en atención, los más nuevos (spec-14 A6c, "Después
 * escribió"; tope de respuesta, §24).
 */
export const MAX_PENDING_MESSAGES_LISTED = 5;

/** "No entendí" seguidos con que el bot ofrece el teléfono y la atención personalizada (WD 2026-12-07). */
export const MAX_CONSECUTIVE_UNKNOWN = 3;

/**
 * Tiempo sin movimiento con que una conversación sale sola de la cola de atención: 24 horas desde lo más reciente entre
 * su entrada a la cola y la última respuesta del panel (WD 2026-12-07: "si nadie le contesta en 24 horas").
 */
export const ASESOR_IDLE_LIMIT_MS = 24 * 60 * 60 * 1000;

/** Cada cuántos minutos corre el barrido que saca de la cola las conversaciones vencidas (spec-14 A4: entre 5 y 15). */
export const ASESOR_SWEEP_EVERY_MINUTES = 10;

/** Eventos a Meta (spec-17) que el worker reclama y manda en cada tic de un minuto, uno por petición. */
export const META_EVENTS_BATCH_SIZE = 20;

/** Intentos de envío de un evento a Meta antes de quedar `FAILED` (5xx, 429 o error de red; un 4xx de datos no reintenta). */
export const META_EVENTS_MAX_ATTEMPTS = 5;

/** Tiempo máximo de espera de cada petición de un evento a Meta (§19): 10 segundos. */
export const META_EVENTS_TIMEOUT_MS = 10 * 1000;

/**
 * Plazo de reserva de un evento reclamado: 2 minutos. Mientras dura, ninguna otra instancia lo toma; si el proceso
 * muere a la mitad, el evento vuelve a estar disponible al vencer. Siempre MAYOR que `META_EVENTS_TIMEOUT_MS`: así una
 * petición en curso termina (o se corta) antes de que otra instancia pueda reclamar el mismo evento y mandarlo dos veces.
 */
export const META_EVENTS_CLAIM_LEASE_MS = 2 * 60 * 1000;

/** Antigüedad máxima de `event_time` que Meta acepta: 7 días. Un evento más viejo queda `EXPIRED` sin mandarse. */
export const META_EVENT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Espera base del backoff exponencial entre intentos de un evento a Meta: 1 minuto (luego 2, 4, 8…). */
export const META_EVENTS_BACKOFF_BASE_MS = 60 * 1000;

/**
 * Caracteres (code points) del texto de Meta que se guarda de un rechazo (`lastErrorDetail`, spec-29) y que la ficha
 * muestra como "Detalle de Meta"; lo que pase se recorta con "…".
 */
export const META_ERROR_DETAIL_MAX_LENGTH = 300;

/**
 * Caracteres (code points) del título y del detalle de Meta que se guardan en el error de entrega de un mensaje
 * (`Message.deliveryError`, spec-40: el webhook "failed" o el rechazo al enviar un recordatorio). Son textos de Meta
 * sin tope propio; lo que pase se recorta con "…".
 */
export const MESSAGE_DELIVERY_ERROR_TEXT_MAX_LENGTH = 300;

/** Días entre un pago semanal y el siguiente (spec-18, WD: "si alguien paga los lunes, siempre paga los lunes"). */
export const WEEKLY_PAYMENT_INTERVAL_DAYS = 7;

/** Largo máximo del texto de búsqueda de la Cartera (nombre o número de crédito) que entra por `q` (spec-18). */
export const PORTFOLIO_SEARCH_MAX_LENGTH = 100;

/**
 * Largo máximo del teléfono que se escribe al corregirlo en la Cartera (spec-41): 52 o 521 + 10 dígitos, con espacios
 * o guiones de sobra. Lo que pase se rechaza antes de normalizar.
 */
export const CREDIT_PHONE_INPUT_MAX_LENGTH = 25;

/** Monto máximo que acepta la Cartera en "Pago físico" y "Actualizar monto" (spec-18): tope contra un dedo de más. */
export const PORTFOLIO_AMOUNT_MAX = 1_000_000;

/**
 * Pagos restantes (Pagos totales − Pagos realizados) con los que un crédito entra a la pestaña "Renovaciones" de la
 * Cartera (spec-42): con 2 o menos, ya toca ofrecerle la renovación (0 = ya pagó todo y sigue activo).
 */
export const RENEWAL_REMAINING_PAYMENTS = 2;

/** Pagos totales mínimos de un crédito en la columna "Pagos totales" del CSV (spec-42): un crédito tiene al menos 1. */
export const CREDIT_TOTAL_PAYMENTS_MIN = 1;

/**
 * Intentos de escribir el pago de un crédito cuando otra escritura lo cambió entre la lectura y la escritura
 * (concurrencia optimista por `revision`, §12). Pasados estos, la escritura falla en vez de pisar el cambio ajeno.
 */
export const CREDIT_PAYMENT_WRITE_ATTEMPTS = 3;

/** Días hábiles tarde con los que cubrir un pago todavía suma +1 a la racha (spec-33, WD: "hasta 1 día hábil tarde"). */
export const STREAK_MAX_LATE_BUSINESS_DAYS = 1;

/**
 * Días hábiles sin cubrir el pago con los que la racha se reinicia sola a 0: al empezar el 3.er día hábil después del
 * día de pago (spec-33, WD: "al tercer día hábil"). Es la ventana para que el equipo valide el 2.º día hábil un pago que
 * llegó el 1.º. Cubrirlo con 2 días hábiles tarde o más (antes o después del reinicio) deja la racha en 1.
 */
export const STREAK_AUTO_RESET_LATE_BUSINESS_DAYS = 3;

/** Un día en milisegundos, para escribir los plazos de la limpieza de prospectos (spec-34) en días. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Sin actividad desde hace este tiempo, un prospecto que nunca fue cliente se borra (spec-34, WD: "30 días"): 30×24 h
 * exactas desde su última actividad, no días de calendario.
 */
export const PROSPECT_PURGE_INACTIVE_MS = 30 * DAY_MS;

/** Ventana del aviso del Embudo: cuántos se borrarán en los próximos 7 días (spec-34). */
export const PROSPECT_PURGE_NOTICE_MS = 7 * DAY_MS;

/** Caracteres (code points) de la descripción del negocio que se guardan en el registro de análisis (spec-34, D6). */
export const PROSPECT_ARCHIVE_DESCRIPTION_MAX_LENGTH = 500;

/** Conversaciones que revisa cada tanda de la limpieza de prospectos (y del conteo del aviso). */
export const PROSPECT_PURGE_BATCH_SIZE = 100;

/** Tandas por corrida de la limpieza; lo que no alcanza queda para la siguiente corrida. */
export const PROSPECT_PURGE_MAX_BATCHES_PER_RUN = 100;

/**
 * Lo que dura el reclamo de una conversación en la limpieza (spec-34): mientras no vence, otra instancia no la toma; si
 * la que la reclamó se cae a medias, al vencer la retoma la siguiente corrida.
 */
export const PROSPECT_PURGE_CLAIM_LEASE_MS = 10 * 60 * 1000;

/** Segundos que vive un evento del webhook antes de que Mongo lo borre solo (índice TTL, spec-34, WD: "30 días"). */
export const WEBHOOK_EVENT_TTL_SECONDS = 30 * 24 * 60 * 60;

/** Cada cuántos minutos corre el barrido de la racha: reinicios automáticos y efectos que quedaron sin aplicar (spec-33). */
export const STREAK_SWEEP_EVERY_MINUTES = 30;

/** Carteras que revisa cada barrida de la racha, por tipo de trabajo; lo que no alcanza queda para la siguiente. */
export const STREAK_SWEEP_BATCH_SIZE = 200;

/**
 * Efectos de racha recientes que guarda cada perfil del piloto para no aplicar dos veces el mismo (spec-33). Con un pago
 * por semana, 60 son más de un año; un reintento llega en minutos.
 */
export const STREAK_EFFECTS_KEPT = 60;

/** Días de atraso desde los que "Recordatorio" sugiere `regulariza_tu_pago` (spec-18: 1 día → `pago_atrasado`). */
export const PORTFOLIO_REMINDER_TWO_DAYS_LATE = 2;

/** Días de atraso desde los que "Recordatorio" sugiere `pago_atrasado_cobranza` (spec-18: 3 o más). */
export const PORTFOLIO_REMINDER_LONG_LATE_DAYS = 3;

/**
 * Días antes de la fecha de pago desde los que "Recordatorio" manda las plantillas del piloto (spec-27, WD: "no se
 * mandan hasta que falten 2 días"); antes de eso el botón queda deshabilitado y el servidor responde 409.
 */
export const PORTFOLIO_PILOTO_REMINDER_DAYS_BEFORE = 2;

/** Cada cuántos minutos corre el barrido de los recordatorios de pago (spec-50 E3, como el de spec-53). */
export const PAYMENT_REMINDER_SWEEP_EVERY_MINUTES = 5;

/**
 * Cuánto dura la marca de "carga de créditos en curso" sin un avance (spec-56 E1b-1): la carga la renueva después de
 * cada crédito, así que solo vence si el proceso murió; vencida, los barridos y el panel la ignoran.
 */
export const CREDITS_UPLOAD_LOCK_TTL_MS = 30 * 60 * 1000;

/**
 * Cuánto espera la carga de créditos a que termine la pasada en curso de los barridos (recordatorios y racha) antes
 * de cambiar números (spec-56 E1b-1). Si no termina, responde 409 "carga en curso" y se reintenta.
 */
export const CREDITS_UPLOAD_SWEEP_WAIT_MAX_MS = 2 * 60 * 1000;

/** Cada cuánto revisa la carga de créditos si ya terminó la pasada en curso de los barridos (spec-56 E1b-1). */
export const CREDITS_UPLOAD_SWEEP_POLL_MS = 1000;

/** Minuto del día (hora de México) en que abre la ventana de la mañana: 9:00 justas sí salen (spec-50, Bordes 1). */
export const PAYMENT_REMINDER_MORNING_START_MINUTE = 9 * 60;

/** Minuto del día en que cierra la ventana de la mañana: a las 12:00 justas ya no sale (Bordes 1). */
export const PAYMENT_REMINDER_MORNING_END_MINUTE = 12 * 60;

/** Minuto del día en que abre la ventana de la tarde (el aviso de las 18:00 del día del pago, Bordes 1). */
export const PAYMENT_REMINDER_EVENING_START_MINUTE = 18 * 60;

/** Minuto del día en que cierra la ventana de la tarde: a las 20:00 justas ya no sale (Bordes 1). */
export const PAYMENT_REMINDER_EVENING_END_MINUTE = 20 * 60;

/**
 * Días de calendario hacia adelante en que el barrido busca pagos: cubre el recordatorio de 2 días hábiles antes aunque
 * en medio haya fin de semana y festivos (el más largo, Semana Santa, son 6 días).
 */
export const PAYMENT_REMINDER_LOOKAHEAD_DAYS = 14;

/**
 * Lo más que una fila puede quedar `ENVIANDO` (spec-50, P4 corregido): pasado esto pasa a "no sabemos si salió" y va
 * al reporte; nunca se reenvía sola.
 */
export const PAYMENT_REMINDER_SENDING_STALE_MS = 10 * 60 * 1000;

/** Segundos que vive una fila de la bitácora de recordatorios antes de que Mongo la borre (TTL de 90 días, spec-50). */
export const PAYMENT_REMINDER_LOG_TTL_SECONDS = 90 * 24 * 60 * 60;

/** Filas que devuelve "Recordatorios no enviados" para un día (spec-50): tope de la lectura, no de la cartera. */
export const PAYMENT_REMINDER_NOT_SENT_MAX_ROWS = 500;

/** Caracteres (code points) del texto de cada fila de la muestra del reporte de "no te entendí" (spec-23 (d)). */
export const UNKNOWN_REPORT_MAX_TEXT_LENGTH = 300;

/** Filas de la muestra del reporte de "no te entendí": las más recientes (spec-23, decisión 2). */
export const UNKNOWN_REPORT_SAMPLE_MAX_ROWS = 500;

/**
 * Ventana para emparejar un "no te entendí" con el entrante que lo provocó (spec-23, decisión 3): solo cuenta el
 * último entrante de los 10 min anteriores, para no tomar uno de días antes.
 */
export const UNKNOWN_REPORT_REPLY_WINDOW_MS = 10 * 60 * 1000;

/**
 * Tope del "Monto autorizado" al pasar a Crédito colocado (spec-46), en pesos enteros: solo evita errores de dedo al
 * capturar.
 */
export const PLACED_AMOUNT_MAX = 500000;

/** Lo más que se espera a la IA que elige el destino de un "no te entendí" (spec-23); si tarda más → NO_SE. */
export const AI_ROUTER_TIMEOUT_MS = 5000;

/** Caracteres (code points) del mensaje que se manda a la IA, ya con los dígitos largos tapados (spec-23). */
export const AI_ROUTER_MAX_TEXT_LENGTH = 300;

/** Consultas a la IA por número en cada ventana (spec-23, WD: 10 por hora); pasado el tope → NO_SE sin llamar. */
export const AI_ROUTER_MAX_CALLS_PER_HOUR = 10;

/** Ventana fija del tope de la IA: empieza con la 1.ª consulta y dura 1 hora (spec-23). */
export const AI_ROUTER_RATE_WINDOW_MS = 60 * 60 * 1000;

/** Tokens máximos de la respuesta de la IA: solo devuelve `{"route": "..."}` (spec-23, decisión 1). */
export const AI_ROUTER_MAX_OUTPUT_TOKENS = 256;

// --- Topes de intentos (middleware/rateLimit.ts y utils/rateLimiter.ts, spec-48) ---

/** Un minuto, la ventana de casi todos los topes. */
const ONE_MINUTE_MS = 60 * 1000;

/**
 * Reglas del limitador (spec-48, números aprobados por WD): cada una cuenta aparte, con su llave.
 * - `LOGIN_IP` / `LOGIN_USER`: intentos de login por IP (todos los usuarios juntos) y por usuario normalizado.
 * - `PANEL_WHATSAPP`: mensajes de WhatsApp por usuario del panel, sumando todos los clientes.
 * - `PANEL_CLICKS`: el resto de botones del panel que escriben algo, por usuario.
 * - `PANEL_CHAT_TEXT`: texto libre del chat por usuario del panel.
 * - `DOUBLE_CLICK`: el mismo botón para el mismo cliente, por usuario: una vez cada 10 s.
 * - `CLIENT_TEMPLATES`: solo plantillas (las que cuestan en Meta) por cliente (waId normalizado), entre todos los
 *   usuarios; los avisos automáticos salen como texto y no cuentan.
 * - `CREDITS_UPLOAD`: cargas del CSV de créditos por IP (cada carga escribe todo el catálogo).
 * - `BOT_INBOUND` (spec-49, WD): mensajes que el bot atiende por número (waId normalizado: 52 y 521 juntos), 20 por
 *   minuto; los de más se guardan pero el bot no los procesa.
 * - `RENEWAL_QUOTE` (spec-55 E3b, WD 2026-12-15): cotizaciones de la cuota y el primer pago del crédito nuevo al
 *   renovar, por usuario del panel; contador propio, aparte de las escrituras (el panel la pide al terminar de escribir).
 *
 * `maxKeys`: llaves vivas que guarda cada regla en memoria, aparte de las demás. Llena, responde 429 a una llave nueva
 * de esa regla en vez de crecer; así el tráfico sin sesión (las de login) nunca ocupa el lugar de las del panel.
 */
export const RATE_LIMIT_RULES = {
  LOGIN_IP: { windowMs: ONE_MINUTE_MS, max: 20, maxKeys: 10_000 },
  LOGIN_USER: { windowMs: ONE_MINUTE_MS, max: 5, maxKeys: 10_000 },
  PANEL_WHATSAPP: { windowMs: ONE_MINUTE_MS, max: 30, maxKeys: 1_000 },
  PANEL_CLICKS: { windowMs: ONE_MINUTE_MS, max: 60, maxKeys: 1_000 },
  PANEL_CHAT_TEXT: { windowMs: ONE_MINUTE_MS, max: 15, maxKeys: 1_000 },
  DOUBLE_CLICK: { windowMs: 10 * 1000, max: 1, maxKeys: 10_000 },
  CLIENT_TEMPLATES: { windowMs: 60 * ONE_MINUTE_MS, max: 3, maxKeys: 10_000 },
  CREDITS_UPLOAD: { windowMs: ONE_MINUTE_MS, max: 5, maxKeys: 1_000 },
  BOT_INBOUND: { windowMs: ONE_MINUTE_MS, max: 20, maxKeys: 10_000 },
  RENEWAL_QUOTE: { windowMs: ONE_MINUTE_MS, max: 120, maxKeys: 1_000 }
} as const;
