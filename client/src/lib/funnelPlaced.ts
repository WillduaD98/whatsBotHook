// Monto autorizado y frecuencia al pasar a Crédito colocado (spec-46, textos de WD): cuándo los pide "Mover a…",
// leer el monto escrito (entero, mayor que 0, hasta `PLACED_AMOUNT_MAX`), lo que agrega al body y la línea de la
// ficha ("Autorizado: $15,000 · Semanal"). Sin regex: el monto se lee con `readAmountText` de la Cartera (§6).
import type { FunnelMoveChoiceInput } from '../types/funnel.types';
import type {
  FunnelPlacedBody,
  FunnelPlacedChoiceInput,
  FunnelPlacedDraft,
  FunnelPlacedLineInput,
  PlacedAmountTextInput,
  PlacedFrequency,
  PlacedFrequencyTextInput
} from '../types/funnelPlaced.types';
import { FUNNEL_PLACED_STAGE } from './funnelLabels';
import { PLACED_AMOUNT_MAX } from './limits';
import { pesosText } from './money';
import { readAmountText } from './portfolio';

/** Etiqueta del campo del monto. */
export const PLACED_AMOUNT_LABEL = 'Monto autorizado';

/** Etiqueta del selector de la frecuencia. */
export const PLACED_FREQUENCY_LABEL = 'Frecuencia';

/** Texto de cada frecuencia, en el orden del selector. */
export const PLACED_FREQUENCY_OPTIONS: readonly { value: PlacedFrequency; label: string }[] = [
  { value: 'SEMANAL', label: 'Semanal' },
  { value: 'DIARIO', label: 'Diario' }
];

/** Los dos datos sin capturar: así abre siempre el diálogo (sin precarga, spec-46). */
export const EMPTY_PLACED_DRAFT: FunnelPlacedDraft = { amount: '', frequency: null };

/** Lo elegido es Crédito colocado: el diálogo pide el monto y la frecuencia. */
export function asksPlacedData(input: FunnelMoveChoiceInput): boolean {
  return input.choice.to === FUNNEL_PLACED_STAGE;
}

/** El monto escrito como número de pesos, si es entero, mayor que 0 y no pasa del tope; si no, `null`. */
export function placedAmountOf(input: PlacedAmountTextInput): number | null {
  const amount = readAmountText({ text: input.amount });
  return Number.isInteger(amount) && amount > 0 && amount <= PLACED_AMOUNT_MAX ? amount : null;
}

/** La frecuencia del valor del selector, si es una de las opciones; si no (la opción vacía), `null`. */
export function placedFrequencyOf(input: PlacedFrequencyTextInput): PlacedFrequency | null {
  return PLACED_FREQUENCY_OPTIONS.find((option) => option.value === input.value)?.value ?? null;
}

/** Ya se puede mandar: no es Crédito colocado, o el monto es válido y se eligió la frecuencia. */
export function isPlacedReady(input: FunnelPlacedChoiceInput): boolean {
  if (!asksPlacedData(input)) return true;
  return placedAmountOf(input.placed) !== null && input.placed.frequency !== null;
}

/** Lo que agrega al body de "Mover a…": el monto y la frecuencia solo con Crédito colocado y los dos listos. */
export function placedBodyOf(input: FunnelPlacedChoiceInput): FunnelPlacedBody {
  const placedAmount = placedAmountOf(input.placed);
  const placedFrequency = input.placed.frequency;
  if (!asksPlacedData(input) || placedAmount === null || placedFrequency === null) return {};
  return { placedAmount, placedFrequency };
}

/** La línea de la ficha: "Autorizado: $15,000 · Semanal" (sin centavos). */
export function placedLine(input: FunnelPlacedLineInput): string {
  const { amount, frequency } = input.placed;
  const frequencyLabel = PLACED_FREQUENCY_OPTIONS.find((option) => option.value === frequency)?.label ?? '';
  return `Autorizado: ${pesosText({ amount, withCents: false })} · ${frequencyLabel}`;
}
