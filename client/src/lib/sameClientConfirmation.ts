// Sección "Para confirmar" de la vista previa del CSV de créditos (spec-60): los textos aprobados por WD de cada fila
// cuyo NumeroCredito ya existe sin NumeroCliente, las casillas marcadas y el campo `confirmaciones` que manda "Aplicar".
// Un WhatsApp que falta (`null`) o un nombre vacío no se muestran: se quita esa parte, sin texto nuevo (spec-60, A).
import { CLIENT_NUMBER_LABEL, CREDIT_NUMBER_LABEL, contactPhone } from './contactName';
import type {
  ConfirmationsFieldInput,
  ContactLineInput,
  SameClientCandidateInput,
  SameClientCountInput,
  ToggledRowsInput
} from '../types/credit.types';

/** Separador entre las partes de una línea, como en el resto de los resúmenes del panel. */
const PART_SEPARATOR = ' · ';

/** Título de la sección: "Para confirmar ({N})". */
export function sameClientTitle(input: SameClientCountInput): string {
  return `Para confirmar (${input.count})`;
}

/** Primera línea de la fila: "Fila {n}: el NumeroCredito {número} ya existe en el sistema." */
export function sameClientHeading(input: SameClientCandidateInput): string {
  const { fila, numeroCredito } = input.candidate;
  return `Fila ${fila}: el ${CREDIT_NUMBER_LABEL} ${numeroCredito} ya existe en el sistema.`;
}

/** Las partes "{nombre}" y "WhatsApp {teléfono}" que sí hay (el nombre vacío o el WhatsApp `null` se quitan). */
function contactParts(input: ContactLineInput): string[] {
  const parts = input.nombre ? [input.nombre] : [];
  return input.waId === null ? parts : [...parts, `WhatsApp ${contactPhone({ waId: input.waId })}`];
}

/** Segunda línea: "Guardado: {nombre} · WhatsApp {teléfono}", lo que ya está en el sistema. */
export function sameClientStoredLine(input: SameClientCandidateInput): string {
  const { nombreGuardado, waIdGuardado } = input.candidate;
  return `Guardado: ${contactParts({ nombre: nombreGuardado, waId: waIdGuardado }).join(PART_SEPARATOR)}`;
}

/** Tercera línea: "En el CSV: {nombre} · WhatsApp {teléfono} · NumeroCliente {número}". */
export function sameClientCsvLine(input: SameClientCandidateInput): string {
  const { nombreCsv, waIdCsv, numeroCliente } = input.candidate;
  const parts = [...contactParts({ nombre: nombreCsv, waId: waIdCsv }), `${CLIENT_NUMBER_LABEL} ${numeroCliente}`];
  return `En el CSV: ${parts.join(PART_SEPARATOR)}`;
}

/** La pista del WhatsApp: solo informa, no decide (si falta cualquiera de los dos, no coincide). */
export function sameClientWhatsappHint(input: SameClientCandidateInput): string {
  return input.candidate.whatsappCoincide ? '✓ El WhatsApp coincide' : '⚠ El WhatsApp no coincide';
}

/** Texto de la casilla de la fila. */
export function sameClientCheckboxLabel(input: SameClientCandidateInput): string {
  const { numeroCliente, numeroCredito } = input.candidate;
  return `Sí, es el mismo cliente: asignarle el ${CLIENT_NUMBER_LABEL} ${numeroCliente} y conservar su ${CREDIT_NUMBER_LABEL} ${numeroCredito}`;
}

/** Las filas marcadas después de marcar o desmarcar una (un conjunto nuevo, para que React vea el cambio). */
export function toggledRows(input: ToggledRowsInput): ReadonlySet<number> {
  const next = new Set(input.selected);
  if (next.has(input.fila)) next.delete(input.fila);
  else next.add(input.fila);
  return next;
}

/**
 * El campo `confirmaciones` de "Aplicar": JSON con `{ fila, numeroCliente, numeroCredito }` de cada fila marcada, con
 * la fila real y los números tal como los mandó el servidor (él vuelve a revisar cada una).
 */
export function confirmationsFieldOf(input: ConfirmationsFieldInput): string {
  const marked = input.candidates.filter((candidate) => input.selected.has(candidate.fila));
  return JSON.stringify(marked.map(({ fila, numeroCliente, numeroCredito }) => ({ fila, numeroCliente, numeroCredito })));
}
