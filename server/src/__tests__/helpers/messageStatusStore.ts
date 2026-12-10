// BD falsa de los mensajes salientes para el estatus de entrega (spec-40): `Message.updateOne` con la semántica de
// Mongo que usa `updateMessageStatusByWamid`, nada más:
// - filtro por `messageId` y `status: { $in: [...] }` (`null` en la lista cubre al mensaje sin estatus);
// - escritura condicional síncrona (como una sola operación atómica de Mongo): dos estatus a la vez, cada uno ve lo que
//   dejó el anterior;
// - `$set` de `status` y `deliveryError`.
// Este archivo NO importa código de la app.
import { vi } from 'vitest';
import type {
  GivenOutgoingInput,
  MessageStatusFilterFixture,
  MessageStatusUpdateFixture,
  StoredOutgoingFixture,
  StoredOutgoingInput
} from './contextServiceTest.types.js';

const stored: StoredOutgoingFixture[] = [];

/** `Message.updateOne` falso: actualiza el primero que cumple el filtro; `modifiedCount` 1 si escribió. */
export const messageStatusUpdateOne = vi.fn((filter: MessageStatusFilterFixture, update: MessageStatusUpdateFixture) => {
  const found = stored.find((message) => message.messageId === filter.messageId && filter.status.$in.includes(message.status));
  if (found) Object.assign(found, update.$set);
  const changed = found ? 1 : 0;
  return Promise.resolve({ acknowledged: true, matchedCount: changed, modifiedCount: changed });
});

/** Cada caso arranca sin mensajes guardados. */
export function resetMessageStatusStore(): void {
  stored.length = 0;
  messageStatusUpdateOne.mockClear();
}

/** Siembra un saliente con su estatus y su error, como los deja el envío o el webhook. */
export function givenOutgoing(input: GivenOutgoingInput): void {
  stored.push({ messageId: input.messageId, status: input.status, deliveryError: input.deliveryError ?? null });
}

/** El saliente guardado con ese wamid (o `undefined`). */
export function storedOutgoing(input: StoredOutgoingInput): StoredOutgoingFixture | undefined {
  return stored.find((message) => message.messageId === input.messageId);
}
