// Liga comprobante → crédito de la Cartera (spec-37, mappers/proofLink.mapper.ts, puro). Esperados desde el spec
// ("Decisiones del Arquitecto" 1 y 2, "Bordes para Tests"):
// - un comprobante cuenta para UN solo crédito: el que ya lo tiene aplicado o, si ninguno, el primero de sus créditos
//   ligados (el número que mandó y el crédito de su teléfono, 52 o 521) que tenga cartera (c: igual que al aplicar);
// - "Sin crédito ligado" = no sale en ninguna fila de la Cartera: sin crédito con cartera, o de un crédito inactivo o
//   liquidado; (a) un crédito activo cuenta en la Cartera aunque la búsqueda o la pestaña no lo muestre;
// - (b) solo cuentan los pendientes (los conteos reciben solo los pendientes); (d) el orden: primero los pendientes,
//   después los más nuevos.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  isInPortfolio,
  isInScope,
  linkedNumbersOfProof,
  proofCreditTarget,
  sortProofsForReview,
  toPendingProofCounts,
  toProofOwners
} from '../mappers/proofLink.mapper.js';
import { proofCandidateNumbers } from '../mappers/creditPayment.mapper.js';
import { proofOwnerFilter } from '../services/creditPaymentFilters.js';
import { creditLeanOf } from './helpers/clientNumberFixtures.js';
import type { ProofApplicationInput, ProofAtInput } from './helpers/creditPaymentTest.types.js';

const PROOF_ID = '64b7f0c2a1b2c3d4e5f60801';
const OTHER_PROOF_ID = '64b7f0c2a1b2c3d4e5f60802';
/** El crédito del CSV de su teléfono, guardado con el teléfono en el formato interno (como lo arma `readCreditNamesByWaId`). */
const CONTACTS = new Map([['525512345678', { creditName: 'Ana Ruiz', creditNumber: '000777', clientNumber: null }]]);
/** El crédito sin liquidar 007777 de ese teléfono, con número de cliente 001234 (spec-56 E1c). */
const CLIENT_CREDIT = creditLeanOf({ numeroCredito: '007777', numeroCliente: '001234', waId: '525512345678' });

/** Un pago aplicado con ese comprobante (como lo deja la revisión, spec-18). */
function proofApplication(input: ProofApplicationInput) {
  return { kind: 'PROOF' as const, proofId: input.proofId, amount: 750, paidOn: '2026-12-01', onTime: true, by: 'ana', at: new Date('2026-12-01T18:00:00.000Z') };
}

/** Un comprobante guardado con su estado y su fecha de llegada. */
function proofAt(input: ProofAtInput) {
  const at = new Date(input.createdAt);
  return { _id: new Types.ObjectId(), waId: '525512345678', mediaUrl: '/x.jpg', status: input.status, createdAt: at, updatedAt: at };
}

describe('los créditos ligados a un comprobante', () => {
  it.each([
    { label: 'mandó su número y su teléfono (521) tiene crédito', proof: { numeroCredito: '000123', waId: '5215512345678' }, expected: ['000123', '000777'] },
    { label: 'no mandó número', proof: { waId: '525512345678' }, expected: ['000777'] },
    { label: 'su teléfono no está en el CSV', proof: { numeroCredito: '000123', waId: '525599990000' }, expected: ['000123'] },
    { label: 'ni número ni crédito en su teléfono', proof: { waId: '525599990000' }, expected: [] }
  ])('$label → $expected', ({ proof, expected }) => {
    expect(linkedNumbersOfProof({ proof: { _id: new Types.ObjectId(), ...proof }, contacts: CONTACTS, translations: new Map() })).toStrictEqual(expected);
  });

  // spec-56 E1c (borde 8, mismo teléfono): el número de cliente se traduce con las traducciones de SU teléfono (el 521
  // cuenta igual que el 52); las de otro teléfono no le sirven.
  it.each([
    { label: 'su número de cliente, traducido en su teléfono (521)', waId: '5215512345678', expected: ['007777', '000777'] },
    { label: 'la traducción es de otro teléfono → lo tecleado', waId: '525599990000', expected: ['001234'] }
  ])('$label → $expected', ({ waId, expected }) => {
    const translations = new Map([['525512345678', new Map([['001234', CLIENT_CREDIT]])]]);
    expect(linkedNumbersOfProof({ proof: { _id: new Types.ObjectId(), numeroCredito: '001234', waId }, contacts: CONTACTS, translations })).toStrictEqual(expected);
  });
});

