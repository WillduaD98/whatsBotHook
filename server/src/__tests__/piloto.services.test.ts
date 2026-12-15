// Caracterización de la racha del piloto, las plantillas del piloto desde el panel y los servicios de consulta
// (spec-05 Fase 1b; inventario R1, T1–T9, S1–S4). Fija el comportamiento ACTUAL, rarezas incluidas ("rareza #N" del
// inventario). Corren reales pilotoRacha.flow, pilotoTemplates.service, clienteCredito.service, credit.service,
// context.service y los mappers puros; solo se aísla la frontera: modelos, envío de WhatsApp, config, la pausa entre
// mensajes y el disco de uploads (tmp dir del proyecto). spec-55 E2 (cambio declarado): el gancho lleva la imagen del
// NIVEL del cliente (uploads/piloto/niveles/nivel-<n>), sin respaldo a otro nivel (WD); sin ella → 409 FALTA_IMAGEN_NIVEL.
import fs from 'fs/promises';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Frontera aislada: setup/clientes.setup.ts (proyecto vitest "clientes", spec-03c).
import * as harness from './helpers/clienteModuleMocks.js';
import { metaRejection, metaRejectionWithBody, metaTimeout } from './helpers/metaRejection.js';
import { explainStreak } from '../flows/pilotoRacha.flow.js';
import { findClienteCreditoByWaId, findClienteWithCredit, loadClientesCreditoFromCsv } from '../services/clienteCredito.service.js';
import { findCreditByNumber } from '../services/credit.service.js';
import { sendPilotoTemplateToClient } from '../services/pilotoTemplates.service.js';
import { bulkWriteFailure } from './helpers/bulkWriteFailure.js';
import { CREDIT, PILOTO, STREAK_PREVIEW, STREAK_TEMPLATE } from './helpers/pilotoFixtures.js';
import { SEND_OPTS, WAID } from './helpers/incomingMessageFixtures.js';
import { parseJson } from './helpers/json.js';
import type { GivenLevelImageInput } from './helpers/loyaltyLevelTest.types.js';

const { clienteMocks, OUT_IDS, savedMessages, statePatches, withCatalog } = harness;

const WAID_521 = '5215512345678';
const GANCHO = { name: 'prox_credito_gancho', amount: '', dueDate: '', benefit: '' } as const;

/** Los 3 mensajes de la racha (texto fijo; el cierre lleva la racha del perfil solo si hay perfil). */
const RACHA_QUE_ES =
  '🔥 *¿Qué es tu racha?*\n\n' +
  'Tu racha es un indicador interno del *buen historial crediticio* que estás generando con TandaYa 💪\n\n' +
  '📈 A mayor racha 🔥, mejor historial… y puedes acceder a *mejores opciones de crédito*.';
const RACHA_DESBLOQUEAS =
  '🔓 *¿Qué desbloqueas?*\n\n' +
  'Si acumulas *3 créditos seguidos* con TandaYa con buenas rachas 🔥, desbloqueas *opciones de plazo* para tu crédito:\n' +
  '📆 el que mejor se adecúe a tu negocio.';
const RACHA_CIERRE_CON_PERFIL =
  '🎁 Y muy pronto se desbloquearán *más beneficios* para tu racha 🔥\n\nHoy llevas *4 pagos* en tiempo y forma.\n¡Sigue así! 💪';
const RACHA_CIERRE_SIN_PERFIL = '🎁 Y muy pronto se desbloquearán *más beneficios* para tu racha 🔥\n¡Sigue así! 💪';

/** streak_alert (día −1): encabezado = primer nombre; body = nombre, monto con miles sin "$", fecha, racha, racha. */
const STREAK_BODY_PARAMS = ['RUIZ LOPEZ ANA MARIA', '1,500', 'vie 30 oct', '4', '4'];

