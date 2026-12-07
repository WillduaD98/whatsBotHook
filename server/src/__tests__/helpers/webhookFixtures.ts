// Datos de prueba del webhook de Meta (spec-06 E1b), compartidos por webhookController.test.ts (por HTTP) y
// webhookPayload.mapper.test.ts (puro). Datos ficticios.

/** Número que recibió el mensaje (phone_number_id de Meta). */
export const PHONE_NUMBER_ID = '100200300400500';

/** Remitente como lo manda Meta para un móvil mexicano (521 + 10 dígitos). */
export const FROM_META = '5215512345678';

/** `FROM_META` normalizado (52 + los mismos 10 dígitos), como se encola. */
export const WAID = '525512345678';

/** Mensaje de texto entrante tal como llega en `messages[]`. */
export const TEXT_MSG = { from: FROM_META, id: 'wamid.IN-1', timestamp: '1764700000', type: 'text', text: { body: 'Hola' } };

/** `metadata` del cambio: el número del negocio que recibió el mensaje. */
export const METADATA = { display_phone_number: '525500000000', phone_number_id: PHONE_NUMBER_ID };

/** Remitente de un segundo cliente (521 + 10 dígitos), para envíos con mensajes de dos teléfonos (spec-07). */
export const OTHER_FROM_META = '5215587654321';

/** `OTHER_FROM_META` normalizado (52 + los mismos 10 dígitos), como se encola. */
export const OTHER_WAID = '525587654321';

/**
 * `referral` que Meta agrega a un mensaje que viene de un anuncio de Clic a WhatsApp (spec-14). Datos ficticios; la
 * forma sigue la referencia de mensajes del webhook (source_url, source_id, source_type, headline, body, ctwa_clid).
 */
export const AD_REFERRAL = {
  source_url: 'https://fb.me/anuncio-de-prueba',
  source_id: '120200000000000001',
  source_type: 'ad',
  headline: 'Crédito para tu negocio',
  body: 'Escríbenos por WhatsApp',
  ctwa_clid: 'ARAkLmN0pQrStUvWxYz-prueba'
};

/** `TEXT_MSG` con el `referral` de un anuncio (el mismo texto, el mismo id). */
export const REFERRAL_TEXT_MSG = { ...TEXT_MSG, referral: AD_REFERRAL };