describe('a qué crédito cuenta', () => {
  it('quién lo tiene aplicado: en el pago que toca o en uno ya cerrado; el primero que lo tiene gana', () => {
    // Un pago de $750 cerrado porque quedó cubierto con ese comprobante (como lo cierra la app).
    const closed = {
      dueDay: '2026-11-24', originalAmount: 750, currentAmount: null, appliedTotal: 750, applications: [proofApplication({ proofId: OTHER_PROOF_ID })],
      amountChanges: [], streakEffects: [], closedAt: new Date('2026-11-25T06:00:00.000Z'), closedBy: 'PAYMENT' as const
    };
    const rows = [
      { numeroCredito: '000123', applications: [proofApplication({ proofId: PROOF_ID })], history: [] },
      { numeroCredito: '000777', applications: [proofApplication({ proofId: PROOF_ID })], history: [closed] }
    ];
    expect([...toProofOwners({ rows })]).toStrictEqual([[PROOF_ID, '000123'], [OTHER_PROOF_ID, '000777']]);
  });

  it.each([
    { label: 'ya aplicado en el segundo ligado → ese, aunque el primero también tenga cartera', owners: [[PROOF_ID, '000777']], withPortfolio: ['000123', '000777'], expected: '000777' },
    { label: 'sin aplicar, los dos ligados con cartera (c) → el primero', owners: [], withPortfolio: ['000123', '000777'], expected: '000123' },
    { label: 'sin aplicar, solo el segundo ligado tiene cartera → el segundo', owners: [], withPortfolio: ['000777'], expected: '000777' },
    { label: 'ningún ligado tiene cartera → ninguno', owners: [], withPortfolio: [], expected: null }
  ] as const)('$label', ({ owners, withPortfolio, expected }) => {
    const input = { proofId: PROOF_ID, linkedNumbers: ['000123', '000777'], owners: new Map(owners), withPortfolio: new Set(withPortfolio) };
    expect(proofCreditTarget(input)).toBe(expected);
  });
});

// spec-37 ronda 2: la misma regla del dueño que usa la aplicación del pago (spec-18), en piezas puras compartidas.
describe('la regla del dueño, compartida con la aplicación del pago', () => {
  it.each([
    { label: 'ya aplicado → solo su dueño (nunca cuenta en dos)', owner: '000777', expected: ['000777'] },
    { label: 'sin aplicar → sus créditos ligados, en orden', owner: null, expected: ['000123', '000777'] }
  ])('$label', ({ owner, expected }) => {
    expect(proofCandidateNumbers({ owner, linkedNumbers: ['000123', '000777'] })).toStrictEqual(expected);
  });

  it('quién lo tiene aplicado: un comprobante → igualdad directa; varios → $in; en el pago que toca o en uno cerrado', () => {
    expect(proofOwnerFilter({ proofIds: [PROOF_ID] })).toStrictEqual({
      $or: [{ 'applications.proofId': PROOF_ID }, { 'history.applications.proofId': PROOF_ID }]
    });
    expect(proofOwnerFilter({ proofIds: [PROOF_ID, OTHER_PROOF_ID] })).toStrictEqual({
      $or: [{ 'applications.proofId': { $in: [PROOF_ID, OTHER_PROOF_ID] } }, { 'history.applications.proofId': { $in: [PROOF_ID, OTHER_PROOF_ID] } }]
    });
  });
});

