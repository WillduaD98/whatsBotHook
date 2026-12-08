// Types de los tests del worker de la cola del webhook (spec-14, línea base). Solo types (CLAUDE.md §2).
import type { Types } from 'mongoose';

/** Evento ya reclamado (status 'processing') tal como lo devuelve `WebhookEvent.findOneAndUpdate`. */
export type ClaimedEventFixture = {
  _id: Types.ObjectId;
  waId: string;
  messageId: string | null;
  payload: unknown;
  attempts: number;
  maxAttempts: number;
};

/** Entrada de `drainEvents`: el teléfono que se agenda y los eventos que la cola le entrega, en orden. */
export type DrainEventsInput = {
  waId: string;
  events: readonly ClaimedEventFixture[];
};

/** Entrada de `scheduledTask` (webhookWorkerStart.service.test.ts): la expresión de cron de la tarea. */
export type ScheduledTaskInput = {
  expression: string;
};
