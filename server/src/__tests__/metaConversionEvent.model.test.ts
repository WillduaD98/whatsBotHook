// La bandeja de salida de eventos a Meta (models/MetaConversionEvent.ts), sin BD: se lee el schema. Esperados desde
// spec-17 C1 punto 2 (campos, `dedupeKey` único, minimización: sin nombre, teléfono cifrado ni datos de la solicitud).
// C1b punto 2: se suman `leadId` (explícito; la ficha lee por él, así que va indexado), `lastFbtraceId` y `sentAt`.
// "decisiones C1b" (3): los documentos de antes de C1b no lo tienen (null por defecto, sin migración).
// spec-29 parte 2 (WD 2026-12-09) e inventario: se suman `lastErrorSubcode` y `lastErrorDetail`, null por defecto.
import { describe, expect, it } from 'vitest';
import { MetaConversionEvent } from '../models/MetaConversionEvent.js';

const { schema } = MetaConversionEvent;

describe('MetaConversionEvent · campos', () => {
  it('solo los campos de la bandeja (más los de Mongoose)', () => {
    expect(Object.keys(schema.paths).sort()).toStrictEqual([
      '__v', '_id', 'attempts', 'createdAt', 'ctwaClid', 'dedupeKey', 'eventName', 'eventTime', 'lastErrorCode', 'lastErrorDetail',
      'lastErrorSubcode', 'lastFbtraceId', 'leadId', 'nextAttemptAt', 'sentAt', 'status', 'updatedAt', 'waId'
    ]);
  });

  // spec-35 (cambio declarado): suma CANCELLED (el contacto se bloqueó; nunca se manda ni se reactiva).
  it('status: PENDING por defecto, entre PENDING, SENT, FAILED, EXPIRED y CANCELLED', () => {
    const status = schema.path('status');
    expect([status.options.default, status.options.enum]).toStrictEqual(['PENDING', ['PENDING', 'SENT', 'FAILED', 'EXPIRED', 'CANCELLED']]);
  });

  it('dedupeKey único; índice { status, nextAttemptAt } para el reclamo', () => {
    expect(schema.path('dedupeKey').options.unique).toBe(true);
    expect(schema.indexes().map(([keys]) => keys)).toContainEqual({ status: 1, nextAttemptAt: 1 });
  });

  it('leadId, lastFbtraceId y sentAt en null por defecto; leadId indexado', () => {
    expect(['leadId', 'lastFbtraceId', 'sentAt'].map((field) => schema.path(field).options.default)).toStrictEqual([null, null, null]);
    expect(schema.path('leadId').options.index).toBe(true);
  });

  it('lastErrorSubcode (número) y lastErrorDetail (texto), null por defecto (spec-29)', () => {
    const fields = ['lastErrorSubcode', 'lastErrorDetail'].map((field) => [schema.path(field).instance, schema.path(field).options.default]);
    expect(fields).toStrictEqual([['Number', null], ['String', null]]);
  });
});
