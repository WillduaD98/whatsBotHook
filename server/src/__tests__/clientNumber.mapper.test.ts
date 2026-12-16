// La decisión de cada fila del CSV con el formato nuevo (spec-56 E1a, mappers/clientNumber.mapper.ts), pura y sin BD.
// cv = número de crédito de hoy, que pasa a ser número de cliente; cn = número de crédito nuevo. Esperados del spec
// ("Respuestas de WD", "Bordes de E1" y "Notas del Revisor sobre la foto de E1"):
// - número de cliente obligatorio, solo dígitos con `normalizeCreditNumber` ("12-34" → "1234", " 0123 " → "0123",
//   conserva los ceros), de 4 a 10 medido después de normalizar; vacío o fuera de rango rechaza la fila;
// - migra si existe un crédito cv sin número de cliente (cn ≠ cv: cambia de número; cn = cv: solo recibe su número de
//   cliente); si cv no existe es nuevo; si cn ya es del mismo cliente, se actualiza (una segunda corrida no cambia nada);
// - rechazo por fila si cn ya es de OTRO crédito (otro número de cliente, o uno sin él que no sea el cv de la fila) o el
//   número de cliente de alguien más; cv o cn repetidos en el archivo rechazan a TODO el grupo; una cadena (el cn de
//   una fila es el cv de otra) rechaza a las dos.
// Los textos de los motivos los aprobó WD (spec-56, "Textos de E1a APROBADOS"; cambio declarado: "Lista literal aprobada
// por WD", punto 12, NumeroCredito/NumeroCliente): se fijan literales abajo.
import { describe, expect, it } from 'vitest';
import { classifyClientNumberRows, countUpdatedRows, isNewFormatCsv, isValidClientNumber, toAcceptedCsv, toClientNumberPreview, toCreditNumberMigrations, toExistingNumbers } from '../mappers/clientNumber.mapper.js';
import { toClientNumberField, toCreditFields } from '../mappers/credit.mapper.js';
import type { ClientNumberRowInput, DecideRowsInput, ExistingOfInput } from './helpers/clientNumberTest.types.js';

/** Una fila del CSV nuevo con esos dos números (lo demás, completo y válido salvo el nombre que traiga el caso). */
function row(input: ClientNumberRowInput) {
  return { nombre: 'Ana Ruiz', clabe: '012180001234567890', referencia: 'REF-1', ...input };
}

/** Lo guardado en búsqueda rápida: créditos activos si el caso no dice otra cosa, sus carteras y los liquidados. */
function existingOf(input: ExistingOfInput) {
  const credits = input.credits.map((credit) => ({ activo: true, ...credit }));
  return toExistingNumbers({ credits, payments: input.payments ?? [], settledNumbers: new Set(input.settled ?? []) });
}

/** La decisión de cada fila como [tipo, cliente, crédito] (los rechazos, solo [REJECT]). */
function decide(input: DecideRowsInput) {
  return classifyClientNumberRows({ rows: input.rows.map((value) => row(value)), existing: existingOf(input) })
    .map((decision) => (decision.kind === 'REJECT' ? ['REJECT'] : [decision.kind, decision.clientNumber, decision.creditNumber]));
}

describe('isValidClientNumber · de 4 a 10 dígitos', () => {
  it.each([['0001', true], ['1234', true], ['1234567890', true], ['123', false], ['12345678901', false], ['', false]])('%j → %j', (numeroCliente, valid) => {
    expect(isValidClientNumber({ numeroCliente })).toBe(valid);
  });
});

describe('isNewFormatCsv · trae la columna "Número de cliente"', () => {
  it('con la llave (aunque vacía) → formato nuevo; sin ella → formato viejo', () => {
    expect(isNewFormatCsv({ rows: [{ numeroCredito: '1234', numeroCliente: '' }] })).toBe(true);
    expect(isNewFormatCsv({ rows: [{ numeroCredito: '1234' }] })).toBe(false);
  });
});

describe('el número de cliente de la fila', () => {
  it.each([
    ['"12-34" se normaliza a 1234', '12-34', ['NEW', '1234', '5555']],
    ['" 0123 " conserva el cero: 0123', ' 0123 ', ['NEW', '0123', '5555']],
    ['vacío', '', ['REJECT']],
    ['3 dígitos', '123', ['REJECT']],
    ['11 dígitos', '12345678901', ['REJECT']],
    ['"12-3" queda en 3 dígitos', '12-3', ['REJECT']]
  ])('%s', (_label, numeroCliente, decision) => {
    expect(decide({ rows: [{ numeroCliente, numeroCredito: '5555' }], credits: [] })).toStrictEqual([decision]);
  });
});

