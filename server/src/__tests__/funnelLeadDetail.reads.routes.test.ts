// Ficha "Detalles del contacto", GET /api/funnel/:id: qué lee y qué nunca lee (minimización, §18 y §23). Movido tal
// cual de funnelLeadDetail.routes.test.ts en spec-32 (para no pasar de 300 líneas); misma frontera falsa:
// setup/funnel.setup.ts y setup/funnelRoutes.setup.ts. Esperados desde spec-14 (resumen de la tarjeta sin nombre
// completo de más, sin ubicación, fotos, comprobante ni marcas; "Datos del prospecto" con su propia proyección),
// spec-28 (la ficha lee location y flags) y spec-31 (la ficha lee nombre completo, fotos, comprobante y resultado).
import { beforeEach, describe, expect, it } from 'vitest';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { ANSWERED_PROSPECT, CITY_ID, STATE_ID } from './helpers/funnelDetailFixtures.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';

/**
 * Campos del prospecto que nunca se leen para el resumen de la tarjeta (§18, §23). spec-32 (WD 2026-12-09, cambio
 * declarado): la tarjeta sí lee `location` y `matchedCircleId` para su ciudad, zona y "Ver en mapa".
 */
const NEVER_READ = ['fullName', 'businessPhotos', 'addressProof', 'flags', 'privacyAcceptedAt', 'confirmedBy'];
/** Campos que la consulta de la ficha nunca lee (§18, §23); location/flags desde spec-28, nombre/fotos/comprobante desde spec-31. */
const NEVER_READ_IN_ANSWERS = ['matchedCircleId', 'privacyAcceptedAt', 'confirmedBy'];

// Todos los casos leen la ficha de una persona del embudo en CALIFICANDO.
beforeEach(() => {
  funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
});

describe('GET /api/funnel/:id · qué lee (minimización, §18 y §23)', () => {
  it('lee por su teléfono: resumen de la tarjeta, "Datos del prospecto" y su conversación, cada uno con su proyección', async () => {
    funnelBoardDb.answersLean.mockResolvedValue(ANSWERED_PROSPECT);

    await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    expect(funnelBoardDb.prospectFind.mock.calls).toStrictEqual([[
      { waId: { $in: [LEAD_WAID] } },
      {
        waId: 1, fullName: 1, amount: 1, termWeeks: 1, coverageKind: 1, step: 1, visitDate: 1, cityId: 1, otherCityText: 1, businessDescription: 1,
        matchedCircleId: 1, location: 1,
        // spec-36 (cambio declarado): el estado de la solicitud, para la marca "Por confirmar".
        outcome: 1, _id: 0
      }
    ]]);
    expect(funnelBoardDb.prospectFindOne.mock.calls).toStrictEqual([[
      { waId: LEAD_WAID },
      {
        _id: 1, outcome: 1, fullName: 1, businessPhotos: 1, addressProof: 1,
        stateId: 1, cityId: 1, otherStateText: 1, otherCityText: 1, hasBusiness: 1, businessDescription: 1, businessAge: 1,
        isMainActivity: 1, openDays: 1, amount: 1, termWeeks: 1, weeklyPayment: 1, coverageKind: 1, location: 1, flags: 1
      }
    ]]);
    expect(funnelBoardDb.stateFind).toHaveBeenCalledWith({ _id: { $in: [STATE_ID] } }, { name: 1 });
    expect(funnelBoardDb.cityFind).toHaveBeenCalledWith({ _id: { $in: [CITY_ID] } }, { name: 1 });
    // spec-36 (cambio declarado): la conversación da también cuándo escribió por última vez (la ventana de 24 h).
    expect(funnelBoardDb.conversation.find.mock.calls).toStrictEqual([[{ waId: { $in: [LEAD_WAID] } }, { _id: 1, waId: 1, lastUserInteractionAt: 1 }]]);
    expect(funnelBoardDb.conversation.findOne).toHaveBeenCalledWith({ waId: LEAD_WAID });
  });

  it.each(NEVER_READ_IN_ANSWERS)('"Datos del prospecto" no pide %s', async (field) => {
    await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    const [call] = funnelBoardDb.prospectFindOne.mock.calls;
    expect(call?.[1]).not.toHaveProperty(field);
  });

  it('no está en "Atención personalizada" → no lee mensajes', async () => {
    await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });
    expect(funnelBoardDb.messageAggregate).not.toHaveBeenCalled();
  });

  it.each(NEVER_READ.filter((field) => field !== 'fullName'))('el resumen de la tarjeta no pide %s (el nombre sí: es su título)', async (field) => {
    await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` });

    const [call] = funnelBoardDb.prospectFind.mock.calls;
    expect(call?.[1]).not.toHaveProperty(field);
  });
});
