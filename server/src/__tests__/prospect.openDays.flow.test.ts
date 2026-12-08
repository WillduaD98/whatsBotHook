// N2 · días que abre: las opciones que descartan (spec-20). Frontera falsa: setup/prospect.setup.ts y
// setup/funnel.setup.ts; flujo, funnel.service y mappers corren reales. Esperados desde spec-20:
// - "Aprobado por WD" y "Precisiones" (c): "Solo fines de semana" y "Ninguna de estas" descartan.
// - "Diseño técnico" A e "Inventario": se cierra por el mismo camino que los otros descartes (`endProspect`), con el
//   outcome ABRE_POCOS_DIAS, el `openDays` guardado, el texto de cierre exacto ("Precisiones" (b)) y el embudo a
//   PERDIDO con el motivo del bot ABRE_POCOS_DIAS.
import { describe, expect, it } from 'vitest';
import { expectBotMoved, givenLead } from './helpers/funnelExpectations.js';
import { leadAt } from './helpers/funnelFixtures.js';
import { FEW_OPEN_DAYS } from './helpers/prospectExpectedMessages.js';
import { expectFinished, givenProspect, givenWriteReturns, sentInOrder, tapButton } from './helpers/prospectFlowHarness.js';
import { AT_OPEN_DAYS, PROSPECT_WAID } from './helpers/prospectSeeds.js';

const BOT = { kind: 'BOT' } as const;

describe('N2 · abre pocos días → se descarta', () => {
  it.each([
    { id: 'PRS_DAYS_SOLO_FINES_DE_SEMANA', title: 'Solo fines de semana', openDays: 'SOLO_FINES_DE_SEMANA' },
    { id: 'PRS_DAYS_NINGUNA', title: 'Ninguna de estas', openDays: 'NINGUNA' }
  ] as const)('"$title" → termina con ABRE_POCOS_DIAS, el texto de cierre y el embudo a PERDIDO', async ({ id, title, openDays }) => {
    givenLead({ lead: leadAt({ stage: 'CALIFICANDO' }) });
    givenProspect({ prospect: AT_OPEN_DAYS });
    givenWriteReturns({ prospect: { ...AT_OPEN_DAYS, step: 'DONE', outcome: 'ABRE_POCOS_DIAS', openDays } });

    await tapButton({ buttonId: id, title });

    expectFinished({ from: 'OPEN_DAYS', outcome: 'ABRE_POCOS_DIAS', set: { openDays } });
    expect(sentInOrder()).toStrictEqual([FEW_OPEN_DAYS]);
    expectBotMoved({ waId: PROSPECT_WAID, from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'ABRE_POCOS_DIAS', stageBeforeLost: 'CALIFICANDO', actor: BOT });
  });
});
