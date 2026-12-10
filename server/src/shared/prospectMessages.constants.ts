// Textos del bot de prospectos (spec-11, parte 1), tal como los aprobó WD (T1 corregida, T2–T10, T7b sin salida y
// T-AVISO), con sus botones y los títulos fijos de las listas. Lo que lleva datos (T10, listas de estados, ciudades,
// montos y plazos) lo arma mappers/prospectMessages.mapper.ts con estos textos.
import type { BusinessAge, ResultCatByTerm } from "../types/prospect.types.js";
import type { MenuButton } from "../types/whatsapp.types.js";
import { PRIVACY_NOTICE_URL } from "./privacy.constants.js";
import { PROSPECT_REPLY_IDS } from "./prospect.constants.js";

/** T1: bienvenida (corregida por WD: el crédito está sujeto a aprobación). */
export const PROSPECT_WELCOME_TEXT =
  "¡Hola! 👋 Somos *Tanda Ya!* (Inserex SOFOM ENR). Damos créditos para hacer crecer tu negocio.\n\n" +
  "Así trabajamos:\n" +
  "1️⃣ Nos cuentas de tu negocio por aquí.\n" +
  "2️⃣ Te visitamos en tu negocio y, con tu autorización, consultamos tu Buró.\n" +
  "3️⃣ Si tu crédito es aprobado, revisas y firmas tu contrato.\n" +
  "4️⃣ Recibes tu dinero.\n\n" +
  "Todo crédito está sujeto a aprobación.\n" +
  "🔒 *Nunca* te pedimos dinero por adelantado, contraseñas ni códigos.\n" +
  "Puedes verificarnos en el registro de la CONDUSEF (SIPRES) como *Inserex SOFOM ENR*.";

/** Botón "Quiero un crédito" del menú principal: lleva a la bienvenida del flujo de prospectos (WD, spec-12). */
export const APPLY_MENU_BUTTON: MenuButton = { id: PROSPECT_REPLY_IDS.MENU_APPLY, title: "Quiero un crédito" };

/** T2: ¿tiene negocio? */
export const HAS_BUSINESS_TEXT = "¿Tienes un negocio funcionando hoy?";

/** Botones de T2. */
export const HAS_BUSINESS_BUTTONS: readonly MenuButton[] = [
  { id: PROSPECT_REPLY_IDS.HAS_BUSINESS_YES, title: "Sí, tengo negocio" },
  { id: PROSPECT_REPLY_IDS.HAS_BUSINESS_NO, title: "Voy a empezar" }
];

/** T2b: "Voy a empezar" (texto exacto de WD, 2026-12-03). */
export const NOT_YET_IN_BUSINESS_TEXT = "Solo atendemos negocios con local establecido. una disculpa :(.";

/** T3: tiempo del negocio. */
export const BUSINESS_AGE_TEXT = "¿Cuánto tiempo tiene tu negocio?";

/** Botón que abre la lista de T3. */
export const BUSINESS_AGE_LIST_BUTTON = "Ver opciones";

/** Título de cada respuesta de T3, en el orden de la lista. */
export const BUSINESS_AGE_TITLES: Readonly<Record<BusinessAge, string>> = {
  MENOS_6_MESES: "Menos de 6 meses",
  DE_6_A_12_MESES: "De 6 a 12 meses",
  DE_1_A_3_ANOS: "De 1 a 3 años",
  MAS_DE_3_ANOS: "Más de 3 años"
};

/** T4: actividad principal. */
export const MAIN_ACTIVITY_TEXT = "¿Tu negocio es tu actividad principal?";

/** Botones de T4. */
export const MAIN_ACTIVITY_BUTTONS: readonly MenuButton[] = [
  { id: PROSPECT_REPLY_IDS.MAIN_ACTIVITY_YES, title: "Sí, es la principal" },
  { id: PROSPECT_REPLY_IDS.MAIN_ACTIVITY_NO, title: "Tengo otro trabajo" }
];

/** T5: estado. */
export const STATE_TEXT = "¿En qué estado está tu negocio?";

/** Botón que abre la lista de T5. */
export const STATE_LIST_BUTTON = "Elegir estado";

/** Última opción de T5. */
export const OTHER_STATE_TITLE = "Otro estado";

/** T5b: "Otro estado". */
export const OTHER_STATE_TEXT = "¿En qué estado está tu negocio? Escríbelo, por favor.";

/** T6: ciudad. */
export const CITY_TEXT = "¿En qué ciudad?";

/** Botón que abre la lista de T6. */
export const CITY_LIST_BUTTON = "Elegir ciudad";

/** Última opción de T6. */
export const OTHER_CITY_TITLE = "Otra ciudad";

/** T6b: "Otra ciudad". */
export const OTHER_CITY_TEXT = "¿En qué ciudad está tu negocio? Escríbela, por favor.";