/** prox_credito_gancho: sin encabezado de texto (va la imagen); body = nombre, racha, nivel, límite con miles sin "$". */
const GANCHO_BODY_PARAMS = ['RUIZ LOPEZ ANA MARIA', '4', '2', '8,000'];
const GANCHO_PREVIEW =
  '🔥 RUIZ LOPEZ ANA MARIA, *¡Tu siguiente impulso te espera!*\n\n' +
  '🔥 Por tu racha de *4 pagos* en tiempo y forma, obtuviste el *Nivel 2* con TandaYa y tu cofre digital está casi lleno. 🚀\n\n' +
  'Si renuevas y llegas a *3 créditos seguidos bien pagados*, al tercero *subes* de nivel por tu buen comportamiento y te pueden abrir *mejores condiciones*.\n\n' +
  '💰 Tu nuevo límite disponible: *$8,000.*\n' +
  '¿Listo para cargar tu siguiente Tanda?';
const GANCHO_BYTES = Buffer.from('imagen-del-nivel-2');
/** Carpeta de las imágenes de los niveles en el tmp de uploads del proyecto. */
const LEVELS_DIR = path.join(harness.tmpUploads.uploadsPath, 'piloto', 'niveles');

/** Deja la imagen de ese nivel en disco (como la sube el panel). */
async function givenLevelImage(input: GivenLevelImageInput): Promise<void> {
  await fs.mkdir(LEVELS_DIR, { recursive: true });
  await fs.writeFile(path.join(LEVELS_DIR, `nivel-${input.number}.${input.extension}`), GANCHO_BYTES);
}

beforeEach(async () => {
  await fs.rm(LEVELS_DIR, { recursive: true, force: true });
});

beforeEach(() => {
  harness.resetClienteMocks();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('R1 · explainStreak', () => {
  it.each([
    ['con perfil del piloto (racha 4)', [PILOTO], RACHA_CIERRE_CON_PERFIL],
    ['sin perfil', [], RACHA_CIERRE_SIN_PERFIL]
  ])('%s → 3 mensajes guardados con su messageId, pausa de 2,5 s solo ENTRE mensajes y sin cambiar el stage', async (_label, clientes, cierre) => {
    withCatalog({ clientes });
    await explainStreak({ waId: WAID, opts: SEND_OPTS });
    const mensajes = [RACHA_QUE_ES, RACHA_DESBLOQUEAS, cierre];
    expect(clienteMocks.sendText.mock.calls).toEqual(mensajes.map((mensaje) => [{ to: WAID, text: mensaje, ...SEND_OPTS }]));
    expect(savedMessages().map((message) => [message.text, message.messageId])).toEqual(mensajes.map((mensaje) => [mensaje, OUT_IDS.text]));
    expect(clienteMocks.sleep.mock.calls).toEqual([[2500], [2500]]);
    const [firstSend, secondSend] = clienteMocks.sendText.mock.invocationCallOrder;
    const [firstPause] = clienteMocks.sleep.mock.invocationCallOrder;
    expect(firstSend).toBeLessThan(firstPause);
    expect(firstPause).toBeLessThan(secondSend);
    expect(statePatches()).toEqual([]);
  });
});

describe('T1–T4 · sendPilotoTemplateToClient: validaciones antes de enviar', () => {
  it('T1 · sin perfil del piloto → CLIENTE_NO_EN_PILOTO (404) y no se envía nada', async () => {
    await expect(sendPilotoTemplateToClient({ waId: WAID, template: STREAK_TEMPLATE })).rejects.toMatchObject({ code: 'CLIENTE_NO_EN_PILOTO', status: 404 });
    expect(clienteMocks.sendTemplate).not.toHaveBeenCalled();
  });

  it('T2 · perfil sin crédito activo → CREDITO_NO_ENCONTRADO (404)', async () => {
    withCatalog({ clientes: [PILOTO], credits: [{ ...CREDIT, activo: false }] });
    await expect(sendPilotoTemplateToClient({ waId: WAID, template: STREAK_TEMPLATE })).rejects.toMatchObject({ code: 'CREDITO_NO_ENCONTRADO', status: 404 });
  });

  it('T3 · un error del mapper (monto vacío) sube antes de enviar', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await expect(sendPilotoTemplateToClient({ waId: WAID, template: { ...STREAK_TEMPLATE, amount: '' } })).rejects.toMatchObject({ code: 'MONTO_INVALIDO' });
    expect(clienteMocks.sendTemplate).not.toHaveBeenCalled();
  });

  it('T4 · gancho del nivel 2 sin su imagen (aunque el 1 tenga) → 409 FALTA_IMAGEN_NIVEL con el nivel, sin subir ni enviar', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await givenLevelImage({ number: 1, extension: 'png' });
    await expect(sendPilotoTemplateToClient({ waId: WAID, template: GANCHO })).rejects.toMatchObject({
      code: 'FALTA_IMAGEN_NIVEL', status: 409, message: 'Falta la imagen del nivel 2: súbela en 🔥 Piloto → Niveles del cliente antes de mandar el gancho.'
    });
    expect(clienteMocks.uploadImageMedia).not.toHaveBeenCalled();
    expect(clienteMocks.sendTemplate).not.toHaveBeenCalled();
  });
});

