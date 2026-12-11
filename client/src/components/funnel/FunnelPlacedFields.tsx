// Campos de "Mover a…" cuando lo elegido es Crédito colocado (spec-46, textos de WD): "Monto autorizado" (pesos
// enteros, de 1 hasta el tope) y "Frecuencia" ("Semanal" o "Diario"). Siempre empiezan vacíos; Confirmar espera a
// que los dos sean válidos.
import React from 'react';
import { PLACED_AMOUNT_MAX } from '../../lib/limits';
import {
  PLACED_AMOUNT_LABEL,
  PLACED_FREQUENCY_LABEL,
  PLACED_FREQUENCY_OPTIONS,
  placedFrequencyOf
} from '../../lib/funnelPlaced';
import type { FunnelPlacedFieldsProps } from '../../types/funnelPlaced.types';

/** Clase del input y del selector (la misma de los otros campos de los diálogos del embudo). */
const FIELD_CLASS =
  'tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-3 tw:font-sans tw:text-sm tw:text-inherit';

/** El monto y la frecuencia, cada uno con su etiqueta. */
export const FunnelPlacedFields: React.FC<FunnelPlacedFieldsProps> = ({ placed, setPlaced }) => (
  <div className="tw:flex tw:flex-col tw:gap-3">
    <label className="tw:flex tw:flex-col tw:gap-1.5 tw:text-sm">
      <span className="tw:text-muted">{PLACED_AMOUNT_LABEL}</span>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={PLACED_AMOUNT_MAX}
        step={1}
        className={FIELD_CLASS}
        value={placed.amount}
        onChange={(e) => setPlaced({ ...placed, amount: e.target.value })}
      />
    </label>
    <label className="tw:flex tw:flex-col tw:gap-1.5 tw:text-sm">
      <span className="tw:text-muted">{PLACED_FREQUENCY_LABEL}</span>
      <select
        className={FIELD_CLASS}
        value={placed.frequency ?? ''}
        onChange={(e) => {
          setPlaced({ ...placed, frequency: placedFrequencyOf({ value: e.target.value }) });
        }}
      >
        <option value="">Elige…</option>
        {PLACED_FREQUENCY_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  </div>
);
