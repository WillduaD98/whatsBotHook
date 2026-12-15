// BD falsa de las citas de renovación (spec-55 E3c, `RenewalAppointment`) con la semántica de Mongo que usan
// renovacionCita.service y renewalAppointmentReschedule.service: filtros por igualdad o `$in` en `_id`, `waId`,
// `status` y `fechaCita` (`null` cuenta como "sin día", igual que un campo ausente), `findOne` que con `sort({ createdAt:
// -1 })` da la más reciente, `findOneAndUpdate` con `$set` que devuelve la de antes o la de después (`returnDocument`), y
// `findById`. Las fábricas se conectan a los `vi.fn` del arnés o a un `vi.mock` del archivo; cada caso arranca vacío.
// Este archivo NO importa código de la app.
import { Types } from 'mongoose';
import type {
  FakeAppointmentFieldFilter,
  FakeAppointmentQuery,
  FakeAppointmentRow,
  FakeAppointmentSet,
  FakeAppointmentUpdateOptions,
  GivenAppointmentInput
} from './renewalAppointmentTest.types.js';

/** Citas guardadas. */
export const appointmentRows: FakeAppointmentRow[] = [];

/** ¿El valor cumple el filtro de ese campo (igualdad o `$in`)? */
function fieldMatches<T>(value: T, filter: FakeAppointmentFieldFilter<T> | undefined): boolean {
  if (filter === undefined) return true;
  if (typeof filter === 'object' && filter !== null && '$in' in filter) return filter.$in.includes(value);
  return value === filter;
}

/** ¿La cita cumple el filtro? */
function matches(row: FakeAppointmentRow, filter: FakeAppointmentQuery): boolean {
  const idOk = filter._id === undefined || row._id.toString() === String(filter._id);
  const dayOk = filter.fechaCita === undefined || (row.fechaCita ?? null) === filter.fechaCita;
  return idOk && dayOk && fieldMatches(row.waId, filter.waId) && fieldMatches<string>(row.status, filter.status);
}

/** La cita más reciente (por `createdAt`) que cumple el filtro, la de la BD (no una copia). */
function newestMatch(filter: FakeAppointmentQuery): FakeAppointmentRow | undefined {
  return appointmentRows
    .filter((row) => matches(row, filter))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
}

/** `findOne(filtro)` / `.sort({ createdAt: -1 })`: copia de la más reciente que cumple, o `null`. */
export function findOneAppointment(filter: FakeAppointmentQuery): Promise<FakeAppointmentRow | null> {
  const row = newestMatch(filter);
  return Promise.resolve(row ? { ...row } : null);
}

/** `findById(id).lean()`. */
export function findAppointmentById(id: unknown): Promise<FakeAppointmentRow | null> {
  return findOneAppointment({ _id: id });
}

/** `findOneAndUpdate(filtro, { $set }, { returnDocument })`: la de antes (por defecto) o la de después; `null` si nada cumple. */
export function findOneAndUpdateAppointment(filter: FakeAppointmentQuery, update: FakeAppointmentSet, options?: FakeAppointmentUpdateOptions): Promise<FakeAppointmentRow | null> {
  const row = newestMatch(filter);
  if (!row) return Promise.resolve(null);
  const before = { ...row };
  Object.assign(row, update.$set);
  return Promise.resolve(options?.returnDocument === 'after' ? { ...row } : before);
}

/** Deja una cita guardada (por defecto, la del bot: $8,000 a 8 semanas, pendiente de confirmar para el 18/12/2026). */
export function givenAppointment(input: GivenAppointmentInput): FakeAppointmentRow {
  const row: FakeAppointmentRow = {
    _id: new Types.ObjectId(), waId: '525512345678', numeroCredito: '10483', monto: 8000, plazoSemanas: 8, tasaSemanal: 0.025,
    cuotaSemanal: 1200, fechaCita: '2026-12-18', status: 'pendiente_confirmacion', renewalApplied: false,
    createdAt: new Date('2026-12-14T18:00:00.000Z'), updatedAt: new Date('2026-12-14T18:00:00.000Z'), ...input.appointment
  };
  appointmentRows.push(row);
  return row;
}

/** Sin citas. */
export function resetAppointments(): void {
  appointmentRows.length = 0;
}
