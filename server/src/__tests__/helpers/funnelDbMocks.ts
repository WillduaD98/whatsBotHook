// BD falsa del embudo de crédito (spec-14 A1): los modelos FunnelLead (la etapa de cada persona), FunnelStageChange
// (el historial) y AdReferral (el clic del anuncio). La comparten los proyectos vitest cuyo código toca el embudo
// (escalera, prospectos, panelProspectos y embudo); los `vi.mock` están en el setup de cada proyecto. Este archivo NO
// importa código de la app: el setup lo carga dentro de `vi.hoisted` y los tests lo importan, así todos usan la misma
// instancia de cada `vi.fn`.
import { Types } from 'mongoose';
import { vi } from 'vitest';
import type { FunnelLeadLean } from '../../types/funnel.types.js';
import type { AggregateStageFixture, FunnelCountRowFixture, FunnelLeadFindFilterFixture, LeadsAtStageInput, PipelineShapeInput } from './funnelTest.types.js';
import type { FakeInboundClockFilter, FakeInboundClockUpdate, FakeInboundProspect } from './incomingMessage.types.js';

/** El aggregate termina en `$count` (los conteos; las columnas terminan en `$project`). */
function isCountPipeline(input: PipelineShapeInput): boolean {
  const last = input.pipeline[input.pipeline.length - 1] ?? {};
  return '$count' in last;
}

/** Las personas que responde `leadsLean`, solo las de la etapa del filtro si trae una (como el `find` de Mongo). */
async function leadsAtStage(input: LeadsAtStageInput): Promise<FunnelLeadLean[]> {
  const leads: FunnelLeadLean[] = await funnelDb.leadsLean();
  const { stage } = input.filter;
  return stage === undefined ? leads : leads.filter((lead) => lead.stage === stage);
}

/** Un `vi.fn` por lectura/escritura de Mongo; cada consulta encadenada termina en su propio `lean`. */
export const funnelDb = {
  leadExists: vi.fn(),
  leadUpdateOne: vi.fn(),
  leadFoundLean: vi.fn(),
  leadByIdLean: vi.fn(),
  leadsLean: vi.fn(),
  leadAggregate: vi.fn(),
  // spec-36: el conteo de "N por confirmar" de las etapas (aggregate sobre FunnelLead que termina en `$count`).
  leadAwaitingCountAggregate: vi.fn((_pipeline: AggregateStageFixture[]) => Promise.resolve<FunnelCountRowFixture[]>([])),
  leadCountDocuments: vi.fn(),
  historyCreate: vi.fn(),
  historyLean: vi.fn(),
  historyLimit: vi.fn((_max: number) => ({ lean: funnelDb.historyLean })),
  historySort: vi.fn((_order: object) => ({ limit: funnelDb.historyLimit })),
  historyFind: vi.fn((_filter: object) => ({ sort: funnelDb.historySort })),
  leadFindOne: vi.fn((_filter: object) => ({ lean: funnelDb.leadFoundLean })),
  leadFindById: vi.fn((_id: string) => ({ lean: funnelDb.leadByIdLean })),
  // spec-36: la pestaña de atención busca, además, quién de sus teléfonos está en Perdido (`stage` en el filtro).
  leadFind: vi.fn((filter: FunnelLeadFindFilterFixture, _projection?: object) => ({ lean: () => leadsAtStage({ filter }) })),
  referralUpdateOne: vi.fn(),
  // spec-14 H1: el prospecto (si ya lo fue) de quien escribe sin estar en el embudo. Solo lo aísla la escalera.
  prospectSourceLean: vi.fn(),
  prospectFindOne: vi.fn((_filter: object, _projection: object) => ({ lean: funnelDb.prospectSourceLean })),
  prospectClaimUpdateOne: vi.fn((_filter: object, _update: object) => Promise.resolve({ acknowledged: true, matchedCount: 1, modifiedCount: 1 })),
  // spec-53: cada mensaje entrante mueve el reloj de recordatorios del prospecto (`findOneAndUpdate` con el documento
  // de antes). Por defecto quien escribe no es prospecto (null), como en la app.
  prospectInboundLean: vi.fn((): Promise<FakeInboundProspect | null> => Promise.resolve(null)),
  prospectInboundFindOneAndUpdate: vi.fn((_filter: FakeInboundClockFilter, _update: FakeInboundClockUpdate, _options?: object) => ({
    lean: () => funnelDb.prospectInboundLean()
  }))
};

