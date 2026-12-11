// Types de los tests de los recordatorios a prospectos atorados (spec-53). Solo types (§2).
import type { Types } from 'mongoose';
import type { ProspectReminderKind, ProspectReminderStep } from '../../types/prospectReminder.types.js';

/** Entrada de `simulateSweeps`: el último mensaje del cliente (el reloj). */
export type SweepSimulationInput = {
  anchor: Date;
};

/** Un recordatorio que salió en la simulación: cuál y a qué hora. */
export type SimulatedSend = {
  kind: ProspectReminderKind;
  at: Date;
};

/** Entrada de `mexicoMinuteOf`: el momento cuya hora de México se lee (minutos desde la medianoche). */
export type MexicoMinuteInput = {
  moment: Date;
};

/** Entrada de `followsTheRules`: el último mensaje y lo que salió en la simulación. */
export type SimulatedSendsInput = {
  anchor: Date;
  sends: SimulatedSend[];
};

/** Prospecto guardado en la BD falsa del barrido (prospectReminderSweep.service.test.ts): lo que lee y reclama. */
export type FakeReminderProspect = {
  _id: Types.ObjectId;
  waId: string;
  step: ProspectReminderStep;
  outcome: string;
  lastInboundAt: Date | null;
  lastInboundPhoneNumberId: string | null;
  firstReminderFor: Date | null;
  firstReminderSentAt: Date | null;
  lastReminderFor: Date | null;
};

/** Filtro del reclamo (`Prospect.updateOne`): el mismo reloj y que ese recordatorio no haya salido. */
export type FakeReminderClaimFilter = {
  _id: Types.ObjectId;
  lastInboundAt: Date;
  lastReminderFor: { $ne: Date };
  firstReminderFor?: { $ne: Date };
};

/** Escritura del reclamo: las marcas del recordatorio. */
export type FakeReminderClaimUpdate = {
  $set: Partial<Pick<FakeReminderProspect, 'firstReminderFor' | 'firstReminderSentAt' | 'lastReminderFor'>>;
};

/** Entrada de `givenProspect`: lo que cambia respecto al prospecto atorado de base. */
export type GivenReminderProspectInput = {
  overrides: Partial<FakeReminderProspect>;
};
