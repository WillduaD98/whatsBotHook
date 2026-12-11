// Textos del bot de prospectos, parte 2 (spec-12): conocer el negocio (N1, N2), las 3 fotos (F1), el nombre (D1), el
// comprobante de domicilio (D2), la solicitud recibida (C1), la espera (C-espera), la visita confirmada (C2) y el
// aviso de "Reagendar" (spec-45). Lo que lleva datos (F-faltan, C1, C2, el aviso, la lista de días) lo arma
// mappers/prospectApplicationMessages.mapper.ts con estos textos.
import type { OfferedOpenDays } from "../types/prospect.types.js";

/** N1: qué vende (texto libre). */
export const BUSINESS_DESCRIPTION_TEXT = "Cuéntanos de tu negocio: ¿qué vendes o a qué te dedicas?";

/** N2: días que abre (lista de una sola opción). */
export const OPEN_DAYS_TEXT = "¿Qué días abre tu negocio?";

/** Botón que abre la lista de N2. */
export const OPEN_DAYS_LIST_BUTTON = "Elegir días";

/** Título de cada respuesta de N2 que se ofrece, en el orden de la lista (spec-20, tal cual; caben en 24 de Meta). */
export const OPEN_DAYS_TITLES: Readonly<Record<OfferedOpenDays, string>> = {
  TODOS_LOS_DIAS: "Todos los días",
  LUNES_A_SABADO: "Lunes a sábado",
  LUNES_A_VIERNES: "Lunes a viernes",
  CASI_TODOS_LOS_DIAS: "Casi todos los días",
  SOLO_FINES_DE_SEMANA: "Solo fines de semana",
  NINGUNA: "Ninguna de estas"
};

/** Cierre cuando el negocio abre pocos días (spec-20, texto exacto aprobado por WD): pasa a Perdido. */
export const FEW_OPEN_DAYS_TEXT =
  "Gracias por tu interés 🙌. Por ahora nuestros créditos son para negocios que abren al menos de lunes a viernes. " +
  "Si más adelante tu negocio abre más días, escríbenos y con gusto te atendemos.";

/** Aviso inmediato: la foto tiene la misma huella que una que ya mandó (spec-20, aprobado por WD). */
export const PHOTO_REPEATED_TEXT = "Esa foto ya la habías mandado; mándame una diferente.";

/** Aviso inmediato: el archivo no es una imagen que aceptemos, o llegó como documento (spec-20, aprobado por WD). */
export const PHOTO_NOT_IMAGE_TEXT = "No pude abrir ese archivo; mándalo como foto.";

/** Aviso del barrido de fotos (spec-20), antes del conteo: "Recibí {N} de 3 fotos. Te falta …". */
export const PHOTOS_NOTICE_PREFIX = "Recibí";

/** Aviso del barrido, antes de lo que falta: "… Te falta {1 foto | 2 fotos}.". */
export const PHOTOS_NOTICE_MISSING_PREFIX = "Te falta";

/** F1: pide las 3 fotos del negocio, que puede mandar todas juntas. */
export const BUSINESS_PHOTOS_TEXT =
  "📸 Ahora mándanos *3 fotos* de tu negocio:\n" +
  "1. La *fachada* (por fuera, que se vea la entrada).\n" +
  "2. *Adentro* de tu negocio.\n" +
  "3. *Desde detrás del mostrador*, donde atiendes.\n\n" +
  "Puedes mandarlas todas juntas.";

/** F-faltan, antes del conteo: "Llevamos {n} de 3 fotos 📸. …". */
export const PHOTOS_MISSING_PREFIX = "Llevamos";

/** F-faltan, después del conteo. */
export const PHOTOS_MISSING_SUFFIX = "fotos 📸. Mándanos las que faltan para seguir.";

/** D1: nombre completo. */
export const FULL_NAME_TEXT = "¿Cuál es tu nombre completo, como aparece en tu INE?";

/** D2: comprobante de domicilio (obligatorio). */
export const ADDRESS_PROOF_TEXT =
  "Envíanos una foto o PDF de tu *comprobante de domicilio* (luz, agua, teléfono o predial).";

/** D2-otra-cosa: mandó algo que no es una imagen o un PDF. */
export const ADDRESS_PROOF_RETRY_TEXT = "Para seguir necesitamos tu comprobante de domicilio 📄.";

/** C1, antes del nombre: "✅ ¡Gracias, {nombre}! …". */
export const SUBMITTED_GREETING_PREFIX = "✅ ¡Gracias,";

/** C1 entre semana, después del saludo. */
export const SUBMITTED_WEEKDAY_TEXT = "Recibimos tu solicitud. La revisamos y te confirmamos tu visita por aquí.";

/**
 * C1-finde (día no hábil: fin de semana o festivo), después del saludo y antes del próximo día hábil: "… escríbenos el
 * *lunes 7 de diciembre* por aquí …". Texto aprobado por WD (2026-12-04).
 */
export const SUBMITTED_NON_WORKING_DAY_PREFIX =
  "Recibimos tu solicitud. Nuestro equipo confirma visitas en días hábiles: escríbenos el";

/** C1-finde, después del próximo día hábil. Texto aprobado por WD (2026-12-04). */
export const SUBMITTED_NON_WORKING_DAY_SUFFIX = "por aquí y te confirmamos tu visita.";

/**
 * C-espera: escribe mientras su solicitud espera confirmación. Texto aprobado por WD (2026-12-04).
 */
export const AWAITING_CONFIRMATION_TEXT = "Ya tenemos tu solicitud ✅. Te confirmamos tu visita por aquí.";

/** C2, antes del día: "✅ Tu visita está confirmada para el *{día}*. …". */
export const VISIT_CONFIRMED_PREFIX = "✅ Tu visita está confirmada para el";

/** C2 y el aviso de "Reagendar", después del día. */
export const VISIT_CONFIRMED_SUFFIX = "Te visitaremos en tu negocio ese día.";

/**
 * Aviso de "Reagendar" (spec-45), antes del día: "📅 Cambiamos tu visita para el *{día}*. …". Texto aprobado por WD
 * (2026-12-10).
 */
export const VISIT_RESCHEDULED_PREFIX = "📅 Cambiamos tu visita para el";
