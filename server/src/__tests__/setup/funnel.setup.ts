// Frontera falsa del embudo de crédito (spec-14 A1), compartida por los proyectos vitest cuyo código toca el embudo:
// los modelos FunnelLead, FunnelStageChange y AdReferral, y desde spec-35 el bloqueo de contactos (ContactBlock y su
// historial: el embudo no mueve a un bloqueado). Cada caso arranca con la BD del embudo y sin bloqueos. Se carga como
// setupFile extra de cada proyecto (vitest.config.ts); funnel.service, adReferral.service y contactBlock.service corren
// reales.
import { beforeEach, vi } from 'vitest';

const funnel = await vi.hoisted(async () => import('../helpers/funnelDbMocks.js'));
const blocks = await vi.hoisted(async () => import('../helpers/contactBlockStore.js'));
vi.mock('../../models/FunnelLead.js', () => funnel.fakeFunnelLeadModule);
vi.mock('../../models/FunnelStageChange.js', () => funnel.fakeFunnelStageChangeModule);
vi.mock('../../models/AdReferral.js', () => funnel.fakeAdReferralModule);
vi.mock('../../models/ContactBlock.js', () => blocks.fakeContactBlockModule);
vi.mock('../../models/ContactBlockChange.js', () => blocks.fakeContactBlockChangeModule);

beforeEach(() => {
  funnel.resetFunnelDb();
  blocks.resetContactBlockDb();
});
