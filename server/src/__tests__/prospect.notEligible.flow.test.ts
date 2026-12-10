// Una solicitud que el panel cerró por "No cumplió condiciones" (spec-44) y vuelve a entrar al flujo de prospectos.
// Frontera falsa: helpers/prospectFlowMocks.ts (setup del proyecto prospectos); flow, services y mappers corren reales.
// Esperados desde el spec (decisión (c) y la nota del Revisor):
// - la palabra de campaña o "Quiero un crédito" NO la reinician: recibe su motivo (el texto aprobado), como mucho una
//   vez cada 24 h, y nada se escribe en la solicitud; solo el panel la reactiva;
// - cerrada a medio flujo, un botón viejo de la pregunta en que iba no la hace avanzar ni manda la siguiente pregunta.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prospectMocks } from './helpers/prospectFlowMocks.js';
import { enterFlow, expectNoWrite, givenNow, givenProspect, sentInOrder, tapButton } from './helpers/prospectFlowHarness.js';
import { AT_HAS_BUSINESS, AWAITING_VISIT, PROSPECT_WAID } from './helpers/prospectSeeds.js';

const NOT_ELIGIBLE_TEXT =
  'Gracias por tu interés en Tanda Ya! 🙏 Revisamos tu solicitud y por el momento no podemos ofrecerte un crédito. ' +
  'Si más adelante cambia la situación de tu negocio, escríbenos y con gusto la revisamos de nuevo.';
const NOW = '2026-12-10T18:00:00.000Z';
const CLAIM_WON = { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
const CLAIM_LOST = { acknowledged: true, matchedCount: 0, modifiedCount: 0 };

beforeEach(() => {
  givenNow({ iso: NOW });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('entra con la palabra de campaña o "Quiero un crédito"', () => {
  it('→ su motivo, una vez; sin bienvenida ni reinicio de la solicitud', async () => {
    givenProspect({ prospect: { ...AWAITING_VISIT, outcome: 'NO_CUMPLE_CONDICIONES' } });
    prospectMocks.prospect.updateOne.mockResolvedValue(CLAIM_WON);
    await enterFlow();
    expect(sentInOrder()).toStrictEqual([{ kind: 'text', text: NOT_ELIGIBLE_TEXT }]);
    expectNoWrite();
  });

  it('el tope de 24 h: se aparta con la escritura condicional de spec-43 (closedReplyAt)', async () => {
    givenProspect({ prospect: { ...AWAITING_VISIT, outcome: 'NO_CUMPLE_CONDICIONES' } });
    prospectMocks.prospect.updateOne.mockResolvedValue(CLAIM_WON);
    await enterFlow();
    expect(prospectMocks.prospect.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ waId: PROSPECT_WAID, $or: [{ closedReplyAt: null }, { closedReplyAt: { $lte: new Date('2026-12-09T18:00:00.000Z') } }] }),
      { $set: { closedReplyAt: new Date(NOW) } }
    );
  });

  it('ya lo recibió en las últimas 24 h → nada, y tampoco se reinicia', async () => {
    givenProspect({ prospect: { ...AWAITING_VISIT, outcome: 'NO_CUMPLE_CONDICIONES' } });
    prospectMocks.prospect.updateOne.mockResolvedValue(CLAIM_LOST);
    await enterFlow();
    expect(sentInOrder()).toStrictEqual([]);
    expectNoWrite();
  });
});

describe('cerrada a medio flujo (nota del Revisor)', () => {
  it('toca un botón de la pregunta en que iba → no avanza ni sale la siguiente pregunta', async () => {
    givenProspect({ prospect: { ...AT_HAS_BUSINESS, outcome: 'NO_CUMPLE_CONDICIONES' } });
    await tapButton({ buttonId: 'PRS_HAS_BUSINESS_YES', title: 'Sí, tengo negocio' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([]);
  });
});
