// Arnés de los tests del flujo de prospectos (spec-11 y spec-12, proyecto vitest "prospectos"): fija cómo está guardado el
// prospecto y la cobertura activa, simula lo que manda (botón, texto, media, ubicación, palabra de campaña) por las
// tres entradas reales del flujo y lee lo que mandó el bot EN ORDEN. Las escrituras se revisan con el filtro y el
// update literales que declaró el Implementador (spec-11 "Contrato" en su mensaje a Tests).
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { enterProspectFlow, handleProspectFlow, handleProspectLocation } from '../../flows/prospect.flow.js';
import type { FlowStepResult } from '../../types/flow.types.js';
import type { ProspectMediaInput } from '../../types/prospectApplication.types.js';
import { coverageDb, resetCoverageDb } from './coverageDbMocks.js';
import { prospectMocks, resetProspectMocks } from './prospectFlowMocks.js';
import { PROSPECT_OPTS, PROSPECT_WAID } from './prospectSeeds.js';
import type {
  ExpectedAdvanceInput,
  ExpectedFinishInput,
  GivenCoverageInput,
  GivenFilesInput,
  GivenNowInput,
  GivenProspectInput,
  GivenWriteInput,
  OrderedSend,
  SendMediaInput,
  SentMessage,
  ShareLocationInput,
  TapButtonInput,
  TypeTextInput
} from './prospectTest.types.js';

beforeEach(() => {
  resetProspectMocks();
  resetCoverageDb();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  // vitest 4 (spec-39): el espía de la consola se restaura; si no, el del caso siguiente lo reusa y acumula.
  vi.restoreAllMocks();
});

/** Fija "ahora" (solo el reloj de `Date`; las promesas y timers siguen reales). */
export function givenNow(input: GivenNowInput): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(input.iso));
}

/** Cómo está guardado el prospecto cuando llega el mensaje. */
export function givenProspect(input: GivenProspectInput): void {
  prospectMocks.prospect.foundLean.mockResolvedValue(input.prospect);
}

/** Lo que devuelve la siguiente escritura atómica (avanzar o terminar). */
export function givenWriteReturns(input: GivenWriteInput): void {
  prospectMocks.prospect.updatedLean.mockResolvedValueOnce(input.prospect);
}

/** La cobertura activa que devuelve `loadActiveCoverage` (cada lista ya ordenada, como la da la BD). */
export function givenCoverage(input: GivenCoverageInput): void {
  coverageDb.state.listLean.mockResolvedValue(input.coverage.states);
  coverageDb.city.listLean.mockResolvedValue(input.coverage.cities);
  coverageDb.circle.listLean.mockResolvedValue(input.coverage.circles);
}

/** Entra por palabra de campaña o "información" (E27). */
export async function enterFlow(): Promise<void> {
  await enterProspectFlow({ waId: PROSPECT_WAID, opts: PROSPECT_OPTS });
}

/** Toca un botón o una opción de lista a medio flujo (E28). */
export async function tapButton(input: TapButtonInput): Promise<FlowStepResult> {
  return handleProspectFlow({
    waId: PROSPECT_WAID,
    opts: PROSPECT_OPTS,
    reply: { type: 'interactive', text: input.title, buttonId: input.buttonId, mediaUrl: undefined }
  });
}

/** Escribe texto a medio flujo (E28). */
export async function typeText(input: TypeTextInput): Promise<FlowStepResult> {
  return handleProspectFlow({ waId: PROSPECT_WAID, opts: PROSPECT_OPTS, reply: { type: 'text', text: input.text, buttonId: undefined, mediaUrl: undefined } });
}

/** Manda una foto a medio flujo (E28). */
export async function sendPhoto(): Promise<FlowStepResult> {
  return handleProspectFlow({ waId: PROSPECT_WAID, opts: PROSPECT_OPTS, reply: { type: 'image', text: '', buttonId: undefined, mediaUrl: undefined } });
}

/** Manda una foto o un documento ya descargado (spec-12: fotos del negocio y comprobante). */
export async function sendMedia(input: SendMediaInput): Promise<FlowStepResult> {
  return handleProspectFlow({
    waId: PROSPECT_WAID,
    opts: PROSPECT_OPTS,
    reply: { type: input.type, text: '', buttonId: undefined, mediaUrl: input.mediaUrl }
  });
}

