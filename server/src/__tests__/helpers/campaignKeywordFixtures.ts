// Palabras de campaña de prueba tal como salen de BD (spec-06), compartidas por los tests del mapper, del service y
// de las rutas. Datos ficticios.
import { Types } from 'mongoose';
import type { CampaignKeywordLean } from '../../types/campaign.types.js';

/** Id de la palabra PROMO (texto, como llega en la ruta del PATCH). */
export const PROMO_ID = '64b7f0c2a1b2c3d4e5f60901';

/** Fecha de alta de PROMO. */
export const PROMO_CREATED_AT = new Date('2026-12-01T10:00:00.000Z');

/** PROMO activa, con su alta en el historial (que el panel no debe ver). */
export const PROMO_LEAN: CampaignKeywordLean = {
  _id: new Types.ObjectId(PROMO_ID),
  keyword: 'PROMO',
  active: true,
  history: [{ action: 'CREATED', at: PROMO_CREATED_AT }],
  createdAt: PROMO_CREATED_AT,
  updatedAt: PROMO_CREATED_AT
};

/** PROMO después de desactivarla. */
export const PROMO_INACTIVE_LEAN: CampaignKeywordLean = { ...PROMO_LEAN, active: false };

/** SURTIR (palabra sembrada), desactivada, dada de alta antes que PROMO. */
export const SURTIR_INACTIVE_LEAN: CampaignKeywordLean = {
  ...PROMO_LEAN,
  _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60902'),
  keyword: 'SURTIR',
  active: false,
  createdAt: new Date('2026-11-20T09:00:00.000Z')
};

/**
 * PROMO recién dada de alta desde spec-13: guarda además la frase tal como la escribió el operador, con trim (" promo "
 * → "promo"). Es lo que el upsert deja en BD con `$setOnInsert`.
 */
export const PROMO_WITH_PHRASE_LEAN: CampaignKeywordLean = { ...PROMO_LEAN, phrase: 'promo' };
