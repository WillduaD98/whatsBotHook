// Frontera falsa del worker de la cola del webhook (spec-14, línea base): la cola en BD (WebhookEvent) y el
// procesamiento del mensaje (processIncomingMessage, que tiene sus propios tests de la escalera). El worker corre real.
// Los `vi.mock` están en setup/webhookWorker.setup.ts. Este archivo NO importa código de la app: el setup lo carga
// dentro de `vi.hoisted` y los tests lo importan, así todos usan la misma instancia de cada `vi.fn`.
import { vi } from 'vitest';

/** Un `vi.fn` por cada pieza de la frontera que toca el worker. */
export const workerBoundary = {
  claimNext: vi.fn(),
  updateOne: vi.fn(),
  processIncomingMessage: vi.fn()
};

/** Módulo falso de models/WebhookEvent.ts: el reclamo atómico y la actualización del estado. */
export const fakeWebhookEventModule = {
  WebhookEvent: { findOneAndUpdate: workerBoundary.claimNext, updateOne: workerBoundary.updateOne }
};

/** Módulo falso de services/incomingMessage.service.ts. */
export const fakeIncomingMessageModule = { processIncomingMessage: workerBoundary.processIncomingMessage };
