// Types de los tests del script que destraba las citas atoradas (spec-45b). Solo types (§2).
import type { FunnelStage } from '../../types/funnel.types.js';
import type { ProspectOutcome, ProspectStep } from '../../types/prospect.types.js';

/** Una tarjeta del embudo en la BD falsa del script: su teléfono como se guardó y su etapa. */
export type StuckVisitLeadDoc = {
  waId: string;
  stage: FunnelStage;
};

/** Una solicitud en la BD falsa del script, con lo que la escritura de spec-45 mira y quita. */
export type StuckVisitProspectDoc = {
  waId: string;
  step: ProspectStep;
  outcome: ProspectOutcome;
  visitDate?: string;
  confirmedBy?: string;
  confirmedAt?: Date;
};

/** La BD falsa del script: tarjetas y solicitudes. */
export type StuckVisitsDb = {
  leads: StuckVisitLeadDoc[];
  prospects: StuckVisitProspectDoc[];
};

/** Cómo se corre el script en el caso: en seco o con `--apply`. */
export type StuckVisitsRunInput = {
  apply: boolean;
};

/** El filtro con que el script y la escritura de spec-45 buscan una solicitud (teléfono exacto o lista, paso y desenlace). */
export type StuckVisitsProspectFilter = {
  waId: string | { $in: string[] };
  step: string;
  outcome: string;
};

/** El filtro con que el script busca las tarjetas por etapa. */
export type StuckVisitsLeadFilter = {
  stage: string;
};

/** La escritura de spec-45 que quita la cita (lo que pone; lo que quita lo borra la BD falsa). */
export type StuckVisitsUndoUpdate = {
  $set: Partial<StuckVisitProspectDoc>;
};

/** Una tarjeta y su solicitud guardadas para el caso. */
export type StuckVisitsGivenInput = {
  lead: StuckVisitLeadDoc;
  prospect: StuckVisitProspectDoc;
};
