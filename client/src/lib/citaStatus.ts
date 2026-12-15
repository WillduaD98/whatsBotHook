// Estados de una cita de renovación en el panel: fuente única de los valores (mismos que el servidor), de su texto, de
// las opciones del filtro y del selector "Estado" de cada cita (spec-55 E3a), y cuáles siguen abiertas (spec-55 E3c).
// Sin dependencias en ejecución (solo un import de types), para que lo usen el schema y lib/pilotoPanel.ts sin ciclos.
import type { CitaStatusInput, RenovacionCitaStatus } from '../types/piloto.types';

/**
 * Estados de una cita (mismos que el servidor, `RENEWAL_APPOINTMENT_STATUS`). Los dos primeros los pone el bot; los
 * demás, una persona en esta pantalla (spec-55 E3a; "cita_confirmada", E3c).
 */
export const RENOVACION_CITA_STATUS = [
  'pendiente_confirmacion',
  'pendiente_fecha',
  'cita_confirmada',
  'por_confirmar_renovacion',
  'renovado',
  'no_renovo'
] as const;

/** Citas cerradas ("Renovado" y "No renovó"): ya no se les puede cambiar la fecha (spec-55 E3c). */
const CLOSED_CITA_STATUSES: readonly RenovacionCitaStatus[] = ['renovado', 'no_renovo'];

/** Si a la cita aún se le puede cambiar la fecha ("Reagendar"): todas menos las cerradas. */
export function isCitaOpen(input: CitaStatusInput): boolean {
  return !CLOSED_CITA_STATUSES.includes(input.status);
}

/** Texto de cada estado en el filtro y en la tabla (los de spec-55 E3a y E3c, aprobados por WD). */
const CITA_STATUS_LABELS: Readonly<Record<RenovacionCitaStatus, string>> = {
  pendiente_confirmacion: 'Por confirmar (mañana)',
  pendiente_fecha: 'Pidió otro día',
  cita_confirmada: 'Cita confirmada',
  por_confirmar_renovacion: 'Por confirmar renovación',
  renovado: 'Renovado',
  no_renovo: 'No renovó'
};

/** Opciones del selector "Estado" de cada cita: todos los estados, sin "Todas". */
export const CITA_STATUS_CHOICES = RENOVACION_CITA_STATUS.map((value) => ({ value, label: CITA_STATUS_LABELS[value] }));

/** Opciones del filtro de citas, en su orden: cada estado y al final "Todas" (""). */
export const CITA_STATUS_OPTIONS = [...CITA_STATUS_CHOICES, { value: '', label: 'Todas' } as const];
