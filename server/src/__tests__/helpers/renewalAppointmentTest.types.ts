// Types de los tests del estado de la cita de renovación (spec-55 E3a): la BD falsa de citas y del perfil. Solo types
// (CLAUDE.md §2).
import type { RenewalAppointmentLean, RenewalAppointmentStatus } from '../../types/renovacion.types.js';

/** Una cita guardada en la BD falsa, tal como la lee `.lean()`. */
export type FakeAppointmentRow = RenewalAppointmentLean;

/** Filtro con que el service escribe la cita: su id y, al revertir, el estado y la marca que dejó. */
export type FakeAppointmentFilter = {
  _id: unknown;
  status?: RenewalAppointmentStatus;
  renewalApplied?: boolean;
};

/** Escritura de la cita: `$set` de estado y marca. */
export type FakeAppointmentUpdate = {
  $set: Pick<RenewalAppointmentLean, 'status'> & { renewalApplied: boolean };
};

/** Entrada de `givenAppointment`: la cita (lo que falte, con los datos de prueba). */
export type GivenAppointmentInput = {
  appointment: Partial<RenewalAppointmentLean>;
};

/** Entrada de `changeTo`: la cita y el estado al que la mueve el panel. */
export type ChangeToInput = {
  id: string;
  status: RenewalAppointmentStatus;
};

/** El pago de la Cartera del crédito de la cita en la BD falsa: si existe y cuándo se liquidó (`null` = sin liquidar). */
export type FakeSettledPayment = {
  hasPayment: boolean;
  value: Date | null;
};

/** Entrada de `upsertOf` (clienteCredito.csvInsertOnly.test.ts): el `update` esperado de la operación del perfil. */
export type ProfileUpsertOfInput = {
  update: object;
};

/** Un perfil del piloto en la BD falsa (spec-55 E3a R1): su teléfono en formato interno (52 + 10) y si está activo. */
export type FakePilotoProfile = {
  waId: string;
  activo: boolean;
};

/** Filtro con que el service busca el perfil: el teléfono y, al entrar a "Renovado", `activo: true`. */
export type FakePilotoProfileFilter = {
  waId?: string;
  activo?: boolean;
};

/** Un valor del filtro de citas: igualdad o `$in` (como Mongo). */
export type FakeAppointmentFieldFilter<T> = T | { $in: readonly T[] };

/** Filtro con que se leen y escriben las citas en la BD falsa (spec-55 E3c): id, teléfono, estado y día. */
export type FakeAppointmentQuery = {
  _id?: unknown;
  waId?: FakeAppointmentFieldFilter<string>;
  status?: FakeAppointmentFieldFilter<string>;
  fechaCita?: string | null;
};

/** Escritura de una cita: `$set` de los campos que cambian. */
export type FakeAppointmentSet = {
  $set: Partial<FakeAppointmentRow>;
};

/** Opciones de `findOneAndUpdate`: qué versión devuelve (por defecto, la de antes, como Mongoose). */
export type FakeAppointmentUpdateOptions = {
  returnDocument?: 'before' | 'after';
  upsert?: boolean;
};

/** Entrada de `reschedule` (renewalAppointmentReschedule.flow.test.ts): la cita, el día nuevo y, si se quiere, la hora. */
export type RescheduleCaseInput = {
  id: string;
  day: string;
};

/** Entrada de `quote` (renewalQuote.routes.test.ts): la query de la cotización, la cita (si no, la de siempre) y el token. */
export type QuoteQueryInput = {
  query: string;
  id?: string;
  authorization?: string | null;
};
