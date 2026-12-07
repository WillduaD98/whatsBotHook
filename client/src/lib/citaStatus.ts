// Estados de una cita de renovación en el panel: fuente única de los valores (mismos que el servidor), de su texto y
// de las opciones del filtro. Sin dependencias en ejecución (solo un import de types), para que lo usen el schema y
// lib/pilotoPanel.ts sin ciclos.
import type { RenovacionCitaStatus } from '../types/piloto.types';

/** Estados de una cita (mismos que el servidor, `RENOVACION_CITA_STATUS`). */
export const RENOVACION_CITA_STATUS = ['pendiente_confirmacion', 'pendiente_fecha'] as const;

/** Texto de cada estado en el filtro y en la tabla. */
const CITA_STATUS_LABELS: Readonly<Record<RenovacionCitaStatus, string>> = {
  pendiente_confirmacion: 'Por confirmar (mañana)',
  pendiente_fecha: 'Pidió otro día'
};

/** Opciones del filtro de citas, en su orden: cada estado y al final "Todas" (""). */
export const CITA_STATUS_OPTIONS = [
  ...RENOVACION_CITA_STATUS.map((value) => ({ value, label: CITA_STATUS_LABELS[value] })),
  { value: '', label: 'Todas' } as const
];
