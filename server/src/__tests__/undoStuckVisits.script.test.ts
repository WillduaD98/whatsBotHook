// El script que destraba las citas atoradas (spec-45b, scripts/undo-stuck-visits.ts), corrido de verdad: se importa
// como lo corre `npm run migrate:stuck-visits` (con y sin `--apply`), sin BD real: la conexión de Mongo se espía y
// FunnelLead/Prospect son una BD falsa de este archivo que aplica los filtros que manda el script. Esperados desde el
// spec ("Qué hace" y las precisiones del Revisor):
// - encuentra solo tarjetas en SOLICITUD_COMPLETA cuya solicitud está en DONE + CITA_CONFIRMADA, con el teléfono en
//   las dos formas (52/521);
// - en seco no escribe nada y solo cuenta; con --apply las deja POR_CONFIRMAR / AWAITING_VISIT sin día, quién ni
//   cuándo; correrlo dos veces → la segunda no encuentra nada;
// - sin mensajes ni eventos a Meta; el log sin teléfonos.
import mongoose from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loggedErrors, loggedInfoLines } from './helpers/loggedLines.js';
import type {
  StuckVisitProspectDoc,
  StuckVisitsDb,
  StuckVisitsGivenInput,
  StuckVisitsLeadFilter,
  StuckVisitsProspectFilter,
  StuckVisitsRunInput,
  StuckVisitsUndoUpdate
} from './helpers/stuckVisitsTest.types.js';

const fake = vi.hoisted(() => {
  const db: StuckVisitsDb = { leads: [], prospects: [] };
  /** ¿La solicitud cumple el filtro del script o de la escritura? (teléfono exacto o en la lista, paso y desenlace). */
  const matches = (doc: StuckVisitProspectDoc, filter: StuckVisitsProspectFilter) => {
    const waIdOk = typeof filter.waId === 'string' ? doc.waId === filter.waId : filter.waId.$in.includes(doc.waId);
    return waIdOk && doc.step === filter.step && doc.outcome === filter.outcome;
  };
  return {
    db,
    leadFind: vi.fn((filter: StuckVisitsLeadFilter) => ({
      lean: () => Promise.resolve(db.leads.filter((lead) => lead.stage === filter.stage).map((lead) => ({ waId: lead.waId })))
    })),
    prospectFind: vi.fn((filter: StuckVisitsProspectFilter) => ({
      lean: () => Promise.resolve(db.prospects.filter((doc) => matches(doc, filter)).map((doc) => ({ waId: doc.waId })))
    })),
    prospectUpdateOne: vi.fn((filter: StuckVisitsProspectFilter, update: StuckVisitsUndoUpdate) => {
      const doc = db.prospects.find((candidate) => matches(candidate, filter));
      if (doc) {
        Object.assign(doc, update.$set);
        delete doc.visitDate;
        delete doc.confirmedBy;
        delete doc.confirmedAt;
      }
      return Promise.resolve({ acknowledged: true, matchedCount: doc ? 1 : 0, modifiedCount: doc ? 1 : 0 });
    }),
    messageCreate: vi.fn(),
    metaEventCreate: vi.fn()
  };
});
vi.mock('../config/env.js', () => ({ env: { MONGODB_URI: 'mongodb://127.0.0.1:1/stuck-visits-test' } }));
vi.mock('../models/FunnelLead.js', () => ({ FunnelLead: { find: fake.leadFind } }));
vi.mock('../models/Prospect.js', () => ({ Prospect: { find: fake.prospectFind, updateOne: fake.prospectUpdateOne } }));
vi.mock('../models/Conversation.js', () => ({ Conversation: {} }));
vi.mock('../models/Message.js', () => ({ Message: { create: fake.messageCreate } }));
vi.mock('../models/MetaConversionEvent.js', () => ({ MetaConversionEvent: { create: fake.metaEventCreate } }));

const WAID = '525512345678';
const CONFIRMED_AT = new Date('2026-12-01T18:00:00.000Z');
const STUCK: StuckVisitProspectDoc = { waId: WAID, step: 'DONE', outcome: 'CITA_CONFIRMADA', visitDate: '2026-12-05', confirmedBy: 'admin', confirmedAt: CONFIRMED_AT };
const UNSTUCK: StuckVisitProspectDoc = { waId: WAID, step: 'AWAITING_VISIT', outcome: 'POR_CONFIRMAR' };
const ORIGINAL_ARGV = [...process.argv];

/** Guarda una tarjeta y su solicitud. */
function given(input: StuckVisitsGivenInput): void {
  fake.db.leads.push({ ...input.lead });
  fake.db.prospects.push({ ...input.prospect });
}

/** Corre el script como `npm run migrate:stuck-visits` (con `-- --apply` si se pide) y espera a que desconecte. */
async function runScript(input: StuckVisitsRunInput): Promise<void> {
  const disconnects = vi.mocked(mongoose.disconnect).mock.calls.length;
  process.argv = input.apply ? [...ORIGINAL_ARGV, '--apply'] : [...ORIGINAL_ARGV];
  vi.resetModules();
  await import('../scripts/undo-stuck-visits.js');
  await vi.waitFor(() => expect(vi.mocked(mongoose.disconnect).mock.calls.length).toBe(disconnects + 1));
}

