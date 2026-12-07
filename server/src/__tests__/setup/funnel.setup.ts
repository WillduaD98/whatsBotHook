// Frontera falsa del embudo de crédito (spec-14 A1), compartida por los proyectos vitest cuyo código toca el embudo:
// los modelos FunnelLead, FunnelStageChange y AdReferral. Cada caso arranca con la BD del embudo vacía. Se carga como
// setupFile extra de cada proyecto (vitest.config.ts); funnel.service y adReferral.service corren reales.
import { beforeEach, vi } from 'vitest';

const funnel = await vi.hoisted(async () => import('../helpers/funnelDbMocks.js'));
vi.mock('../../models/FunnelLead.js', () => funnel.fakeFunnelLeadModule);
vi.mock('../../models/FunnelStageChange.js', () => funnel.fakeFunnelStageChangeModule);
vi.mock('../../models/AdReferral.js', () => funnel.fakeAdReferralModule);

beforeEach(() => {
  funnel.resetFunnelDb();
});
