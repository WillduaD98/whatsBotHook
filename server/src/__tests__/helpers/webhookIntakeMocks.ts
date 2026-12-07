// Frontera falsa del POST /webhook (spec-06 E1b, partido en spec-07): la cola en BD (WebhookEvent.create), el worker
// (scheduleProcessing) y la actualización de estatus en BD (updateMessageStatusByWamid). La comparten los tests del
// proyecto vitest "webhook"; los `vi.mock` están en setup/webhookIntake.setup.ts. Este archivo NO importa código de la
// app: el setup lo carga dentro de `vi.hoisted` y los tests lo importan, así todos usan la misma instancia de cada `vi.fn`.
import { vi } from 'vitest';

/** Un `vi.fn` por cada pieza de la frontera que toca el webhook. */
export const webhookBoundary = {
  createEvent: vi.fn(),
  scheduleProcessing: vi.fn(),
  updateMessageStatusByWamid: vi.fn()
};

/** Módulo falso de models/WebhookEvent.ts: solo `create`, lo único que usa la cola. */
export const fakeWebhookEventModule = { WebhookEvent: { create: webhookBoundary.createEvent } };

/** Módulo falso de services/webhookWorker.service.ts: solo `scheduleProcessing`. */
export const fakeWebhookWorkerModule = { scheduleProcessing: webhookBoundary.scheduleProcessing };

/** Módulo falso de services/context.service.ts: solo `updateMessageStatusByWamid`. */
export const fakeContextServiceModule = { updateMessageStatusByWamid: webhookBoundary.updateMessageStatusByWamid };