describe('la fila sola: sus columnas de siempre y su número de crédito', () => {
  // E1a R3 (Revisor): primero se valida la fila como en la carga de siempre (columnas obligatorias) y después sus dos
  // números; el número de crédito se normaliza igual y también va de 4 a 10 dígitos.
  it.each([
    ['número de crédito de 3 dígitos', { numeroCliente: '1234', numeroCredito: '123' }],
    ['número de crédito de 11 dígitos', { numeroCliente: '1234', numeroCredito: '12345678901' }],
    ['"12-3" queda en 3 dígitos', { numeroCliente: '1234', numeroCredito: '12-3' }],
    ['nombre vacío, aunque sus dos números sean válidos', { numeroCliente: '1234', numeroCredito: '5555', nombre: '' }]
  ])('%s → rechazo', (_label, value) => {
    expect(decide({ rows: [value], credits: [] })).toStrictEqual([['REJECT']]);
  });
});

describe('la fila contra lo guardado', () => {
  it.each([
    ['cv existe sin número de cliente y cn libre → cambia de número', [{ numeroCredito: '1234' }], ['MIGRATE', '1234', '7777']],
    ['cv sin número de cliente y cn = cv → solo recibe su número de cliente', [{ numeroCredito: '1234' }], ['MIGRATE', '1234', '1234']],
    ['cv no existe → crédito nuevo', [], ['NEW', '1234', '7777']],
    ['ya migrado: cn existe con el mismo número de cliente → se actualiza', [{ numeroCredito: '7777', numeroCliente: '1234' }], ['UPDATE', '1234', '7777']]
  ])('%s', (_label, credits, decision) => {
    const [, , creditNumber] = decision;
    expect(decide({ rows: [{ numeroCliente: '1234', numeroCredito: String(creditNumber ?? '7777') }], credits })).toStrictEqual([decision]);
  });

  // spec-60 (cambio declarado): "cn es un crédito sin número de cliente que no es el cv" salió de esta lista: ahora es
  // CONFIRM (para confirmar), ver el bloque de spec-60 al final. Los demás TAKEN siguen igual.
  it.each([
    ['cn es el crédito de otro cliente', [{ numeroCredito: '7777', numeroCliente: '9999' }]],
    ['cn es el número de cliente de alguien más', [{ numeroCredito: '8888', numeroCliente: '7777' }]],
    ['al migrar, cn ya existe como crédito', [{ numeroCredito: '1234' }, { numeroCredito: '7777', numeroCliente: '9999' }]],
    ['al migrar, cn ya es número de cliente de otro', [{ numeroCredito: '1234' }, { numeroCredito: '8888', numeroCliente: '7777' }]]
  ])('%s → rechazo', (_label, credits) => {
    expect(decide({ rows: [{ numeroCliente: '1234', numeroCredito: '7777' }], credits })).toStrictEqual([['REJECT']]);
  });

  it('dos corridas del mismo archivo: después de migrar, la segunda solo actualiza (no rechaza ni cambia nada)', () => {
    const rows = [{ numeroCliente: '1234', numeroCredito: '7777' }, { numeroCliente: '2345', numeroCredito: '2345' }];
    const before = [{ numeroCredito: '1234' }, { numeroCredito: '2345' }];
    expect(decide({ rows, credits: before })).toStrictEqual([['MIGRATE', '1234', '7777'], ['MIGRATE', '2345', '2345']]);
    const after = [{ numeroCredito: '7777', numeroCliente: '1234' }, { numeroCredito: '2345', numeroCliente: '2345' }];
    expect(decide({ rows, credits: after })).toStrictEqual([['UPDATE', '1234', '7777'], ['UPDATE', '2345', '2345']]);
  });
});

describe('el archivo contra sí mismo', () => {
  it.each([
    ['número de cliente repetido → todo el grupo', [{ numeroCliente: '1234', numeroCredito: '7777' }, { numeroCliente: '1234', numeroCredito: '8888' }]],
    ['número de crédito repetido → todo el grupo', [{ numeroCliente: '1234', numeroCredito: '7777' }, { numeroCliente: '2345', numeroCredito: '7777' }]],
    ['cadena: el cn de una es el cv de otra → las dos', [{ numeroCliente: '1234', numeroCredito: '2345' }, { numeroCliente: '2345', numeroCredito: '8888' }]]
  ])('%s; la fila sana sigue', (_label, group) => {
    const rows = [...group, { numeroCliente: '3456', numeroCredito: '9999' }];
    expect(decide({ rows, credits: [] })).toStrictEqual([['REJECT'], ['REJECT'], ['NEW', '3456', '9999']]);
  });
});

