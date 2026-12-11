// Lo que el bot le contesta después de que el panel cambió su cita (spec-45, "Causa": "si el cliente escribe, el bot le
// reenvía C2 con la fecha vieja"). Frontera falsa: helpers/prospectFlowMocks.ts (proyecto prospectos); flow, services
// y mappers corren reales. Esperados desde el spec y el IMPL LISTO:
// - reagendada (CITA_CONFIRMADA con el día nuevo) → C2 con el día NUEVO;
// - regresada a Solicitud completa (POR_CONFIRMAR, sin día) → C-espera, nunca C2 con el día viejo.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { C_WAITING } from './helpers/prospectExpectedMessages.js';
import { enterFlow, expectNoWrite, givenNow, givenProspect, sentInOrder } from './helpers/prospectFlowHarness.js';
import { AWAITING_VISIT, VISIT_CONFIRMED } from './helpers/prospectSeeds.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('el cliente vuelve a escribir después de un cambio de cita', () => {
  it('reagendada al viernes 11 → C2 con el día nuevo, sin escribir', async () => {
    givenNow({ iso: '2026-12-07T18:00:00.000Z' });
    givenProspect({ prospect: { ...VISIT_CONFIRMED, visitDate: '2026-12-11' } });
    await enterFlow();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([
      { kind: 'text', text: '✅ Tu visita está confirmada para el *viernes 11 de diciembre*. Te visitaremos en tu negocio ese día.' }
    ]);
  });

  it('regresada a Solicitud completa (por confirmar, sin día) → C-espera, nunca la fecha vieja', async () => {
    givenNow({ iso: '2026-12-07T18:00:00.000Z' });
    givenProspect({ prospect: AWAITING_VISIT });
    await enterFlow();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([C_WAITING]);
  });
});
