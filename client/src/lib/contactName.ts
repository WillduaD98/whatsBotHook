// Cómo se nombra a una persona en todo el panel (spec-16, corrección de WD 2026-12-08: "gana el CSV, esa es la fuente
// de verdad"): el nombre del CSV de créditos o, si no hay, su teléfono; cuándo va el teléfono en chico bajo el nombre y
// el texto de su número de crédito y de su número de cliente (spec-56 E1c). El texto sale como texto de React, nunca como HTML (§24).
import type { ClientNumberLabelInput, ContactNameInput, ContactPhoneInput, CreditNumberLabelInput } from '../types/contact.types';

/** El teléfono como se muestra: "+52…" (el número sale tal cual, sin otro formato). */
export function contactPhone(input: ContactPhoneInput): string {
  return `+${input.waId}`;
}

/**
 * Nombre de la persona en el panel: el del CSV de créditos; si no hay, su teléfono. Lo que la persona dijo llamarse no
 * es nombre (WD: "no sabemos si realmente es 'ana'").
 */
export function contactName(input: ContactNameInput): string {
  return input.creditName ?? contactPhone(input);
}

/**
 * El teléfono que va en chico debajo del nombre: solo si arriba va el nombre del CSV (si no, el título ya es el
 * teléfono y no se repite). `null` = no se muestra.
 */
export function contactPhoneHint(input: ContactNameInput): string | null {
  return input.creditName !== null ? contactPhone(input) : null;
}

/** Cómo se nombra el número de crédito en TODO el panel (spec-56; aprobado por WD 2026-12-15). */
export const CREDIT_NUMBER_LABEL = 'NumeroCredito';

/** Cómo se nombra el número de cliente en TODO el panel (spec-56; aprobado por WD 2026-12-15). */
export const CLIENT_NUMBER_LABEL = 'NumeroCliente';

/** "NumeroCredito NNNNNN": el número sale tal como lo guarda el catálogo, sin formato inventado. */
export function creditNumberLabel(input: CreditNumberLabelInput): string {
  return `${CREDIT_NUMBER_LABEL} ${input.creditNumber}`;
}

/** Lo que se muestra en una celda sin número de cliente (igual que otros campos vacíos del panel). */
const NO_CLIENT_NUMBER = '—';

/**
 * "NumeroCliente NNNN" junto al nombre (Cartera) o al número de crédito (chat); `null` si todavía no tiene: entonces
 * no se muestra nada.
 */
export function clientNumberLabel(input: ClientNumberLabelInput): string | null {
  return input.clientNumber ? `${CLIENT_NUMBER_LABEL} ${input.clientNumber}` : null;
}

/** El número de cliente en su columna de Créditos; "—" si todavía no tiene. */
export function clientNumberCell(input: ClientNumberLabelInput): string {
  return input.clientNumber ?? NO_CLIENT_NUMBER;
}
