// Mensajes que debe mandar el bot de prospectos (spec-11 y spec-12), escritos LITERALES desde el spec (T1 corregida,
// T2–T10, T7b sin salida, T-AVISO; de spec-12 N1, C-espera y C2) con los ids de botón que fijó el Implementador. No se
// importan de shared/prospectMessages.constants.ts: el test cuida que el texto aprobado por WD no cambie sin que se note.
import { GTO_ID, LEON_ID, SILAO_ID, VER_ID } from './prospectFixtures.js';
import type { NonWorkingDayTextInput, PhotosMissingInput, SentMessage } from './prospectTest.types.js';

/** Texto de T1, la bienvenida corregida ("Si tu crédito es aprobado…", "Todo crédito está sujeto a aprobación"). */
export const T1_WELCOME_TEXT =
  '¡Hola! 👋 Somos *Tanda Ya!* (Inserex SOFOM ENR). Damos créditos para hacer crecer tu negocio.\n\n' +
  'Así trabajamos:\n' +
  '1️⃣ Nos cuentas de tu negocio por aquí.\n' +
  '2️⃣ Te visitamos en tu negocio y, con tu autorización, consultamos tu Buró.\n' +
  '3️⃣ Si tu crédito es aprobado, revisas y firmas tu contrato.\n' +
  '4️⃣ Recibes tu dinero.\n\n' +
  'Todo crédito está sujeto a aprobación.\n' +
  '🔒 *Nunca* te pedimos dinero por adelantado, contraseñas ni códigos.\n' +
  'Puedes verificarnos en el registro de la CONDUSEF (SIPRES) como *Inserex SOFOM ENR*.';

/** T1: la bienvenida como mensaje de texto (también es lo que queda en el historial). */
export const T1_WELCOME: SentMessage = {
  kind: 'text',
  text: T1_WELCOME_TEXT
};

/** T2: ¿tiene negocio? */
export const T2_HAS_BUSINESS: SentMessage = {
  kind: 'buttons',
  body: '¿Tienes un negocio funcionando hoy?',
  buttons: [
    { id: 'PRS_HAS_BUSINESS_YES', title: 'Sí, tengo negocio' },
    { id: 'PRS_HAS_BUSINESS_NO', title: 'Voy a empezar' }
  ]
};

/** T2b: "Voy a empezar" (texto exacto de WD). */
export const T2B_NOT_YET: SentMessage = { kind: 'text', text: 'Solo atendemos negocios con local establecido. una disculpa :(.' };

/** T3: tiempo del negocio. */
export const T3_BUSINESS_AGE: SentMessage = {
  kind: 'list',
  list: {
    bodyText: '¿Cuánto tiempo tiene tu negocio?',
    buttonText: 'Ver opciones',
    rows: [
      { id: 'PRS_AGE_MENOS_6_MESES', title: 'Menos de 6 meses' },
      { id: 'PRS_AGE_DE_6_A_12_MESES', title: 'De 6 a 12 meses' },
      { id: 'PRS_AGE_DE_1_A_3_ANOS', title: 'De 1 a 3 años' },
      { id: 'PRS_AGE_MAS_DE_3_ANOS', title: 'Más de 3 años' }
    ]
  }
};

/** T4: actividad principal. */
export const T4_MAIN_ACTIVITY: SentMessage = {
  kind: 'buttons',
  body: '¿Tu negocio es tu actividad principal?',
  buttons: [
    { id: 'PRS_MAIN_ACTIVITY_YES', title: 'Sí, es la principal' },
    { id: 'PRS_MAIN_ACTIVITY_NO', title: 'Tengo otro trabajo' }
  ]
};

/** T5 con la cobertura de prueba: Guanajuato y Veracruz (Aguascalientes no tiene ciudades activas) + "Otro estado". */
export const T5_STATES: SentMessage = {
  kind: 'list',
  list: {
    bodyText: '¿En qué estado está tu negocio?',
    buttonText: 'Elegir estado',
    rows: [
      { id: `PRS_STATE_${GTO_ID}`, title: 'Guanajuato' },
      { id: `PRS_STATE_${VER_ID}`, title: 'Veracruz de Ignacio de l', description: 'Veracruz de Ignacio de la Llave' },
      { id: 'PRS_STATE_OTHER', title: 'Otro estado' }
    ]
  }
};

