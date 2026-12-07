// GET /api/coverage (árbol estados → ciudades → zonas) y GET /api/coverage/changes (registro de cambios), spec-10
// "Contrato técnico" y "Decisiones de WD sobre la cascada" (3 y 4). Router real de /api con requireAuth real y BD
// falsa (proyecto vitest "cobertura"). El panel ve todo, activo e inactivo; cada ciudad cae bajo SU estado y cada zona
// bajo SU ciudad, en el orden por nombre que da la BD. DTO: `id` string, fechas ISO, sin `_id`/`__v`/`nameKey`, y el
// `googlePlaceId` ausente no se manda. El registro: los últimos 200, del más nuevo al más viejo.
// EN ROJO hasta que existan las rutas.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { coverageDb as db } from './helpers/coverageDbMocks.js';
import {
  CENTRO_DTO,
  CENTRO_LEAN,
  GTO_DTO,
  GTO_ID,
  GTO_LEAN,
  IRAPUATO_DTO,
  IRAPUATO_ID,
  IRAPUATO_LEAN,
  JAL_DTO,
  JAL_LEAN,
  JOYAS_DTO,
  JOYAS_LEAN,
  LEON_DTO,
  LEON_LEAN
} from './helpers/coverageFixtures.js';
import { coverageRequest, PANEL_USER } from './helpers/coverageRoutesHarness.js';

describe('GET /api/coverage', () => {
  it('sin nada dado de alta → 200 []', async () => {
    const result = await coverageRequest({ method: 'GET', path: '/coverage' });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual([]);
  });

  it('200 con el árbol: cada ciudad bajo su estado y cada zona bajo su ciudad, activos e inactivos', async () => {
    db.state.listLean.mockResolvedValue([GTO_LEAN, JAL_LEAN]);
    db.city.listLean.mockResolvedValue([IRAPUATO_LEAN, LEON_LEAN]);
    db.circle.listLean.mockResolvedValue([CENTRO_LEAN, JOYAS_LEAN]);
    const result = await coverageRequest({ method: 'GET', path: '/coverage' });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual([
      {
        ...GTO_DTO,
        cities: [
          { ...IRAPUATO_DTO, circles: [] },
          { ...LEON_DTO, circles: [CENTRO_DTO, JOYAS_DTO] }
        ]
      },
      { ...JAL_DTO, cities: [] }
    ]);
    for (const model of [db.state, db.city, db.circle]) {
      expect(model.find).toHaveBeenCalledWith({});
      expect(model.sort).toHaveBeenCalledWith({ name: 1 });
    }
  });
});

/** Entrada del registro: Irapuato desactivada, como la guarda Mongo. */
const DEACTIVATED_LEAN = {
  _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f61301'),
  actor: PANEL_USER,
  action: 'DEACTIVATE',
  entity: 'CITY',
  entityId: new Types.ObjectId(IRAPUATO_ID),
  summary: 'Desactivó la ciudad "Irapuato"',
  at: new Date('2026-12-03T09:15:00.000Z'),
  __v: 0
};

/** Entrada del registro: alta de Guanajuato. */
const CREATED_LEAN = {
  _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f61302'),
  actor: 'otra-persona',
  action: 'CREATE',
  entity: 'STATE',
  entityId: new Types.ObjectId(GTO_ID),
  summary: 'Alta del estado "Guanajuato"',
  at: new Date('2026-12-01T10:00:00.000Z'),
  __v: 0
};

describe('GET /api/coverage/changes', () => {
  it('200 con los últimos 200 cambios, del más nuevo al más viejo, como DTO', async () => {
    db.change.changesLean.mockResolvedValue([DEACTIVATED_LEAN, CREATED_LEAN]);
    const result = await coverageRequest({ method: 'GET', path: '/coverage/changes' });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual([
      {
        id: '64b7f0c2a1b2c3d4e5f61301',
        actor: PANEL_USER,
        action: 'DEACTIVATE',
        entity: 'CITY',
        entityId: IRAPUATO_ID,
        summary: 'Desactivó la ciudad "Irapuato"',
        at: '2026-12-03T09:15:00.000Z'
      },
      {
        id: '64b7f0c2a1b2c3d4e5f61302',
        actor: 'otra-persona',
        action: 'CREATE',
        entity: 'STATE',
        entityId: GTO_ID,
        summary: 'Alta del estado "Guanajuato"',
        at: '2026-12-01T10:00:00.000Z'
      }
    ]);
    expect(db.change.find).toHaveBeenCalledWith({});
    expect(db.change.sort).toHaveBeenCalledWith({ at: -1 });
    expect(db.change.limit).toHaveBeenCalledWith(200);
  });

  it('sin cambios → 200 [] y leer el registro no escribe nada', async () => {
    const result = await coverageRequest({ method: 'GET', path: '/coverage/changes' });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual([]);
    expect(db.change.create).not.toHaveBeenCalled();
  });
});
