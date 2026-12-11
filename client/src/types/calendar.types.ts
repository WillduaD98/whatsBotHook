// Types de "Días inhábiles" de la Cartera (spec-50 E1): la lista de un año que manda el servidor (sale de su schema),
// las llamadas para leerla, agregar y quitar un día, el estado de la ventana y las props de sus piezas. Solo types.
import type { z } from 'zod';
import type { nonWorkingDaySchema, nonWorkingDaySourceSchema, nonWorkingDaysSchema } from '../schemas/calendar.schema';
import type { AdminPanelProps, ApiOutcome, ApiRejection } from './api.types';

/** De dónde sale un día inhábil: festivo de ley, bancario o agregado a mano. */
export type NonWorkingDaySource = z.output<typeof nonWorkingDaySourceSchema>;

/** Un día inhábil de la lista. */
export type NonWorkingDayDto = z.output<typeof nonWorkingDaySchema>;

/** La lista de un año con el día de hoy. */
export type NonWorkingDaysDto = z.output<typeof nonWorkingDaysSchema>;

/** Entrada de la lectura de la lista: la sesión y el año (`null` → el de hoy, lo decide el servidor). */
export type NonWorkingDaysRequestInput = Pick<AdminPanelProps, 'authToken'> & {
  year: number | null;
};

/** Entrada de agregar o quitar un día: la sesión y el día "YYYY-MM-DD". */
export type NonWorkingDayChangeRequestInput = Pick<AdminPanelProps, 'authToken'> & {
  day: string;
};

/** Respuesta de agregar o quitar un día: la lista ya cambiada, la sesión vencida o el texto del rechazo (400). */
export type NonWorkingDayChangeOutcome = ApiOutcome<NonWorkingDaysDto> | ApiRejection;

/** Qué pide el operador sobre un día. */
export type NonWorkingDayChange = {
  action: 'ADD' | 'REMOVE';
  day: string;
};

/** Entrada para moverse de año en la ventana: uno antes (-1) o uno después (1). */
export type NonWorkingDaysYearShiftInput = {
  step: -1 | 1;
};

/** Entrada de la etiqueta de un día de la lista. */
export type NonWorkingDayLabelInput = {
  item: NonWorkingDayDto;
};

/**
 * Estado de la ventana "Días inhábiles": si está abierta, la lista del año, su error de carga, el envío de un cambio
 * (mandando y su error) y las acciones.
 */
export type NonWorkingDaysState = {
  open: boolean;
  data: NonWorkingDaysDto | null;
  loadError: string | null;
  saving: boolean;
  error: string | null;
  show: () => void;
  close: () => void;
  shiftYear: (input: NonWorkingDaysYearShiftInput) => void;
  change: (input: NonWorkingDayChange) => Promise<void>;
};

/** Props de las piezas de la ventana: su estado. */
export type NonWorkingDaysProps = {
  calendar: NonWorkingDaysState;
};

/** Props de un renglón de la lista: el día, hoy (antes de hoy no se quita) y el estado de la ventana. */
export type NonWorkingDayRowProps = NonWorkingDaysProps & {
  item: NonWorkingDayDto;
  today: string;
};
