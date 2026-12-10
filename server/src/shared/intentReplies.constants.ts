// Textos con que el bot responde a cada intención del texto libre (spec-14 A4a). Movidos de router.service.buildReply;
// los fijan los tests y `buildReply` solo los busca. spec-43 cambió a propósito el de horarios (sin huecos, con el
// horario aprobado) y corrigió "cobertura" en el de sucursales. La atención personalizada no es intención de la tabla:
// la atiende su propio flujo.
import type { Intent } from "../types/intent.types.js";
import { CLIENTE_CONTACT_HOURS } from "./cliente.constants.js";

/** Menú corto de preguntas frecuentes, que también cierra la respuesta a "gracias". */
const FAQ_SHORT_MENU_TEXT =
  "*📌 PREGUNTAS FRECUENTES*\n" +
  "Escribe lo que necesitas (ej: *requisitos*, *montos*, *cómo funciona*).\n\n" +
  "Para volver al menú principal escribe: *MENÚ*";

/** Cola de las preguntas que piden una sola cosa (reduce respuestas fuera de formato). */
const ONE_THING_SUFFIX = "\n\n" + "Responde con un texto corto 🙌";

/** Respuesta cuando la intención no tiene texto propio. */
const DEFAULT_REPLY_TEXT =
  "Te entendí a medias 😅\n\n" + "Para ayudarte rápido:\n\n" + "👉 Escribe: *MENÚ*\n" + "👉 O escribe: *Solicitud*";

/** Saludo con la invitación a escribir "MENÚ". */
const GREETING_REPLY_TEXT = "Hola 👋 Soy el asistente de *TandaYa*.\n\n" + "*¿Qué necesitas el día de hoy?*\n\n" + "Escribe *MENÚ* para ver opciones.";

/** Requisitos básicos. */
const REQUIREMENTS_REPLY_TEXT =
  "*Requisitos básicos:*\n\n" +
  "• 🏪 *Negocio propio* (ya establecido) \n" +
  "• 🪪 *INE vigente* \n" +
  "• 🏠 *Comprobante de domicilio* del negocio \n" +
  "• 🧾 *Documento que valide que eres dueño de tu negocio. (ejemplo: Constancia de situación fiscal, contrato de renta del local a tu nombre, etc.) \n\n";

/** Horario de atención (spec-43): el aprobado del teléfono de contacto (`CLIENTE_CONTACT_HOURS`) y sin sucursales. */
const SCHEDULE_REPLY_TEXT =
  `🕒 Te atendemos por WhatsApp ${CLIENTE_CONTACT_HOURS} ` +
  "Somos 100% digitales y vamos a domicilio, así que no tenemos sucursales.";

/** Cómo funciona: las dos modalidades. */
const EXPLANATION_REPLY_TEXT =
  "Te explico claro y rápido cómo funciona 👇\n\n" +
  "✅ Tenemos 2 modalidades, según tu negocio y tu flujo:\n\n" +
  "1) 📆 Crédito SEMANAL (negocios más establecidos)\n" +
  "• Plazos: 4, 8, 12 y 16 semanas\n" +
  "• Pagas 1 vez por semana (cuotas fijas)\n\n" +
  "2) 📅 Crédito DIARIO (negocios más pequeños o si lo prefieres)\n" +
  "• Monto/plazo más accesibles\n" +
  "• Pagos diarios para que se te haga ligero\n\n";

/** Montos iniciales y de qué dependen. */
const AMOUNTS_REPLY_TEXT =
  "💰 *Montos iniciales*\n\n" +
  "Los montos que normalmente autorizamos al inicio van desde:\n" +
  "✅ $2,000 hasta $15,000 MXN\n\n" +
  "📌 *¿De qué depende el monto?*\n" +
  "Depende de qué tan establecido esté tu negocio (tiempo operando, ventas, movimiento, etc.).\n\n" +
  "📈 *Buenas noticias*\n" +
  "Conforme vayas generando historial con nosotros y pagues bien, tu monto puede aumentar sin problema.\n\n";

/** Sin sucursales: servicio digital y a domicilio. */
const BRANCH_REPLY_TEXT =
  "Tanda Ya! Ofrece sus servicios de forma digital y a domicilio. \n" +
  "Por lo cual no contamos con sucursales, pero sí cobertura en diferentes zonas del país! \n\n";

/** Quién es Tanda Ya y por qué se piden datos. */
const TRUST_REPLY_TEXT =
  "¿*Quién es Tanda Ya*? 👋 \n\n " +
  "*Tanda Ya!* es una marca *registrada* que opera bajo la entidad financiera *INSEREX S.A. de C.V., SOFOM E.N.R.* \n\n" +
  "✅ Estamos *dados de alta* ante la *Comisión Nacional Bancaria y de Valores (CNBV)* \n " +
  "✅ Y operamos *regulados por CONDUSEF* \n" +
  "Por eso a veces te pedimos algunos datos y documentos 👇 \n\n" +
  "📍 *Ubicación del negocio* \n " +
  "🏪 *Fotos del negocio* (fachada e interior) \n " +
  "🪪 *Identificación* (para confirmar que eres tú) \n " +
  "🧾 *Comprobante de domicilio* (para validar la información) \n\n" +
  "Esto NO es para molestarte 🙏  \n " +
  "Es porque, como financiera formal, *tenemos que verificar* que: \n " +
  "• la persona es quien dice ser  \n " +
  "• el negocio existe y está establecido  \n " +
  "• y que todo esté en regla para poder darte el monto correcto *sin ahogarte*\n ";

/** Texto con que el bot responde a cada intención. */
export const INTENT_REPLIES: Readonly<Record<Intent, string>> = {
  SALUDO: GREETING_REPLY_TEXT,
  FAQ_MENU: FAQ_SHORT_MENU_TEXT,
  GRACIAS: "¡Con gusto! 😊\n\n" + FAQ_SHORT_MENU_TEXT,
  REQUISITOS: REQUIREMENTS_REPLY_TEXT,
  HORARIOS: SCHEDULE_REPLY_TEXT,
  EXPLICACION: EXPLANATION_REPLY_TEXT,
  QUIERO_CREDITO: "¡Va! 🙌 Primero: ¿qué tipo de negocio tienes? (ej: abarrotes, tortillería, estética)" + ONE_THING_SUFFIX,
  MONTOS_PLAZOS: AMOUNTS_REPLY_TEXT,
  SUCURSAL: BRANCH_REPLY_TEXT,
  CONFIANZA: TRUST_REPLY_TEXT,
  PAGOS: DEFAULT_REPLY_TEXT,
  SOLICITUD: DEFAULT_REPLY_TEXT,
  UNKNOWN: DEFAULT_REPLY_TEXT
};