describe('toClientNumberPreview · el resumen', () => {
  it('cuántas filas, cuántas cambian de número, son nuevas, se actualizan o se rechazan (con su fila)', () => {
    const decisions = classifyClientNumberRows({
      rows: [row({ numeroCliente: '1234', numeroCredito: '7777' }), row({ numeroCliente: '', numeroCredito: '5555' }), row({ numeroCliente: '2345', numeroCredito: '8888' }), row({ numeroCliente: '3456', numeroCredito: '3333' })],
      existing: existingOf({ credits: [{ numeroCredito: '1234' }, { numeroCredito: '3333', numeroCliente: '3456' }], payments: [] })
    });
    expect(toClientNumberPreview({ decisions })).toMatchObject({ recibidos: 4, omitidos: 1, migrados: 1, nuevos: 1, actualizados: 1, errores: [expect.objectContaining({ fila: 1 })] });
  });
});

// spec-56 "Textos de E1a APROBADOS" y "Lista literal aprobada por WD" punto 12 (WD, 2026-12-15): cada rechazo con su motivo literal.
describe('el motivo de cada rechazo (textos de WD)', () => {
  it.each([
    { label: 'número de cliente vacío', rows: [{ numeroCliente: '', numeroCredito: '5555' }], credits: [], reason: 'NumeroCliente vacío o inválido (solo números, de 4 a 10)' },
    { label: 'número de crédito de 3 dígitos', rows: [{ numeroCliente: '1234', numeroCredito: '123' }], credits: [], reason: 'NumeroCredito inválido (solo números, de 4 a 10)' },
    { label: 'número de cliente repetido', rows: [{ numeroCliente: '1234', numeroCredito: '7777' }, { numeroCliente: '1234', numeroCredito: '8888' }], credits: [], reason: 'NumeroCliente repetido en el archivo' },
    { label: 'número de crédito repetido', rows: [{ numeroCliente: '1234', numeroCredito: '7777' }, { numeroCliente: '2345', numeroCredito: '7777' }], credits: [], reason: 'NumeroCredito repetido en el archivo' },
    { label: 'cadena: el cn de una es el cv de otra', rows: [{ numeroCliente: '1234', numeroCredito: '2345' }, { numeroCliente: '2345', numeroCredito: '8888' }], credits: [], reason: 'El NumeroCredito de esta fila es el NumeroCliente de otra fila' },
    { label: 'número de crédito de otro cliente', rows: [{ numeroCliente: '1234', numeroCredito: '7777' }], credits: [{ numeroCredito: '7777', numeroCliente: '9999' }], reason: 'Ese NumeroCredito ya es de otro cliente' }
  ])('$label → "$reason"', ({ rows, credits, reason }) => {
    const decisions = classifyClientNumberRows({ rows: rows.map((value) => row(value)), existing: existingOf({ credits, payments: [] }) });
    expect(decisions.map((decision) => (decision.kind === 'REJECT' ? decision.reason : decision.kind))).toStrictEqual(rows.map(() => reason));
  });
});

// spec-56 E1b R2 (Arquitecto): una cartera sin su crédito también ocupa el número; la cartera de un crédito que sí
// existe no cuenta como ocupada.
describe('número tomado por una cartera sin su crédito (E1b R2)', () => {
  it.each([
    { label: 'al cambiar de número, cn ya es una cartera sin crédito → rechazo', credits: [{ numeroCredito: '1234' }], payments: [{ numeroCredito: '7777' }], rows: [{ numeroCliente: '1234', numeroCredito: '7777' }], decision: ['REJECT'] },
    { label: 'crédito nuevo con cn de una cartera sin crédito → rechazo', credits: [], payments: [{ numeroCredito: '7777' }], rows: [{ numeroCliente: '2345', numeroCredito: '7777' }], decision: ['REJECT'] },
    { label: 'ya migrado con su propia cartera → se actualiza', credits: [{ numeroCredito: '7777', numeroCliente: '1234' }], payments: [{ numeroCredito: '7777' }], rows: [{ numeroCliente: '1234', numeroCredito: '7777' }], decision: ['UPDATE', '1234', '7777'] },
    { label: 'cv con su cartera y cn libre → cambia de número', credits: [{ numeroCredito: '1234' }], payments: [{ numeroCredito: '1234' }], rows: [{ numeroCliente: '1234', numeroCredito: '7777' }], decision: ['MIGRATE', '1234', '7777'] }
  ])('$label', ({ credits, payments, rows, decision }) => {
    expect(decide({ rows, credits, payments })).toStrictEqual([decision]);
  });
});