/** T-SIN: sin cobertura en su estado o ciudad. */
export const NO_COVERAGE_TEXT = "Gracias por escribirnos. 🙏 Por ahora no tenemos cobertura en tu zona.";

/** T-AVISO: aviso de privacidad antes de pedir la ubicación (WD, 2026-12-04). */
export const PRIVACY_NOTICE_TEXT =
  "🔒 Para revisar si llegamos a tu negocio necesitamos su ubicación. Al tocar *Acepto* autorizas el uso de tus " +
  `datos conforme a nuestro Aviso de Privacidad:\n${PRIVACY_NOTICE_URL}`;

/** Botones de T-AVISO. */
export const PRIVACY_NOTICE_BUTTONS: readonly MenuButton[] = [
  { id: PROSPECT_REPLY_IDS.PRIVACY_ACCEPT, title: "Acepto ✅" },
  { id: PROSPECT_REPLY_IDS.PRIVACY_REJECT, title: "No acepto" }
];

/** "No acepto" de T-AVISO: termina. */
export const PRIVACY_REJECTED_TEXT = "Sin tu autorización no podemos continuar. Si cambias de opinión, escríbenos.";

/**
 * Aviso de "No cumplió condiciones" (spec-44, texto aprobado por WD): lo manda el panel al moverlo a Perdido (si así
 * lo elige) y es el que recibe si vuelve a escribir (spec-43).
 */
export const NOT_ELIGIBLE_TEXT =
  "Gracias por tu interés en Tanda Ya! 🙏 Revisamos tu solicitud y por el momento no podemos ofrecerte un crédito. " +
  "Si más adelante cambia la situación de tu negocio, escríbenos y con gusto la revisamos de nuevo.";

/**
 * Quien no aceptó el aviso y vuelve con fotos, documentos o ubicación (spec-43, precisión de WD): no se guardan y se
 * le pide no mandarlos.
 */
export const PRIVACY_REJECTED_MEDIA_TEXT =
  "Por favor no nos mandes fotos ni documentos 🙏. Sin tu autorización del aviso de privacidad no podemos hacer tu " +
  "proceso, por eso no los guardamos. Si cambias de opinión, escribe *Solicitud*.";

/** T7: pide la ubicación del negocio (mensaje de WhatsApp con el botón "Enviar ubicación"). */
export const LOCATION_REQUEST_TEXT =
  "📍 Compártenos la ubicación de tu negocio para revisar si llegamos hasta ahí. Toca el botón de abajo.";

/**
 * T7b: mandó otra cosa en lugar de la ubicación; se repite el botón. Sin salida y sin mencionar buscar la dirección ni
 * mover el pin (WD, 2026-12-04, antifraude).
 */
export const LOCATION_RETRY_TEXT = "Para seguir necesitamos la ubicación de tu negocio 📍. Toca el botón de abajo.";

/** T-SIN-ZONA: la ubicación cae fuera de la cobertura. */
export const NO_COVERAGE_ZONE_TEXT = "Gracias por escribirnos. 🙏 Por ahora no llegamos hasta la zona de tu negocio.";

/** T8: monto. */
export const AMOUNT_TEXT = "Te hago un estimado de tu pago. ¿Cuánto necesitas?";

/** Botón que abre la lista de T8. */
export const AMOUNT_LIST_BUTTON = "Elegir monto";

/** T9: plazo. */
export const TERM_TEXT = "¿En cuántas semanas quieres pagarlo?";

/** Botón que abre la lista de T9. */
export const TERM_LIST_BUTTON = "Elegir plazo";

/** Lo que sigue al número de semanas en cada opción de T9 ("8 semanas"). */
export const TERM_ROW_SUFFIX = "semanas";

/**
 * CAT de T10 por plazo (WD, 2026-12-07: cambia por plazo, no por monto). Son placeholders: WD pone los 4 valores
 * reales al final, en el IDE, y hasta entonces bloquean el deploy (spec-12, ronda 6).
 */
export const RESULT_CAT_BY_TERM: ResultCatByTerm = {
  4: "764.8",
  8: "724.4",
  12: "683.9",
  16: "647.6"
};

/** Parte fija de T10, después de la línea del CAT del plazo elegido. */
export const RESULT_DISCLAIMER_TEXT =
  "Esto es un *estimado*, no una oferta de crédito. Monto y plazo dependen de lo que se te autorice después de la visita.\n\n" +
  "Te visitamos en tu negocio y, con tu autorización, consultamos tu Buró.";

/** Botones de T10. */
export const RESULT_BUTTONS: readonly MenuButton[] = [
  { id: PROSPECT_REPLY_IDS.RESULT_CONTINUE, title: "Seguir" },
  { id: PROSPECT_REPLY_IDS.RESULT_CHANGE_AMOUNT, title: "Cambiar monto" }
];

/** Respuesta fuera de lugar: va antes de repetir la pregunta en la que va. */
export const USE_BUTTONS_TEXT = "Elige una opción de los botones 👇";
