// Types del nombre con el que el panel muestra a una persona (spec-16): solo el del CSV de créditos o su teléfono, y
// las entradas de sus textos (teléfono, número de crédito y número de cliente). Solo types (§2, §25). Los campos salen
// del type de la conversación que manda el servidor (su schema), sin repetirlos como `string` suelto.
import type { ConversationDto } from './conversation.types';

/**
 * Entrada de `contactName` y `contactPhoneHint`: el nombre del CSV de créditos (la única fuente de nombre, WD
 * 2026-12-08; `null` si no tiene) y su teléfono, que se muestra si no hay nombre.
 */
export type ContactNameInput = Pick<ConversationDto, 'creditName' | 'waId'>;

/** Entrada de `contactPhone`: el teléfono tal como lo manda el servidor (52 + 10 dígitos). */
export type ContactPhoneInput = Pick<ConversationDto, 'waId'>;

/**
 * Entrada de `clientNumberLabel` y `clientNumberCell` (spec-56 E1c): el número de cliente tal como lo manda el
 * servidor; `null` si ese crédito todavía no tiene.
 */
export type ClientNumberLabelInput = Pick<ConversationDto, 'clientNumber'>;

/** Entrada de `creditNumberLabel`: el número de crédito tal como lo manda el servidor (ya sin `null`). */
export type CreditNumberLabelInput = {
  creditNumber: NonNullable<ConversationDto['creditNumber']>;
};
