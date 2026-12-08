// Types del nombre con el que el panel muestra a una persona (spec-16): solo el del CSV de créditos o su teléfono, y
// las entradas de sus textos (teléfono y número de crédito). Solo types (§2, §25).

/**
 * Entrada de `contactName` y `contactPhoneHint`: el nombre del CSV de créditos (la única fuente de nombre, WD
 * 2026-12-08; `null` si no tiene) y su teléfono, que se muestra si no hay nombre.
 */
export type ContactNameInput = {
  creditName: string | null;
  waId: string;
};

/** Entrada de `contactPhone`: el teléfono tal como lo manda el servidor (52 + 10 dígitos). */
export type ContactPhoneInput = {
  waId: string;
};

/** Entrada de `creditNumberLabel`: el número de crédito tal como lo manda el servidor. */
export type CreditNumberLabelInput = {
  creditNumber: string;
};