/** Lo que hay en disco para cada archivo descargado (una ruta que no está → no se pudo leer). */
export function givenFiles(input: GivenFilesInput): void {
  prospectMocks.readProspectMedia.mockImplementation(({ mediaUrl }: ProspectMediaInput) => Promise.resolve(input.files[mediaUrl] ?? null));
}

/** Comparte una ubicación por WhatsApp (P0). */
export async function shareLocation(input: ShareLocationInput): Promise<boolean> {
  return handleProspectLocation({ waId: PROSPECT_WAID, opts: PROSPECT_OPTS, location: input.location });
}

/** Envíos de texto, botones y listas, cada uno revisado contra el teléfono y el número que contesta. */
function sentThroughMeta(): OrderedSend[] {
  const { sendText, sendButtons, sendList } = prospectMocks;
  const texts = sendText.mock.calls.map((call, index) => {
    expect(call).toStrictEqual([{ to: PROSPECT_WAID, text: expect.any(String), ...PROSPECT_OPTS }]);
    return { order: sendText.mock.invocationCallOrder[index], message: { kind: 'text', text: call[0].text } as const };
  });
  const buttons = sendButtons.mock.calls.map((call, index) => {
    expect(call).toStrictEqual([{ to: PROSPECT_WAID, bodyText: expect.any(String), buttons: expect.any(Array), ...PROSPECT_OPTS }]);
    return { order: sendButtons.mock.invocationCallOrder[index], message: { kind: 'buttons', body: call[0].bodyText, buttons: call[0].buttons } as const };
  });
  const lists = sendList.mock.calls.map((call, index) => {
    expect(call).toStrictEqual([{ to: PROSPECT_WAID, list: expect.any(Object), ...PROSPECT_OPTS }]);
    return { order: sendList.mock.invocationCallOrder[index], message: { kind: 'list', list: call[0].list } as const };
  });
  return [...texts, ...buttons, ...lists];
}

/** Todo lo que mandó el bot en este caso, en el orden en que salió. */
export function sentInOrder(): SentMessage[] {
  const { sendLocationRequestAndLog } = prospectMocks;
  const locations = sendLocationRequestAndLog.mock.calls.map((call, index) => {
    expect(call).toStrictEqual([{ waId: PROSPECT_WAID, body: expect.any(String), opts: PROSPECT_OPTS }]);
    return { order: sendLocationRequestAndLog.mock.invocationCallOrder[index], message: { kind: 'location', body: call[0].body } as const };
  });
  return [...sentThroughMeta(), ...locations].sort((a, b) => a.order - b.order).map((entry) => entry.message);
}

/** Avanzó de `from` a `to` con una sola escritura condicional (solo si seguía en `from` y en curso). */
export function expectAdvanced(input: ExpectedAdvanceInput): void {
  expect(prospectMocks.prospect.findOneAndUpdate).toHaveBeenCalledTimes(1);
  expect(prospectMocks.prospect.findOneAndUpdate).toHaveBeenCalledWith(
    { waId: PROSPECT_WAID, step: input.from, outcome: 'EN_CURSO' },
    { $set: { ...input.set, step: input.to }, $addToSet: { flags: { $each: [...(input.flags ?? [])] } } },
    { returnDocument: 'after' }
  );
}

/** Terminó desde `from` con su desenlace y la fecha de cierre, y la conversación regresó al bot normal. */
export function expectFinished(input: ExpectedFinishInput): void {
  expectAdvanced({ from: input.from, to: 'DONE', set: { ...input.set, outcome: input.outcome, finishedAt: expect.any(Date) }, flags: input.flags });
  expect(prospectMocks.updateConversationState).toHaveBeenCalledWith({ waId: PROSPECT_WAID, patch: { stage: 'start', lastIntent: 'SALUDO' } });
}

/** No se escribió nada en el prospecto. */
export function expectNoWrite(): void {
  expect(prospectMocks.prospect.findOneAndUpdate).not.toHaveBeenCalled();
}

/**
 * La conversación quedó marcada como "va en el flujo de prospectos" (para que la escalera lo enrute) y sin los datos de
 * otro flujo (`slots` vacíos: un solo flujo activo, WD spec-11).
 */
export function expectMarkedInFlow(): void {
  expect(prospectMocks.updateConversationState).toHaveBeenCalledWith({ waId: PROSPECT_WAID, patch: { stage: 'PROSPECTO', lastIntent: 'PROSPECTO', slots: {} } });
}
