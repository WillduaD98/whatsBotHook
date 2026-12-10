// Types de contextService.test.ts (línea base de spec-34 B2) y de su BD falsa del estatus de entrega
// (helpers/messageStatusStore.ts, spec-40). Solo types.
import type { MessageDeliveryError, MessageDeliveryStatus } from '../../types/panelMessage.types.js';

/** Un saliente guardado: su wamid, su estatus (`null` si es de antes y no tiene) y su error de Meta. */
export type StoredOutgoingFixture = {
  messageId: string;
  status: MessageDeliveryStatus | null;
  deliveryError: MessageDeliveryError | null;
};

/** El filtro de `updateMessageStatusByWamid`: el wamid y los estatus que el que llegó puede reemplazar. */
export type MessageStatusFilterFixture = {
  messageId: string;
  status: { $in: readonly (MessageDeliveryStatus | null)[] };
};

/** El `$set` del estatus que llegó y su error (o `null`). */
export type MessageStatusUpdateFixture = {
  $set: Pick<StoredOutgoingFixture, 'status' | 'deliveryError'>;
};

/** Entrada de `givenOutgoing`: el saliente a sembrar (sin error si no se da). */
export type GivenOutgoingInput = {
  messageId: string;
  status: MessageDeliveryStatus | null;
  deliveryError?: MessageDeliveryError | null;
};

/** Entrada de `storedOutgoing`: el wamid. */
export type StoredOutgoingInput = {
  messageId: string;
};