beforeEach(() => {
  fake.db.leads.length = 0;
  fake.db.prospects.length = 0;
  vi.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);
  vi.spyOn(mongoose, 'disconnect').mockResolvedValue();
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

afterEach(() => {
  process.argv = [...ORIGINAL_ARGV];
  process.exitCode = undefined;
  vi.restoreAllMocks();
  for (const fn of [fake.leadFind, fake.prospectFind, fake.prospectUpdateOne, fake.messageCreate, fake.metaEventCreate]) fn.mockClear();
});

describe('en seco (sin --apply)', () => {
  it('cuenta las atoradas y no escribe nada', async () => {
    given({ lead: { waId: WAID, stage: 'SOLICITUD_COMPLETA' }, prospect: STUCK });
    await runScript({ apply: false });
    expect(fake.db.prospects).toStrictEqual([STUCK]);
    expect(fake.prospectUpdateOne).not.toHaveBeenCalled();
    expect(loggedInfoLines()).toStrictEqual([expect.objectContaining({ level: 'info', found: 1 })]);
  });
});

describe('con --apply', () => {
  it('la deja POR_CONFIRMAR / AWAITING_VISIT sin día, quién ni cuándo; log { found, undone, alreadyUndone }', async () => {
    given({ lead: { waId: WAID, stage: 'SOLICITUD_COMPLETA' }, prospect: STUCK });
    await runScript({ apply: true });
    expect(fake.db.prospects).toStrictEqual([UNSTUCK]);
    expect(loggedInfoLines()).toStrictEqual([expect.objectContaining({ level: 'info', found: 1, undone: 1, alreadyUndone: 0 })]);
  });

  it('correrlo dos veces → la segunda no encuentra nada ni escribe', async () => {
    given({ lead: { waId: WAID, stage: 'SOLICITUD_COMPLETA' }, prospect: STUCK });
    await runScript({ apply: true });
    fake.prospectUpdateOne.mockClear();
    vi.mocked(process.stdout.write).mockClear();
    await runScript({ apply: true });
    expect(fake.db.prospects).toStrictEqual([UNSTUCK]);
    expect(fake.prospectUpdateOne).not.toHaveBeenCalled();
    expect(loggedInfoLines()).toStrictEqual([expect.objectContaining({ found: 0, undone: 0, alreadyUndone: 0 })]);
  });

  it.each([
    { label: 'tarjeta con 521 y solicitud con 52', leadWaId: '5215512345678', prospectWaId: WAID },
    { label: 'tarjeta con 52 y solicitud con 521', leadWaId: WAID, prospectWaId: '5215512345678' }
  ])('$label → la encuentra y la destraba', async ({ leadWaId, prospectWaId }) => {
    given({ lead: { waId: leadWaId, stage: 'SOLICITUD_COMPLETA' }, prospect: { ...STUCK, waId: prospectWaId } });
    await runScript({ apply: true });
    expect(fake.db.prospects).toStrictEqual([{ ...UNSTUCK, waId: prospectWaId }]);
  });

  it.each([
    { label: 'tarjeta en Cita agendada (la cita es correcta)', lead: { waId: WAID, stage: 'CITA_AGENDADA' as const }, prospect: STUCK },
    { label: 'tarjeta en Perdido', lead: { waId: WAID, stage: 'PERDIDO' as const }, prospect: STUCK },
    { label: 'solicitud ya por confirmar', lead: { waId: WAID, stage: 'SOLICITUD_COMPLETA' as const }, prospect: UNSTUCK },
    { label: 'solicitud cerrada', lead: { waId: WAID, stage: 'SOLICITUD_COMPLETA' as const }, prospect: { waId: WAID, step: 'DONE' as const, outcome: 'NO_CUMPLE_CONDICIONES' as const } }
  ])('$label → no la cuenta ni la toca', async ({ lead, prospect }) => {
    given({ lead, prospect });
    await runScript({ apply: true });
    expect(fake.db.prospects).toStrictEqual([prospect]);
    expect(loggedInfoLines()).toStrictEqual([expect.objectContaining({ found: 0, undone: 0 })]);
  });

  it('otro la destrabó entre la búsqueda y la escritura (undoScheduledVisit → false) → cuenta como ya destrabada', async () => {
    given({ lead: { waId: WAID, stage: 'SOLICITUD_COMPLETA' }, prospect: STUCK });
    fake.prospectUpdateOne.mockResolvedValueOnce({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
    await runScript({ apply: true });
    expect(loggedInfoLines()).toStrictEqual([expect.objectContaining({ found: 1, undone: 0, alreadyUndone: 1 })]);
  });

  it('sin mensajes al cliente ni eventos a Meta; el log sin teléfonos', async () => {
    given({ lead: { waId: WAID, stage: 'SOLICITUD_COMPLETA' }, prospect: STUCK });
    await runScript({ apply: true });
    expect([fake.messageCreate.mock.calls, fake.metaEventCreate.mock.calls]).toStrictEqual([[], []]);
    expect(JSON.stringify(loggedInfoLines())).not.toMatch(/5512345678/);
  });
});

describe('si algo falla', () => {
  it('la BD falla al buscar → desconecta igual, error sin PII y código de salida 1', async () => {
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    fake.leadFind.mockImplementationOnce(() => ({ lean: () => Promise.reject(new Error('Mongo caído')) }));
    await runScript({ apply: true });
    expect(process.exitCode).toBe(1);
    expect(loggedErrors()).toStrictEqual([expect.objectContaining({ level: 'error' })]);
    expect(JSON.stringify(loggedErrors())).not.toMatch(/5512345678/);
  });
});
