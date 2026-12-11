// Types del monto autorizado y la frecuencia al pasar a Crédito colocado (spec-46): lo que manda el servidor en la
// ficha (de sus schemas de Zod), lo que se va capturando en "Mover a…" y las entradas y props de sus piezas. Van
// aparte de funnel.types.ts (legado de más de 300 líneas). Solo types (§25).
import type { z } from 'zod';
import type { funnelPlacedSchema, placedFrequencySchema } from '../schemas/funnel.schema';
import type { FunnelMoveChoice } from './funnel.types';

/** Frecuencia de pago: `SEMANAL` o `DIARIO`. */
export type PlacedFrequency = z.output<typeof placedFrequencySchema>;

/** El monto autorizado y la frecuencia como salen en la ficha. */
export type FunnelPlacedDto = z.output<typeof funnelPlacedSchema>;

/**
 * Lo que se va capturando en "Mover a…" a Crédito colocado: el monto como se escribe (texto del input) y la
 * frecuencia elegida (`null` mientras no se elige). Siempre empieza vacío.
 */
export type FunnelPlacedDraft = {
  amount: string;
  frequency: PlacedFrequency | null;
};

/** Entrada de `placedAmountOf`: el monto como se escribió. */
export type PlacedAmountTextInput = {
  amount: string;
};

/** Entrada de `placedFrequencyOf`: el valor del selector tal como lo da el `<select>`. */
export type PlacedFrequencyTextInput = {
  value: string;
};

/** Entrada de `placedBodyOf` y `isPlacedReady`: lo elegido en "Mover a…" y lo capturado. */
export type FunnelPlacedChoiceInput = {
  choice: FunnelMoveChoice;
  placed: FunnelPlacedDraft;
};

/** Lo que agrega el body de "Mover a…" a Crédito colocado (vacío con otra etapa). */
export type FunnelPlacedBody = {
  placedAmount?: number;
  placedFrequency?: PlacedFrequency;
};

/** Entrada de `placedLine`: lo capturado al colocar, como salió en la ficha. */
export type FunnelPlacedLineInput = {
  placed: FunnelPlacedDto;
};

/** Props de los campos "Monto autorizado" y "Frecuencia" del diálogo: lo capturado y cómo cambiarlo. */
export type FunnelPlacedFieldsProps = {
  placed: FunnelPlacedDraft;
  setPlaced: (input: FunnelPlacedDraft) => void;
};