/** Módulo falso de models/FunnelLead.ts. */
export const fakeFunnelLeadModule = {
  FunnelLead: {
    exists: funnelDb.leadExists,
    updateOne: funnelDb.leadUpdateOne,
    findOne: funnelDb.leadFindOne,
    findById: funnelDb.leadFindById,
    find: funnelDb.leadFind,
    // spec-36: el conteo "Por confirmar" (termina en `$count`) va a su propio fake; las columnas, a `leadAggregate`.
    aggregate: (pipeline: AggregateStageFixture[]) =>
      isCountPipeline({ pipeline }) ? funnelDb.leadAwaitingCountAggregate(pipeline) : funnelDb.leadAggregate(pipeline),
    countDocuments: funnelDb.leadCountDocuments,
    // El tablero lee el nombre real de la colección para el $lookup de los clientes cargados (spec-14 A2a).
    collection: { name: 'funnelleads' }
  }
};

/** Módulo falso de models/FunnelStageChange.ts. */
export const fakeFunnelStageChangeModule = { FunnelStageChange: { create: funnelDb.historyCreate, find: funnelDb.historyFind } };

/** Módulo falso de models/Prospect.ts para la escalera: solo la búsqueda del prospecto de quien entra al embudo. */
/** spec-43: además, el reclamo del texto de cierre de un prospecto cerrado por el bot (`updateOne` condicional). */
/** spec-53: y el reloj de recordatorios que mueve cada mensaje entrante (`findOneAndUpdate`). */
export const fakeProspectSourceModule = {
  Prospect: { findOne: funnelDb.prospectFindOne, updateOne: funnelDb.prospectClaimUpdateOne, findOneAndUpdate: funnelDb.prospectInboundFindOneAndUpdate }
};

/** Módulo falso de models/AdReferral.ts. */
export const fakeAdReferralModule = { AdReferral: { updateOne: funnelDb.referralUpdateOne } };

/**
 * Cada caso arranca como la primera vez que alguien le escribe al bot: nadie está en el embudo (`exists` y `findOne`
 * sin documento) ni fue prospecto, el upsert de NUEVO crea uno, el historial acepta escrituras y no hay clics de anuncio guardados.
 */
export function resetFunnelDb(): void {
  for (const fake of Object.values(funnelDb)) fake.mockReset();
  funnelDb.historyLimit.mockImplementation(() => ({ lean: funnelDb.historyLean }));
  funnelDb.historySort.mockImplementation(() => ({ limit: funnelDb.historyLimit }));
  funnelDb.historyFind.mockImplementation(() => ({ sort: funnelDb.historySort }));
  funnelDb.leadFindOne.mockImplementation(() => ({ lean: funnelDb.leadFoundLean }));
  funnelDb.leadFindById.mockImplementation(() => ({ lean: funnelDb.leadByIdLean }));
  funnelDb.leadFind.mockImplementation((filter: FunnelLeadFindFilterFixture) => ({ lean: () => leadsAtStage({ filter }) }));
  funnelDb.prospectFindOne.mockImplementation(() => ({ lean: funnelDb.prospectSourceLean }));
  funnelDb.prospectSourceLean.mockResolvedValue(null);
  funnelDb.prospectInboundFindOneAndUpdate.mockImplementation(() => ({ lean: () => funnelDb.prospectInboundLean() }));
  funnelDb.prospectInboundLean.mockResolvedValue(null);
  funnelDb.prospectClaimUpdateOne.mockImplementation(() => Promise.resolve({ acknowledged: true, matchedCount: 1, modifiedCount: 1 }));
  funnelDb.leadExists.mockResolvedValue(null);
  // Como Mongo: el upsert que crea devuelve el `_id` creado (spec-17: va al historial como `leadId` del evento a Meta).
  funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: new Types.ObjectId() });
  funnelDb.leadFoundLean.mockResolvedValue(null);
  funnelDb.leadByIdLean.mockResolvedValue(null);
  funnelDb.leadsLean.mockResolvedValue([]);
  funnelDb.leadAggregate.mockResolvedValue([]);
  funnelDb.leadAwaitingCountAggregate.mockResolvedValue([]);
  funnelDb.leadCountDocuments.mockResolvedValue(0);
  funnelDb.historyCreate.mockResolvedValue({});
  funnelDb.historyLean.mockResolvedValue([]);
  funnelDb.referralUpdateOne.mockResolvedValue({ acknowledged: true });
}
