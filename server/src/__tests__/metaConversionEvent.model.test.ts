// La bandeja de salida de eventos a Meta (models/MetaConversionEvent.ts), sin BD: se lee el schema. Esperados desde
// spec-17 C1 punto 2 (campos, `dedupeKey` único, minimización: sin nombre, teléfono cifrado ni datos de la solicitud).
// C1b punto 2: se suman `leadId` (explícito; la ficha lee por él, así que va indexado), `lastFbtraceId` y `sentAt`.
// "decisiones C1b" (3): los documentos de antes de C1b no lo tienen (null por defecto, sin migración).
import { describe, expect, it } from 'vitest';
import { MetaConversionEvent } from '../models/MetaConversionEvent.js';

const { schema } = MetaConversionEvent;

describe('MetaConversionEvent · campos', () => {
  it('solo los campos de la bandeja (más los de Mongoose)', () => {
    expect(Object.keys(schema.paths).sort()).toStrictEqual([
      '__v', '_id', 'attempts', 'createdAt', 'ctwaClid', 'dedupeKey', 'eventName', 'eventTime', 'lastErrorCode', 'lastFbtraceId',
      'leadId', 'nextAttemptAt', 'sentAt', 'status', 'updatedAt', 'waId'
    ]);
  });

  it('status: PENDING por defecto, entre PENDING, SENT, FAILED y EXPIRED', () => {
    const status = schema.path('status');
    expect([status.options.default, status.options.enum]).toStrictEqual(['PENDING', ['PENDING', 'SENT', 'FAILED', 'EXPIRED']]);
  });

  it('dedupeKey único; índice { status, nextAttemptAt } para el reclamo', () => {
    expect(schema.path('dedupeKey').options.unique).toBe(true);
    expect(schema.indexes().map(([keys]) => keys)).toContainEqual({ status: 1, nextAttemptAt: 1 });
  });

  it('leadId, lastFbtraceId y sentAt en null por defecto; leadId indexado', () => {
    expect(['leadId', 'lastFbtraceId', 'sentAt'].map((field) => schema.path(field).options.default)).toStrictEqual([null, null, null]);
    expect(schema.path('leadId').options.index).toBe(true);
  });
});