/** T6 de Guanajuato: León y Silao + "Otra ciudad". */
export const T6_GTO_CITIES: SentMessage = {
  kind: 'list',
  list: {
    bodyText: '¿En qué ciudad?',
    buttonText: 'Elegir ciudad',
    rows: [
      { id: `PRS_CITY_${LEON_ID}`, title: 'León' },
      { id: `PRS_CITY_${SILAO_ID}`, title: 'Silao' },
      { id: 'PRS_CITY_OTHER', title: 'Otra ciudad' }
    ]
  }
};

/** T5b: "Otro estado". */
export const T5B_OTHER_STATE: SentMessage = { kind: 'text', text: '¿En qué estado está tu negocio? Escríbelo, por favor.' };

/** T6b: "Otra ciudad". */
export const T6B_OTHER_CITY: SentMessage = { kind: 'text', text: '¿En qué ciudad está tu negocio? Escríbela, por favor.' };

/** T-SIN: sin cobertura en su estado o ciudad. */
export const T_SIN: SentMessage = { kind: 'text', text: 'Gracias por escribirnos. 🙏 Por ahora no tenemos cobertura en tu zona.' };

/** T-AVISO: aviso de privacidad con el link oficial. */
export const T_AVISO: SentMessage = {
  kind: 'buttons',
  body:
    '🔒 Para revisar si llegamos a tu negocio necesitamos su ubicación. Al tocar *Acepto* autorizas el uso de tus datos ' +
    'conforme a nuestro Aviso de Privacidad:\nhttps://tandayaoficial.mx/aviso-de-privacidad-clientes-prospectos',
  buttons: [
    { id: 'PRS_PRIVACY_ACCEPT', title: 'Acepto ✅' },
    { id: 'PRS_PRIVACY_REJECT', title: 'No acepto' }
  ]
};

/** "No acepto" de T-AVISO. */
export const T_AVISO_REJECTED: SentMessage = {
  kind: 'text',
  text: 'Sin tu autorización no podemos continuar. Si cambias de opinión, escríbenos.'
};

/** T7: pedir la ubicación (botón "Enviar ubicación"). */
export const T7_LOCATION: SentMessage = {
  kind: 'location',
  body: '📍 Compártenos la ubicación de tu negocio para revisar si llegamos hasta ahí. Toca el botón de abajo.'
};

/** T7b corregida, sin salida: no menciona el pin ni buscar la dirección. */
export const T7B_LOCATION_RETRY: SentMessage = {
  kind: 'location',
  body: 'Para seguir necesitamos la ubicación de tu negocio 📍. Toca el botón de abajo.'
};

/** T-SIN-ZONA: la ubicación cae fuera de la cobertura. */
export const T_SIN_ZONA: SentMessage = {
  kind: 'text',
  text: 'Gracias por escribirnos. 🙏 Por ahora no llegamos hasta la zona de tu negocio.'
};

/** T8: monto. */
export const T8_AMOUNT: SentMessage = {
  kind: 'list',
  list: {
    bodyText: 'Te hago un estimado de tu pago. ¿Cuánto necesitas?',
    buttonText: 'Elegir monto',
    rows: [
      { id: 'PRS_AMOUNT_3000', title: '$3,000' },
      { id: 'PRS_AMOUNT_5000', title: '$5,000' },
      { id: 'PRS_AMOUNT_8000', title: '$8,000' },
      { id: 'PRS_AMOUNT_10000', title: '$10,000' },
      { id: 'PRS_AMOUNT_15000', title: '$15,000' },
      { id: 'PRS_AMOUNT_20000', title: '$20,000' }
    ]
  }
};

/** T9: plazo. */
export const T9_TERM: SentMessage = {
  kind: 'list',
  list: {
    bodyText: '¿En cuántas semanas quieres pagarlo?',
    buttonText: 'Elegir plazo',
    rows: [
      { id: 'PRS_TERM_4', title: '4 semanas' },
      { id: 'PRS_TERM_8', title: '8 semanas' },
      { id: 'PRS_TERM_12', title: '12 semanas' },
      { id: 'PRS_TERM_16', title: '16 semanas' }
    ]
  }
};

