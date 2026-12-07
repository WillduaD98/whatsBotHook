// Tests de services/campaignTouch.service.ts y models/CampaignTouch.ts (spec-03 tarea 0), sin BD real.
// Regla: un documento por teléfono; la PRIMERA palabra/fecha se escribe solo al crearlo y no cambia después, la
// ÚLTIMA se actualiza en cada toque y touchCount suma 1. Todo en UNA operación atómica (§12): upsert con
// $setOnInsert (first*), $set (last*) e $inc (touchCount). Se aísla el modelo Mongoose (la BD), no el service:
// se revisa la operación que el service le manda a Mongo, que es lo que garantiza esa regla.
// Límite honesto: que Mongo respete $setOnInsert en el 2º toque no se prueba aquí (requiere BD de prueba).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { findOneAndUpdate } = vi.hoisted(() => ({ findOneAndUpdate: vi.fn() }));
vi.mock('../models/CampaignTouch.js', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  CampaignTouch: { findOneAndUpdate }
}));

import { recordCampaignTouch } from '../services/campaignTouch.service.js';

const WAID = '525512345678';
const FIRST_AT = new Date('2026-12-01T10:00:00.000Z');
const SECOND_AT = new Date('2026-12-02T15:30:00.000Z');

beforeEach(() => {
  findOneAndUpdate.mockReset();
  findOneAndUpdate.mockResolvedValue(null);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('recordCampaignTouch', () => {
  it('primer toque: una sola operación upsert por waId; first = last = la palabra y la misma fecha; touchCount +1', async () => {
    vi.setSystemTime(FIRST_AT);
    await recordCampaignTouch({ waId: WAID, keyword: 'SURTIR' });
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { waId: WAID },
      {
        $setOnInsert: { firstKeyword: 'SURTIR', firstAt: FIRST_AT },
        $set: { lastKeyword: 'SURTIR', lastAt: FIRST_AT },
        $inc: { touchCount: 1 }
      },
      expect.objectContaining({ upsert: true })
    );
  });

  it('segundo toque con otra palabra: first* solo en $setOnInsert (se conserva), last* cambia, touchCount +1', async () => {
    vi.setSystemTime(FIRST_AT);
    await recordCampaignTouch({ waId: WAID, keyword: 'SURTIR' });
    vi.setSystemTime(SECOND_AT);
    await recordCampaignTouch({ waId: WAID, keyword: 'APLICAR' });

    expect(findOneAndUpdate).toHaveBeenCalledTimes(2);
    const [filter, update] = findOneAndUpdate.mock.calls[1];
    expect(filter).toEqual({ waId: WAID });
    expect(update).toEqual({
      $setOnInsert: { firstKeyword: 'APLICAR', firstAt: SECOND_AT },
      $set: { lastKeyword: 'APLICAR', lastAt: SECOND_AT },
      $inc: { touchCount: 1 }
    });
  });

  it('si Mongo falla, el error sube (lo atrapa quien llama: recordCampaignTouchSafely)', async () => {
    findOneAndUpdate.mockRejectedValue(new Error('Mongo caído'));
    await expect(recordCampaignTouch({ waId: WAID, keyword: 'SURTIR' })).rejects.toThrow('Mongo caído');
  });
});

describe('CampaignTouch · schema', () => {
  it('waId único; palabras String sin enum (tarea 0b); touchCount sin default (lo crea el $inc del upsert)', async () => {
    const { CampaignTouchSchema } = await vi.importActual<typeof import('../models/CampaignTouch.js')>('../models/CampaignTouch.js');
    expect(CampaignTouchSchema.path('waId').options.unique).toBe(true);
    for (const field of ['firstKeyword', 'lastKeyword']) {
      expect(CampaignTouchSchema.path(field).instance).toBe('String');
      expect(CampaignTouchSchema.path(field).options.enum).toBeUndefined();
    }
    expect(CampaignTouchSchema.path('touchCount').options.default).toBeUndefined();
  });
});