// spec-56 E1b-2: la aplicación cambia de número solo las filas MIGRATE (de cv a cn, con cv como número de cliente) y
// carga las demás no rechazadas; las rechazadas se suman a los errores con su fila real del CSV.
describe('toCreditNumberMigrations · toAcceptedCsv', () => {
  const decisions = classifyClientNumberRows({
    rows: [row({ numeroCliente: '1234', numeroCredito: '7777' }), row({ numeroCliente: '', numeroCredito: '5555' }), row({ numeroCliente: '2345', numeroCredito: '2345' }), row({ numeroCliente: '3456', numeroCredito: '8888' })],
    existing: existingOf({ credits: [{ numeroCredito: '1234' }, { numeroCredito: '2345' }], payments: [] })
  });

  it('un cambio por fila MIGRATE, en el orden del archivo (cn = cv también: recibe su número de cliente)', () => {
    expect(toCreditNumberMigrations({ decisions })).toStrictEqual([{ from: '1234', to: '7777', clientNumber: '1234' }, { from: '2345', to: '2345', clientNumber: '2345' }]);
  });

  it('las filas aceptadas con su fila original; la rechazada, a los errores con su fila real y su motivo', () => {
    const rows = [{ numeroCredito: 'a' }, { numeroCredito: 'b' }, { numeroCredito: 'c' }, { numeroCredito: 'd' }];
    const prepared = { rows, originalRowIndexes: [0, 2, 3, 5], formatErrors: [{ fila: 1, motivo: 'formato' }] };
    expect(toAcceptedCsv({ prepared, decisions })).toStrictEqual({
      rows: [rows[0], rows[2], rows[3]],
      originalRowIndexes: [0, 3, 5],
      formatErrors: [{ fila: 1, motivo: 'formato' }, { fila: 2, motivo: 'NumeroCliente vacío o inválido (solo números, de 4 a 10)' }]
    });
  });
});

// spec-56 "Bordes de E1b" 6 y borde 10: con el formato nuevo, el catálogo y el perfil guardan el número de cliente de
// la fila en solo dígitos; con el viejo no llevan la llave (no se borra el guardado).
describe('el número de cliente al guardar', () => {
  it('con la columna → solo dígitos; sin la columna → nada', () => {
    expect([toClientNumberField({ numeroCliente: ' 12-34 ' }), toClientNumberField({})]).toStrictEqual([{ numeroCliente: '1234' }, {}]);
  });

  it('toCreditFields lo agrega solo con la columna', () => {
    const base = { numeroCredito: '7777', nombre: 'Ana', clabe: 'C1', referencia: 'R1' };
    const [withColumn, without] = [toCreditFields({ ...base, numeroCliente: '12-34' }), toCreditFields(base)];
    expect([withColumn.ok && withColumn.fields.numeroCliente, without.ok && 'numeroCliente' in without.fields]).toStrictEqual(['1234', false]);
  });
});

// spec-56 L406: "actualizados" del formato nuevo = filas ACTUALIZAR que no salieron en errores, por su fila real del CSV.
describe('countUpdatedRows · "Se actualizaron" por decisiones', () => {
  const decisions = classifyClientNumberRows({
    rows: [row({ numeroCliente: '1234', numeroCredito: '7777' }), row({ numeroCliente: '3456', numeroCredito: '3333' }), row({ numeroCliente: '5678', numeroCredito: '5555' })],
    existing: existingOf({ credits: [{ numeroCredito: '1234' }, { numeroCredito: '3333', numeroCliente: '3456' }, { numeroCredito: '5555', numeroCliente: '5678' }], payments: [] })
  });
  /** Las filas 0, 1 y 2 del archivo preparado son las filas 0, 2 y 3 del CSV (la 1 se rechazó por formato). */
  const prepared = { rows: [{}, {}, {}], originalRowIndexes: [0, 2, 3], formatErrors: [] };

  it.each([
    { label: 'sin errores → las 2 ACTUALIZAR (la MIGRAR no cuenta)', errores: [], count: 2 },
    { label: 'falla la ACTUALIZAR de la fila 3 del CSV → 1', errores: [{ fila: 3, motivo: 'x' }], count: 1 },
    { label: 'falla la MIGRAR (fila 0) → no resta: 2', errores: [{ fila: 0, motivo: 'x' }], count: 2 },
    { label: 'un error de la fila 1 (formato) no es de ninguna ACTUALIZAR → 2', errores: [{ fila: 1, motivo: 'x' }], count: 2 }
  ])('$label', ({ errores, count }) => {
    expect(countUpdatedRows({ decisions, prepared, errores })).toBe(count);
  });
});

