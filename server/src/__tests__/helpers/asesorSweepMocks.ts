// Frontera falsa de la cola de atención y su barrido (spec-14 A4a ronda 3, proyecto vitest "barrido"): el modelo
// Conversation y el programador node-cron. Los `vi.mock` están en setup/asesorSweep.setup.ts. Este archivo NO importa
// código de la app.
import { vi } from 'vitest';

/** Un `vi.fn` por operación que usan asesorQueue.service y asesorSweep.service. */
export const sweepBoundary = {
  updateOne: vi.fn(),
  updateMany: vi.fn(),
  countDocuments: vi.fn(),
  schedule: vi.fn()
};

/** Módulo falso de models/Conversation.ts. */
export const fakeConversationModule = {
  Conversation: { updateOne: sweepBoundary.updateOne, updateMany: sweepBoundary.updateMany, countDocuments: sweepBoundary.countDocuments }
};

/** Módulo falso de node-cron: solo `schedule` (el tick se corre a mano desde el test). */
export const fakeCronModule = { default: { schedule: sweepBoundary.schedule } };

/** Cada caso arranca con la BD sin nada que liberar. */
export function resetSweepBoundary(): void {
  for (const fake of Object.values(sweepBoundary)) fake.mockReset();
  sweepBoundary.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
  sweepBoundary.updateMany.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
  sweepBoundary.countDocuments.mockResolvedValue(0);
}