describe('¿sale en la Cartera o en "Sin crédito ligado"?', () => {
  const ACTIVE = new Set(['000123']);

  it.each([
    { label: 'crédito activo con cartera', target: '000123', inPortfolio: true },
    { label: 'crédito inactivo o liquidado', target: '000777', inPortfolio: false },
    { label: 'ningún crédito con cartera', target: null, inPortfolio: false }
  ])('$label → en la Cartera: $inPortfolio; en "Sin crédito ligado": lo contrario', ({ target, inPortfolio }) => {
    expect([
      isInPortfolio({ target, activeNumbers: ACTIVE }),
      isInScope({ scope: { kind: 'unlinked' }, target, activeNumbers: ACTIVE })
    ]).toStrictEqual([inPortfolio, !inPortfolio]);
  });

  it('los de un crédito: solo los que la regla le liga a él', () => {
    const scope = { kind: 'credit', numeroCredito: '000123' } as const;
    expect([
      isInScope({ scope, target: '000123', activeNumbers: new Set() }),
      isInScope({ scope, target: '000777', activeNumbers: new Set() }),
      isInScope({ scope, target: null, activeNumbers: new Set() })
    ]).toStrictEqual([true, false, false]);
  });
});

describe('los conteos de "por revisar"', () => {
  it('cada comprobante cuenta una vez, en su crédito; los de inactivos y los sin crédito van a "Sin crédito ligado"', () => {
    const targets = new Map([['p1', '000123'], ['p2', '000123'], ['p3', '000456'], ['p4', '000777'], ['p5', null]]);
    const counts = toPendingProofCounts({ targets, activeNumbers: new Set(['000123', '000456']) });
    expect([[...counts.byCredit], counts.portfolioTotal, counts.unlinkedTotal]).toStrictEqual([[['000123', 2], ['000456', 1]], 3, 2]);
  });

  it('sin pendientes → todo en 0', () => {
    const counts = toPendingProofCounts({ targets: new Map(), activeNumbers: new Set() });
    expect([[...counts.byCredit], counts.portfolioTotal, counts.unlinkedTotal]).toStrictEqual([[], 0, 0]);
  });
});

describe('el orden de la lista (d)', () => {
  it('primero los pendientes y, en cada grupo, los más nuevos primero', () => {
    const oldPending = proofAt({ status: 'pendiente', createdAt: '2026-12-01T10:00:00.000Z' });
    const newValidated = proofAt({ status: 'validado', createdAt: '2026-12-09T10:00:00.000Z' });
    const newPending = proofAt({ status: 'pendiente', createdAt: '2026-12-05T10:00:00.000Z' });
    const oldRejected = proofAt({ status: 'rechazado', createdAt: '2026-11-20T10:00:00.000Z' });
    const sorted = sortProofsForReview({ proofs: [oldPending, newValidated, newPending, oldRejected] });
    expect(sorted.map((proof) => [proof.status, proof.createdAt.toISOString()])).toStrictEqual([
      ['pendiente', '2026-12-05T10:00:00.000Z'],
      ['pendiente', '2026-12-01T10:00:00.000Z'],
      ['validado', '2026-12-09T10:00:00.000Z'],
      ['rechazado', '2026-11-20T10:00:00.000Z']
    ]);
  });

  // spec-40 (Parte A 3): los descartados se ven al final de la lista, aunque sean los más nuevos.
  it('los descartados al final, los más nuevos primero', () => {
    const newDiscarded = proofAt({ status: 'descartado', createdAt: '2026-12-10T10:00:00.000Z' });
    const oldDiscarded = proofAt({ status: 'descartado', createdAt: '2026-11-01T10:00:00.000Z' });
    const pending = proofAt({ status: 'pendiente', createdAt: '2026-12-01T10:00:00.000Z' });
    const validated = proofAt({ status: 'validado', createdAt: '2026-11-15T10:00:00.000Z' });
    const sorted = sortProofsForReview({ proofs: [oldDiscarded, newDiscarded, validated, pending] });
    expect(sorted.map((proof) => proof.status)).toStrictEqual(['pendiente', 'validado', 'descartado', 'descartado']);
    expect(sorted.slice(2).map((proof) => proof.createdAt.toISOString())).toStrictEqual(['2026-12-10T10:00:00.000Z', '2026-11-01T10:00:00.000Z']);
  });
});