// spec-55 E3b, protección 2 (WD, opción (c)) y "Bordes de E3b" 6: una fila NUEVA cuyo NumeroCliente ya tiene un crédito
// vigente (activo y sin liquidar; sin cartera cuenta como sin liquidar) se rechaza. Solo filas NUEVO.
describe('protección 2 · NumeroCliente con un crédito vigente', () => {
  const VIGENTE = 'Ese NumeroCliente ya tiene un crédito vigente con otro NumeroCredito';
  it.each([
    { label: 'vigente (activo, sin cartera) → rechazo', credit: { numeroCredito: '5555', numeroCliente: '2345' }, settled: [], decision: ['REJECT'] },
    { label: 'ya liquidado → crédito nuevo', credit: { numeroCredito: '5555', numeroCliente: '2345' }, settled: ['5555'], decision: ['NEW', '2345', '8888'] },
    { label: 'dado de baja → crédito nuevo', credit: { numeroCredito: '5555', numeroCliente: '2345', activo: false }, settled: [], decision: ['NEW', '2345', '8888'] }
  ])('fila 2345/8888, su crédito 5555 $label', ({ credit, settled, decision }) => {
    expect(decide({ rows: [{ numeroCliente: '2345', numeroCredito: '8888' }], credits: [credit], settled })).toStrictEqual([decision]);
  });

  it('el motivo literal de WD', () => {
    const [decision] = classifyClientNumberRows({ rows: [row({ numeroCliente: '2345', numeroCredito: '8888' })], existing: existingOf({ credits: [{ numeroCredito: '5555', numeroCliente: '2345' }] }) });
    expect(decision?.kind === 'REJECT' && decision.reason).toBe(VIGENTE);
  });

  it('no aplica a ACTUALIZAR: la fila de su propio crédito vigente se actualiza', () => {
    expect(decide({ rows: [{ numeroCliente: '2345', numeroCredito: '5555' }], credits: [{ numeroCredito: '5555', numeroCliente: '2345' }] })).toStrictEqual([['UPDATE', '2345', '5555']]);
  });
});

// spec-60 ("WD APRUEBA" y "Bordes de Tests"): un cn que ya es un Credit SIN número de cliente (null o "", activo o no),
// con un NumeroCliente distinto que no está en uso (ni NumeroCliente ni numeroCredito de nadie, ni en el archivo) →
// CONFIRM ("Para confirmar"), no un rechazo automático. Cualquier otro caso de número tomado sigue en REJECT.
describe('spec-60 · confirmar "mismo cliente"', () => {
  it.each([
    { label: 'el ejemplo de WD: 66049 guardado sin cliente, la fila trae 12345 → para confirmar', credits: [{ numeroCredito: '66049' }] },
    { label: 'con numeroCliente "" también', credits: [{ numeroCredito: '66049', numeroCliente: '' }] },
    { label: 'aunque esté dado de baja', credits: [{ numeroCredito: '66049', activo: false }] }
  ])('$label', ({ credits }) => {
    expect(decide({ rows: [{ numeroCliente: '12345', numeroCredito: '66049' }], credits })).toStrictEqual([['CONFIRM', '12345', '66049']]);
  });

  it.each([
    { label: '12345 ya es NumeroCliente de otro crédito', credits: [{ numeroCredito: '66049' }, { numeroCredito: '5555', numeroCliente: '12345' }] },
    { label: '12345 ya es el numeroCredito de otro crédito (sin cliente)', credits: [{ numeroCredito: '66049' }, { numeroCredito: '12345' }] },
    { label: '66049 ya tiene otro NumeroCliente', credits: [{ numeroCredito: '66049', numeroCliente: '9999' }] }
  ])('$label → sigue rechazado', ({ credits }) => {
    expect(decide({ rows: [{ numeroCliente: '12345', numeroCredito: '66049' }], credits })).toStrictEqual([['REJECT']]);
  });

  it('el NumeroCliente repetido en el archivo se rechaza antes (conflicto del archivo), no se confirma', () => {
    const rows = [{ numeroCliente: '12345', numeroCredito: '66049' }, { numeroCliente: '12345', numeroCredito: '7777' }];
    expect(decide({ rows, credits: [{ numeroCredito: '66049' }] })).toStrictEqual([['REJECT'], ['REJECT']]);
  });
});
