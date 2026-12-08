// Cómo se nombra a una persona en todo el panel (spec-16, corrección de WD 2026-12-08: "gana el CSV, esa es la fuente
// de verdad"): el nombre del CSV de créditos o, si no hay, su teléfono; cuándo va el teléfono en chico bajo el nombre y
// el texto de su número de crédito. El texto sale como texto de React, nunca como HTML (§24).
import type { ContactNameInput, ContactPhoneInput, CreditNumberLabelInput } from '../types/contact.types';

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

/** "crédito NNNNNN": el número sale tal como lo guarda el catálogo, sin formato inventado. */
export function creditNumberLabel(input: CreditNumberLabelInput): string {
  return `crédito ${input.creditNumber}`;
}