/** Botones de T10. */
const T10_BUTTONS = [
  { id: 'PRS_RESULT_CONTINUE', title: 'Seguir' },
  { id: 'PRS_RESULT_CHANGE_AMOUNT', title: 'Cambiar monto' }
];

/**
 * Parte fija de T10 que va DESPUÉS de la línea del CAT. spec-12 ronda 6 (WD 2026-12-07: "El CAT cambia por plazo…",
 * spec-12:509): la línea del CAT lleva el CAT del plazo elegido; los valores los puso WD (2026-12-07): 4 → 764.8,
 * 8 → 724.4, 12 → 683.9 y 16 → 647.6.
 */
const T10_ESTIMATE_NOTICE =
  'Esto es un *estimado*, no una oferta de crédito. Monto y plazo dependen de lo que se te autorice después de la visita.\n\n' +
  'Te visitamos en tu negocio y, con tu autorización, consultamos tu Buró.';

/** T10 con $5,000 a 4 semanas: $1,375 por semana (5,000 / 4 + 2.5 % de 5,000). */
export const T10_5000_4: SentMessage = {
  kind: 'buttons',
  body: `Con *$5,000* a *4 semanas*, tu pago sería de *$1,375 por semana*.\n\nCAT promedio *764.8*% sin IVA, para fines informativos y de comparación.\n${T10_ESTIMATE_NOTICE}`,
  buttons: T10_BUTTONS
};

/** T10 con $5,000 a 8 semanas: $750 por semana. */
export const T10_5000_8: SentMessage = {
  kind: 'buttons',
  body: `Con *$5,000* a *8 semanas*, tu pago sería de *$750 por semana*.\n\nCAT promedio *724.4*% sin IVA, para fines informativos y de comparación.\n${T10_ESTIMATE_NOTICE}`,
  buttons: T10_BUTTONS
};

/** T10 con $5,000 a 12 semanas: $541.67 por semana. */
export const T10_5000_12: SentMessage = {
  kind: 'buttons',
  body: `Con *$5,000* a *12 semanas*, tu pago sería de *$541.67 por semana*.\n\nCAT promedio *683.9*% sin IVA, para fines informativos y de comparación.\n${T10_ESTIMATE_NOTICE}`,
  buttons: T10_BUTTONS
};

/** T10 con $5,000 a 16 semanas: $437.50 por semana (5,000 / 16 + 2.5 % de 5,000). */
export const T10_5000_16: SentMessage = {
  kind: 'buttons',
  body: `Con *$5,000* a *16 semanas*, tu pago sería de *$437.50 por semana*.\n\nCAT promedio *647.6*% sin IVA, para fines informativos y de comparación.\n${T10_ESTIMATE_NOTICE}`,
  buttons: T10_BUTTONS
};

/** Respuesta fuera de lugar: va antes de repetir la pregunta. */
export const USE_BUTTONS: SentMessage = { kind: 'text', text: 'Elige una opción de los botones 👇' };

/** N1 (spec-12): qué vende. */
export const N1_BUSINESS_DESCRIPTION: SentMessage = { kind: 'text', text: 'Cuéntanos de tu negocio: ¿qué vendes o a qué te dedicas?' };

/** N2 (spec-12): lista "Elegir días" con las 4 opciones del spec y los ids del Implementador. */
export const N2_OPEN_DAYS: SentMessage = {
  kind: 'list',
  list: {
    bodyText: '¿Qué días abre tu negocio?',
    buttonText: 'Elegir días',
    rows: [
      { id: 'PRS_DAYS_TODOS_LOS_DIAS', title: 'Todos los días' },
      { id: 'PRS_DAYS_LUNES_A_SABADO', title: 'Lunes a sábado' },
      { id: 'PRS_DAYS_LUNES_A_VIERNES', title: 'Lunes a viernes' },
      // spec-20 "Precisiones" (c): las 6 opciones, tal cual y en este orden ("Otros días" ya no se ofrece); los ids
      // siguen el patrón PRS_DAYS_<valor> (spec-20, línea 121).
      { id: 'PRS_DAYS_CASI_TODOS_LOS_DIAS', title: 'Casi todos los días' },
      { id: 'PRS_DAYS_SOLO_FINES_DE_SEMANA', title: 'Solo fines de semana' },
      { id: 'PRS_DAYS_NINGUNA', title: 'Ninguna de estas' }
    ]
  }
};

