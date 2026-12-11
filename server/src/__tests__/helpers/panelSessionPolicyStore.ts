// BD falsa de la política de sesiones del panel (spec-49, `PanelSessionPolicy`) con la semántica de Mongo que usa
// panelSession.service: `findOne({ key }).lean()` devuelve el documento (o null si nunca se cerraron todas) y
// `updateOne({ key }, { $set }, { upsert: true })` lo crea o mueve la fecha. El `vi.mock` va en setup/app.setup.ts (toda
// ruta con `requireAuth` la lee); cada caso arranca sin documento: ningún token válido se rechaza por fecha. Este
// archivo NO importa código de la app.
import { vi } from 'vitest';
import type { FakePanelSessionPolicy, FakePanelSessionPolicyFilter, FakePanelSessionPolicyUpdate } from './appTest.types.js';

/** Documentos guardados (a lo más uno, el del panel). */
export const panelSessionPolicies: FakePanelSessionPolicy[] = [];

/** `PanelSessionPolicy.findOne(filter)`: la consulta con su `.lean()`, que resuelve el documento de esa llave o null. */
const findOne = vi.fn((filter: FakePanelSessionPolicyFilter) => ({
  lean: () => Promise.resolve(panelSessionPolicies.find((policy) => policy.key === filter.key) ?? null)
}));

/** `PanelSessionPolicy.updateOne(filter, update, { upsert: true })`: mueve la fecha o crea el documento. */
const updateOne = vi.fn((filter: FakePanelSessionPolicyFilter, update: FakePanelSessionPolicyUpdate) => {
  const existing = panelSessionPolicies.find((policy) => policy.key === filter.key);
  if (existing) existing.sessionsValidFrom = update.$set.sessionsValidFrom;
  else panelSessionPolicies.push({ key: filter.key, sessionsValidFrom: update.$set.sessionsValidFrom });
  return Promise.resolve({ acknowledged: true, matchedCount: existing ? 1 : 0, modifiedCount: 1 });
});

/** Módulo falso de models/PanelSessionPolicy.js. */
export const fakePanelSessionPolicyModule = { PanelSessionPolicy: { findOne, updateOne } };

/** Sin documento: nunca se cerraron todas las sesiones. */
export function resetPanelSessionPolicies(): void {
  panelSessionPolicies.length = 0;
  findOne.mockClear();
  updateOne.mockClear();
}
