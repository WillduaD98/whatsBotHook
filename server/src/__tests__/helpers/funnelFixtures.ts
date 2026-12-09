// Personas del embudo de prueba (spec-14 A1), compartidas por los tests del mapa de transiciones, del bot y de las
// rutas del tablero. Datos ficticios.
import { Types } from 'mongoose';
import type { FunnelLeadFixture, LeadAtInput, LeadOfInput } from './funnelTest.types.js';

/** Id de la persona del embudo (texto, como llega en la URL del panel). */
export const LEAD_ID = '64b7f0c2a1b2c3d4e5f65001';

/** Teléfono de la persona del embudo (formato interno, 52 + 10 dígitos). */
export const LEAD_WAID = '525512345678';

/** Desde cuándo está en su etapa, por defecto. */
export const STAGE_ENTERED_AT = new Date('2026-12-06T15:00:00.000Z');

/** La persona en esa etapa, tal como la devuelve `.lean()` (los campos de perdido solo si se piden). */
export function leadAt(input: LeadAtInput): FunnelLeadFixture {
  const { stage, lostReason, stageBeforeLost, stageEnteredAt = STAGE_ENTERED_AT } = input;
  return {
    _id: new Types.ObjectId(LEAD_ID),
    waId: LEAD_WAID,
    stage,
    stageEnteredAt,
    createdAt: STAGE_ENTERED_AT,
    updatedAt: stageEnteredAt,
    ...(lostReason ? { lostReason } : {}),
    ...(stageBeforeLost ? { stageBeforeLost } : {})
  };
}

/**
 * Una persona del embudo en esa etapa con su propio id y teléfono (`leadAt` usa uno fijo), para los tableros con varias
 * tarjetas (spec-30; compartida desde spec-32).
 */
export function leadOf(input: LeadOfInput): FunnelLeadFixture {
  return { ...leadAt({ stage: input.stage }), _id: new Types.ObjectId(), waId: input.waId };
}
