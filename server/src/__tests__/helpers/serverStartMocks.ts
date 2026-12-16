// Frontera falsa del arranque del server (src/index.ts, línea base de spec-14 A4a ronda 3): la BD, la siembra de
// palabras de campaña, el worker del webhook y la app Express. Los `vi.mock` están en setup/serverStart.setup.ts. Este
// archivo NO importa código de la app.
import { vi } from 'vitest';

/** Un `vi.fn` por pieza que arranca index.ts. */
export const serverStart = {
  connectDB: vi.fn(),
  // spec-61: las carpetas de media al arrancar (sin tocar disco en los tests).
  ensureMediaFolders: vi.fn(),
  seedCampaignKeywords: vi.fn(),
  seedLoyaltyLevels: vi.fn(),
  // spec-50 E1: carga los días agregados y quitados del calendario (si falla, el server no arranca).
  loadCalendarOverrides: vi.fn(),
  startWebhookWorker: vi.fn(),
  startAsesorSweep: vi.fn(),
  // spec-17: el worker de eventos a Meta (síncrono: solo programa o avisa que está apagado).
  startMetaEventsWorker: vi.fn(),
  // spec-20: el barrido de fotos faltantes (su primera pasada nunca lanza).
  startProspectPhotosSweep: vi.fn(),
  // spec-53: el barrido de recordatorios a prospectos atorados (su primera pasada nunca lanza, como el de fotos).
  startProspectReminderSweep: vi.fn(),
  // spec-33: el barrido de la racha automática (síncrono: solo programa, sin pasada al arrancar).
  startCreditStreakSweep: vi.fn(),
  // spec-34: la limpieza diaria de prospectos inactivos (síncrona: solo programa o avisa que está apagada).
  startProspectPurgeSweep: vi.fn(),
  // spec-50 E3: el barrido de recordatorios de pago (guarda desde qué día aplica y programa; sin pasada al arrancar).
  startPaymentReminderSweep: vi.fn(),
  // spec-23: el aviso "IA activada" / "IA desactivada" al arrancar.
  logAiRouterStatus: vi.fn(),
  listen: vi.fn(),
  createApp: vi.fn(() => ({ listen: serverStart.listen }))
};

/** Cada caso arranca con todo respondiendo bien y `listen` llamando a su callback. */
export function resetServerStart(): void {
  for (const fake of Object.values(serverStart)) fake.mockReset();
  serverStart.connectDB.mockResolvedValue(undefined);
  serverStart.ensureMediaFolders.mockResolvedValue(undefined);
  serverStart.seedCampaignKeywords.mockResolvedValue(undefined);
  serverStart.seedLoyaltyLevels.mockResolvedValue(undefined);
  serverStart.loadCalendarOverrides.mockResolvedValue(undefined);
  serverStart.startWebhookWorker.mockResolvedValue(undefined);
  serverStart.startAsesorSweep.mockResolvedValue(undefined);
  serverStart.startMetaEventsWorker.mockReturnValue(undefined);
  serverStart.startProspectPhotosSweep.mockResolvedValue(undefined);
  serverStart.startProspectReminderSweep.mockResolvedValue(undefined);
  serverStart.startCreditStreakSweep.mockReturnValue(undefined);
  serverStart.startProspectPurgeSweep.mockReturnValue(undefined);
  serverStart.startPaymentReminderSweep.mockResolvedValue(undefined);
  serverStart.logAiRouterStatus.mockReturnValue(undefined);
  serverStart.listen.mockImplementation((_port: number, onListening: () => void) => onListening());
  serverStart.createApp.mockImplementation(() => ({ listen: serverStart.listen }));
}