/** F1 (spec-12): las 3 fotos, que puede mandar todas juntas. */
export const F1_PHOTOS: SentMessage = {
  kind: 'text',
  text:
    '📸 Ahora mándanos *3 fotos* de tu negocio:\n' +
    '1. La *fachada* (por fuera, que se vea la entrada).\n' +
    '2. *Adentro* de tu negocio.\n' +
    '3. *Desde detrás del mostrador*, donde atiendes.\n\n' +
    'Puedes mandarlas todas juntas.'
};

/** D1 (spec-12): nombre completo. */
export const D1_FULL_NAME: SentMessage = { kind: 'text', text: '¿Cuál es tu nombre completo, como aparece en tu INE?' };

/** D2 (spec-12): comprobante de domicilio. */
export const D2_ADDRESS_PROOF: SentMessage = {
  kind: 'text',
  text: 'Envíanos una foto o PDF de tu *comprobante de domicilio* (luz, agua, teléfono o predial).'
};

/** D2-otra-cosa (spec-12): sin comprobante no avanza. */
export const D2_RETRY: SentMessage = { kind: 'text', text: 'Para seguir necesitamos tu comprobante de domicilio 📄.' };

/** C1 (spec-12) en día hábil, para "María López Hernández" (va el primer nombre). */
export const C1_MARIA: SentMessage = {
  kind: 'text',
  text: '✅ ¡Gracias, María! Recibimos tu solicitud. La revisamos y te confirmamos tu visita por aquí.'
};

/** C1-finde (spec-12, aprobado por WD) para "María", con el próximo día hábil ya escrito ("lunes 7 de diciembre"). */
export function c1NonWorkingDayFor(input: NonWorkingDayTextInput): SentMessage {
  return {
    kind: 'text',
    text:
      '✅ ¡Gracias, María! Recibimos tu solicitud. Nuestro equipo confirma visitas en días hábiles: escríbenos el ' +
      `*${input.nextBusinessDay}* por aquí y te confirmamos tu visita.`
  };
}

/** F-faltan (spec-12) con `n` fotos recibidas. */
export function photosMissingFor(input: PhotosMissingInput): SentMessage {
  return { kind: 'text', text: `Llevamos ${input.received} de 3 fotos 📸. Mándanos las que faltan para seguir.` };
}

/** C-espera (spec-12): escribe mientras su solicitud está por confirmar. */
export const C_WAITING: SentMessage = { kind: 'text', text: 'Ya tenemos tu solicitud ✅. Te confirmamos tu visita por aquí.' };

/** C2 (spec-12) para el jueves 10 de diciembre de 2026: la visita confirmada. */
export const C2_THURSDAY_10_DEC: SentMessage = {
  kind: 'text',
  text: '✅ Tu visita está confirmada para el *jueves 10 de diciembre*. Te visitaremos en tu negocio ese día.'
};

/** N2 descarta (spec-20, texto exacto de "Precisiones" (b)): abre pocos días. */
export const FEW_OPEN_DAYS: SentMessage = {
  kind: 'text',
  text: 'Gracias por tu interés 🙌. Por ahora nuestros créditos son para negocios que abren al menos de lunes a viernes. Si más adelante tu negocio abre más días, escríbenos y con gusto te atendemos.'
};

/** F1, aviso inmediato (spec-20): la misma foto otra vez. */
export const PHOTO_REPEATED: SentMessage = { kind: 'text', text: 'Esa foto ya la habías mandado; mándame una diferente.' };

/** F1, aviso inmediato (spec-20): un archivo que no es imagen, o un documento. */
export const PHOTO_NOT_IMAGE: SentMessage = { kind: 'text', text: 'No pude abrir ese archivo; mándalo como foto.' };
