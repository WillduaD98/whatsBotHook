// Formato de pesos mexicanos del panel, en un solo lugar (spec-46, §6): con centavos ("$1,250.00", el Piloto, la
// Cartera y el resto, por `formatPesos` de lib/pilotoPanel.ts) o sin ellos ("$15,000", el monto autorizado de la
// ficha del embudo).
import type { PesosFormatInput } from '../types/money.types';

/** Pesos con centavos ("$1,250.00"). */
const PESOS_WITH_CENTS = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

/** Pesos sin centavos ("$15,000"). */
const PESOS_WITHOUT_CENTS = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
});

/** El monto en pesos, con o sin centavos. */
export function pesosText(input: PesosFormatInput): string {
  return (input.withCents ? PESOS_WITH_CENTS : PESOS_WITHOUT_CENTS).format(input.amount);
}