describe('T5–T9 · sendPilotoTemplateToClient: envío y registro', () => {
  it('T6/T9 · manda la plantilla armada con los datos del piloto y la guarda en el historial con sus variables', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });

    const saved = await sendPilotoTemplateToClient({ waId: WAID, template: STREAK_TEMPLATE });

    expect(clienteMocks.sendTemplate).toHaveBeenCalledWith({ to: WAID, template: { name: 'streak_alert', bodyParams: STREAK_BODY_PARAMS, headerText: 'ANA' } });
    expect(savedMessages()).toMatchObject([
      { waId: WAID, text: STREAK_PREVIEW, type: 'template', messageId: OUT_IDS.template, metadata: { template: 'streak_alert', variables: STREAK_BODY_PARAMS } }
    ]);
    expect(saved).toEqual(savedMessages()[0]);
  });

  it.each([
    {
      template: { name: 'faltan_dos_dias_pago_racha', amount: '1500', dueDate: '', benefit: 'un límite más alto' },
      sent: { name: 'faltan_dos_dias_pago_racha', bodyParams: ['ANA', '1,500', '4', 'un límite más alto'] }
    },
    {
      template: { name: 'due_date_action', amount: '1500', dueDate: 'hoy, jue 29 oct', benefit: '' },
      sent: { name: 'due_date_action', bodyParams: ['RUIZ LOPEZ ANA MARIA', '$1,500', 'hoy, jue 29 oct', '4'] }
    }
  ] as const)('$sent.name · se manda con su nombre de Meta y sus variables, sin encabezado', async ({ template, sent }) => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await sendPilotoTemplateToClient({ waId: WAID, template });
    expect(clienteMocks.sendTemplate).toHaveBeenCalledWith({ to: WAID, template: sent });
  });

  it('T5 · gancho con la imagen de su nivel (2) → la sube en cada envío (bytes del archivo) y la guarda en el historial', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await givenLevelImage({ number: 2, extension: 'jpg' });

    await sendPilotoTemplateToClient({ waId: WAID, template: GANCHO });

    expect(clienteMocks.uploadImageMedia).toHaveBeenCalledWith({ buffer: GANCHO_BYTES, filename: 'nivel-2.jpg', mimeType: 'image/jpeg' });
    expect(clienteMocks.sendTemplate).toHaveBeenCalledWith({ to: WAID, template: {
      name: 'prox_credito_gancho',
      bodyParams: GANCHO_BODY_PARAMS,
      headerImageId: 'media-gancho-1'
    } });
    expect(savedMessages()).toMatchObject([
      { text: GANCHO_PREVIEW, type: 'template', mimeType: 'image/jpeg', metadata: { template: 'prox_credito_gancho', variables: GANCHO_BODY_PARAMS } }
    ]);
    expect(String(savedMessages()[0]?.mediaUrl).startsWith('/uploads/piloto/niveles/nivel-2.jpg?v=')).toBe(true);
  });

  // spec-55 E2 (orden cupo → claim → subida → envío; "Status del manual cuando falla la subida"): si WhatsApp no recibe
  // la imagen, ningún mensaje sale → 502 SUBIDA_IMAGEN_FALLO.
  it('T5b · la subida de la imagen falla → 502 SUBIDA_IMAGEN_FALLO, sin mandar la plantilla', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await givenLevelImage({ number: 2, extension: 'jpg' });
    clienteMocks.uploadImageMedia.mockRejectedValue(new Error('socket hang up'));
    await expect(sendPilotoTemplateToClient({ waId: WAID, template: GANCHO })).rejects.toMatchObject({
      status: 502, code: 'SUBIDA_IMAGEN_FALLO', message: 'No se pudo subir la imagen a WhatsApp'
    });
    expect(clienteMocks.sendTemplate).not.toHaveBeenCalled();
  });

  it('T7 · Meta rechaza (cuerpo de Graph) → PilotoError con su código y detalle; rareza #19 (arreglada en E2): warn del logger, sin console', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    clienteMocks.sendTemplate.mockRejectedValue(metaRejection({ code: 132001, message: 'template name does not exist' }));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const stderrLines: string[] = [];
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
      stderrLines.push(String(chunk));
      return true;
    });

    await expect(sendPilotoTemplateToClient({ waId: WAID, template: STREAK_TEMPLATE })).rejects.toMatchObject({ code: 'META_PLANTILLA_NO_EXISTE', status: 409 });
    expect(consoleError).not.toHaveBeenCalled();
    expect(stderrLines.map((line) => parseJson(line))).toMatchObject([
      {
        level: 'warn',
        module: 'piloto',
        message: 'Meta rechazó la plantilla del piloto',
        template: 'streak_alert',
        code: 'META_PLANTILLA_NO_EXISTE',
        detail: '#132001 template name does not exist'
      }
    ]);
    expect(savedMessages()).toEqual([]);
  });

  it('T7b · el operador ve en el panel el texto del error más lo que respondió Meta', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    clienteMocks.sendTemplate.mockRejectedValue(metaRejection({ code: 132000, message: 'number of parameters does not match' }));
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    await expect(sendPilotoTemplateToClient({ waId: WAID, template: STREAK_TEMPLATE })).rejects.toMatchObject({
      code: 'META_VARIABLES_NO_COINCIDEN',
      status: 409,
      message: 'Meta rechazó la plantilla: sus variables (encabezado o cuerpo) no coinciden con las que mandamos — Meta: #132000 number of parameters does not match'
    });
  });

  it('T8b · error de axios sin respuesta de Meta (red, timeout) sube tal cual (500)', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    const timeout = metaTimeout();
    clienteMocks.sendTemplate.mockRejectedValue(timeout);
    await expect(sendPilotoTemplateToClient({ waId: WAID, template: STREAK_TEMPLATE })).rejects.toBe(timeout);
    expect(savedMessages()).toEqual([]);
  });

  // spec-12 ronda 5b, aprobado por WD (2026-12-07: "okay, esta bien, mandalo, haganlo con zod"): el error de Meta se
  // valida con Zod. Un cuerpo de forma rara es falla nuestra: sube el error original (500) y el detalle va al log, sin el
  // cuerpo. Antes un campo de tipo equivocado o un `error` de texto/número salía PilotoError META_RECHAZO (409); `error`
  // null o un cuerpo HTML ya subían como 500, ahora además dejan el warn.
  it.each([
    { label: 'code como texto', data: { error: { code: 'abc', message: 'algo raro' } } },
    { label: 'message como número', data: { error: { code: 132000, message: 404 } } },
    { label: 'error de texto en vez de objeto', data: { error: 'algo raro' } },
    { label: 'error numérico en vez de objeto', data: { error: 404 } },
    { label: 'error null', data: { error: null } },
    { label: 'cuerpo HTML de un proxy', data: '<html>algo raro</html>' }
  ])('Meta rechaza con un cuerpo de forma rara ($label) → sube el error original, warn sin el cuerpo y nada guardado', async ({ data }) => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    const rejection = metaRejectionWithBody({ data });
    clienteMocks.sendTemplate.mockRejectedValue(rejection);
    const stderrLines: string[] = [];
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => stderrLines.push(String(chunk)) > 0);
    await expect(sendPilotoTemplateToClient({ waId: WAID, template: STREAK_TEMPLATE })).rejects.toBe(rejection);
    expect(stderrLines.map((line) => parseJson(line))).toMatchObject([{ level: 'warn', issues: expect.any(Array) }]);
    expect(stderrLines.filter((line) => line.includes('algo raro') || line.includes('"404"'))).toStrictEqual([]);
    expect(savedMessages()).toEqual([]);
  });

  it('datos del cliente: con límite 0 en su perfil del piloto, el gancho no se arma (409) y no se sube imagen ni se envía', async () => {
    withCatalog({ clientes: [{ ...PILOTO, limite: 0 }], credits: [CREDIT] });
    await expect(sendPilotoTemplateToClient({ waId: WAID, template: GANCHO })).rejects.toMatchObject({ code: 'RENOVACION_NO_AUTORIZADA', status: 409 });
    expect(clienteMocks.uploadImageMedia).not.toHaveBeenCalled();
    expect(clienteMocks.sendTemplate).not.toHaveBeenCalled();
  });

  it('T8 · otro error (red) sube tal cual', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    const networkError = new Error('socket hang up');
    clienteMocks.sendTemplate.mockRejectedValue(networkError);
    await expect(sendPilotoTemplateToClient({ waId: WAID, template: STREAK_TEMPLATE })).rejects.toBe(networkError);
  });

  it('rareza #21 (corrige el inventario): se envía con el waId tal cual llega, pero el historial lo guarda normalizado', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await sendPilotoTemplateToClient({ waId: WAID_521, template: STREAK_TEMPLATE });
    expect(clienteMocks.sendTemplate.mock.calls[0][0].to).toBe(WAID_521);
    expect(savedMessages()[0].waId).toBe(WAID);
  });
});

