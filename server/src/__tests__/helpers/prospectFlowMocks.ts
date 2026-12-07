// Frontera falsa del flujo de prospectos (spec-11, proyecto vitest "prospectos"): el modelo `Prospect` (solo las
// operaciones que declaró el Implementador: `findOne(...).lean()`, `findOneAndUpdate(...).lean()`, `exists` y
// `updateOne`), la lectura de los archivos que manda (spec-12: fotos y comprobante), los envíos de
// WhatsApp (`sendText`, `sendButtons`, `sendList`), el envío de "pedir ubicación" (T7/T7b) y los dos usos de
// context.service (marca de la conversación e historial). La cobertura activa usa la BD falsa de spec-10
// (helpers/coverageDbMocks.ts). Flujo, service, mappers y `_shared` corren REALES encima. Este archivo NO importa
// código de la app: el setup lo carga dentro de `vi.hoisted`, así setup y tests comparten cada `vi.fn`.
import { vi } from 'vitest';
import type { ExistingProspectRef } from './prospectTest.types.js';

/** messageId que "devuelve" Meta en cada envío. */
export const OUT_MESSAGE_ID = 'wamid.OUT-PROSPECT';

/**
 * `Prospect.findOne(filtro).lean()`, `Prospect.findOneAndUpdate(filtro, update, opciones).lean()` y, desde spec-12,
 * `Prospect.exists(filtro)` (¿la foto ya está en otra solicitud?) y `Prospect.updateOne(filtro, update)` (marca
 * FOTO_REPETIDA y PASO_A_PERSONA).
 */
function createProspectModelFake() {
  const fake = {
    foundLean: vi.fn(),
    updatedLean: vi.fn(),
    findOne: vi.fn((_filter: object) => ({ lean: fake.foundLean })),
    findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => ({ lean: fake.updatedLean })),
    exists: vi.fn((_filter: object): Promise<ExistingProspectRef> => Promise.resolve(null)),
    updateOne: vi.fn((_filter: object, _update: object) => Promise.resolve({ acknowledged: true }))
  };
  return fake;
}

/** Un `vi.fn` por operación de frontera del flujo. */
export const prospectMocks = {
  prospect: createProspectModelFake(),
  sendText: vi.fn(),
  sendButtons: vi.fn(),
  sendList: vi.fn(),
  sendLocationRequestAndLog: vi.fn(),
  readProspectMedia: vi.fn(),
  updateConversationState: vi.fn(),
  saveOutgoingMessage: vi.fn()
};

/** Módulo falso de models/Prospect.ts. */
export const fakeProspectModule = { Prospect: prospectMocks.prospect };
/** Módulo falso de services/whatsapp.service.ts (solo los envíos que usa el flujo). */
export const fakeWhatsappModule = {
  sendText: prospectMocks.sendText,
  sendButtons: prospectMocks.sendButtons,
  sendList: prospectMocks.sendList
};
/** Módulo falso de flows/prospectLocationRequest.flow.ts (envío de "pedir ubicación"; su forma la decide el Arquitecto). */
export const fakeLocationRequestModule = { sendLocationRequestAndLog: prospectMocks.sendLocationRequestAndLog };
/** Módulo falso de services/prospectMedia.service.ts (lectura del archivo ya descargado en la carpeta privada). */
export const fakeProspectMediaModule = { readProspectMedia: prospectMocks.readProspectMedia };
/** Módulo falso de services/context.service.ts (lo que el flujo usa de él). */
export const fakeContextModule = {
  updateConversationState: prospectMocks.updateConversationState,
  saveOutgoingMessage: prospectMocks.saveOutgoingMessage
};

/** Cada caso arranca sin prospecto guardado, sin escrituras que coincidan y con Meta aceptando cada envío. */
export function resetProspectMocks(): void {
  for (const fake of Object.values(prospectMocks.prospect)) fake.mockReset();
  prospectMocks.prospect.foundLean.mockResolvedValue(null);
  prospectMocks.prospect.updatedLean.mockResolvedValue(null);
  prospectMocks.prospect.exists.mockImplementation((): Promise<ExistingProspectRef> => Promise.resolve(null));
  prospectMocks.prospect.updateOne.mockImplementation(() => Promise.resolve({ acknowledged: true }));
  prospectMocks.readProspectMedia.mockReset();
  prospectMocks.readProspectMedia.mockResolvedValue(null);
  for (const send of [prospectMocks.sendText, prospectMocks.sendButtons, prospectMocks.sendList]) {
    send.mockReset();
    send.mockResolvedValue({ messages: [{ id: OUT_MESSAGE_ID }] });
  }
  for (const other of [prospectMocks.sendLocationRequestAndLog, prospectMocks.updateConversationState, prospectMocks.saveOutgoingMessage]) {
    other.mockReset();
    other.mockResolvedValue(undefined);
  }
}