describe('S1–S2 · consultas del piloto', () => {
  it('S1 · findClienteCreditoByWaId normaliza ("521…" con espacios) y busca solo perfiles activos', async () => {
    withCatalog({ clientes: [PILOTO] });
    expect(await findClienteCreditoByWaId({ waId: ` ${WAID_521} ` })).toEqual(PILOTO);
    expect(clienteMocks.clienteCreditoFindOne).toHaveBeenCalledWith({ waId: WAID, activo: true });
  });

  it('S2 · sin perfil no consulta Créditos; con perfil trae su crédito o null', async () => {
    expect(await findClienteWithCredit({ waId: WAID })).toEqual({ cliente: null, credit: null });
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();

    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    expect(await findClienteWithCredit({ waId: WAID })).toEqual({ cliente: PILOTO, credit: CREDIT });

    withCatalog({ clientes: [PILOTO], credits: [] });
    expect(await findClienteWithCredit({ waId: WAID })).toEqual({ cliente: PILOTO, credit: null });
  });
});

describe('S3 · loadClientesCreditoFromCsv', () => {
  const validRow = { numeroCredito: '000123', waId: WAID_521, limite: '8000', plazos: '4|8' };
  const otherValidRow = { numeroCredito: '000456', waId: '525598765432', limite: '5000', plazos: '4' };
  const WAID_INVALID = 'waId inválido (usa 52 + 10 dígitos)';

  // spec-16 "Inventario: decisiones del Arquitecto" (2): el teléfono solo ya no hace piloto; esa fila es solo del catálogo.
  it.each([
    ['sin columnas del piloto (aunque traigan teléfono) → se ignoran', [{ numeroCredito: '1' }, { numeroCredito: '2', waId: 'abc' }], 0, []],
    ['del piloto con teléfono inválido → "waId inválido"', [{ numeroCredito: '2', waId: 'abc', limite: '5000', plazos: '4' }], 1, [{ fila: 0, motivo: WAID_INVALID }]]
  ])('filas %s; sin perfiles válidos no toca BD', async (_label, rows, omitidos, errores) => {
    const result = await loadClientesCreditoFromCsv({ rows });
    expect(result).toEqual({ recibidos: omitidos, insertados: 0, actualizados: 0, omitidos, errores });
    expect(clienteMocks.clienteCreditoBulkWrite).not.toHaveBeenCalled();
  });

  it('perfiles válidos → un bulkWrite sin orden con upsert por waId normalizado; conteos de BD', async () => {
    clienteMocks.clienteCreditoBulkWrite.mockResolvedValue({ upsertedCount: 1, modifiedCount: 0 });
    const result = await loadClientesCreditoFromCsv({ rows: [validRow] });
    expect(clienteMocks.clienteCreditoBulkWrite).toHaveBeenCalledWith(
      [{ updateOne: { filter: { waId: WAID }, update: { $set: { numeroCredito: '000123', limite: 8000, plazos: [4, 8] } }, upsert: true, setDefaultsOnInsert: true } }],
      { ordered: false }
    );
    expect(result).toEqual({ recibidos: 1, insertados: 1, actualizados: 0, omitidos: 0, errores: [] });
  });

  it('rareza #20 (arreglada en E1): BD rechaza una fila → la carga sigue y se reporta en su fila ORIGINAL del CSV', async () => {
    // Operaciones: [fila 0, fila 2] (la fila 1 se rechaza antes); BD rechaza la operación 1 → fila 2 del CSV.
    clienteMocks.clienteCreditoBulkWrite.mockRejectedValue(
      bulkWriteFailure({ upsertedCount: 1, modifiedCount: 0, writeErrors: [{ index: 1, errmsg: 'E11000 duplicate key' }] })
    );
    const result = await loadClientesCreditoFromCsv({ rows: [validRow, { numeroCredito: '2', waId: 'abc', limite: '5000', plazos: '4' }, otherValidRow] });

    expect(result).toMatchObject({ recibidos: 3, insertados: 1, actualizados: 0, omitidos: 2 });
    expect(result.errores).toHaveLength(2);
    expect(result.errores).toEqual(
      expect.arrayContaining([
        { fila: 1, motivo: WAID_INVALID },
        { fila: 2, motivo: 'E11000 duplicate key' }
      ])
    );
  });

  it('rareza #20: una fila rechazada sin mensaje de BD → "Error al escribir en la base de datos"', async () => {
    clienteMocks.clienteCreditoBulkWrite.mockRejectedValue(
      bulkWriteFailure({ upsertedCount: 0, modifiedCount: 0, writeErrors: [{ index: 0, errmsg: '' }] })
    );
    const result = await loadClientesCreditoFromCsv({ rows: [validRow] });
    expect(result.errores).toEqual([{ fila: 0, motivo: 'Error al escribir en la base de datos' }]);
  });

  it.each([
    ['red / BD caída', new Error('connection lost')],
    ['MongoBulkWriteError sin filas rechazadas', bulkWriteFailure({ upsertedCount: 0, modifiedCount: 0, writeErrors: [] })]
  ])('%s → sube tal cual (§9)', async (_label, failure) => {
    clienteMocks.clienteCreditoBulkWrite.mockRejectedValue(failure);
    await expect(loadClientesCreditoFromCsv({ rows: [validRow] })).rejects.toBe(failure);
  });
});

describe('S4 · findCreditByNumber', () => {
  it('busca el crédito activo por sus dígitos', async () => {
    withCatalog({ credits: [CREDIT] });
    expect(await findCreditByNumber({ numeroCredito: 'CR-000.123' })).toEqual(CREDIT);
    expect(clienteMocks.creditFindOne).toHaveBeenCalledWith({ numeroCredito: '000123', activo: true });
  });

  it.each(['', 'abc'])('%j (sin dígitos) → null sin consultar BD', async (numeroCredito) => {
    expect(await findCreditByNumber({ numeroCredito })).toBeNull();
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();
  });

  it('los ceros a la izquierda cuentan ("123" no encuentra "000123"; se revisa con la regla de 6 dígitos, rareza #3)', async () => {
    withCatalog({ credits: [CREDIT] });
    expect(await findCreditByNumber({ numeroCredito: '123' })).toBeNull();
  });
});
