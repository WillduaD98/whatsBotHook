// Arranque del server (src/index.ts). Fuente: spec-14 "Ronda 3, arranque (decisión del Arquitecto)":
// - Orden: conecta la BD → siembra las palabras de campaña → arranca el worker del webhook (con await: recupera los
//   eventos a medias antes de recibir webhooks) → arranca el barrido de la cola de atención (primera pasada) → crea la
//   app → escucha en env.PORT. Antes de la ronda 3 (línea base) no había barrido.
// - Si algo falla al arrancar (el worker o el barrido): log de error y el proceso sale con código 1; no se escucha.
// - Apagado: no se agregan manejadores de SIGTERM / SIGINT.
// Frontera falsa: setup/serverStart.setup.ts (proyecto vitest "arranque").
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetServerStart, serverStart } from './helpers/serverStartMocks.js';

/** El `process.exit` real, para restaurarlo después de cada caso. */
const REAL_EXIT = process.exit;

/** Carga index.ts desde cero (arranca solo al importarse) y deja correr su promesa. */
async function startServer(): Promise<void> {
  vi.resetModules();
  await import('../index.js');
  await vi.waitFor(() => expect(serverStart.connectDB).toHaveBeenCalled());
  await new Promise((resolve) => setImmediate(resolve));
}

beforeEach(() => {
  resetServerStart();
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  Object.defineProperty(process, 'exit', { value: REAL_EXIT, configurable: true, writable: true });
  vi.restoreAllMocks();
});

describe('arranque del server (hoy)', () => {
  // spec-17 "Bordes fijados por Tests" (3): el worker de eventos a Meta va después del barrido y antes de la app.
  // spec-20 "Diseño B": el barrido de fotos arranca donde arranca asesorSweep (después de él).
  // spec-33: el barrido de la racha se programa después de los eventos a Meta y antes de la app (sin pasada al arrancar).
  // spec-34: la limpieza de prospectos se programa después de la racha y antes de la app (no frena el arranque).
  it('BD → siembra → worker → barrido → barrido de fotos → eventos a Meta → racha → limpieza → app → escucha, en ese orden', async () => {
    await startServer();
    const order = [
      serverStart.connectDB, serverStart.seedCampaignKeywords, serverStart.startWebhookWorker, serverStart.startAsesorSweep,
      serverStart.startProspectPhotosSweep, serverStart.startMetaEventsWorker, serverStart.startCreditStreakSweep,
      serverStart.startProspectPurgeSweep, serverStart.createApp, serverStart.listen
    ]
      .map((fake) => fake.mock.invocationCallOrder[0] ?? Number.NaN);
    expect(order).toStrictEqual([...order].sort((a, b) => a - b));
    expect(order.every((value) => Number.isFinite(value))).toBe(true);
    expect(serverStart.listen).toHaveBeenCalledWith(3000, expect.any(Function));
    // spec-23 "Aprobado por WD para construir": al arrancar se avisa UNA vez si la IA está activada o no.
    expect(serverStart.logAiRouterStatus).toHaveBeenCalledTimes(1);
  });

  // spec-53: el barrido de recordatorios a prospectos atorados arranca (una vez) y el server escucha. Su lugar en el orden
  // no es regla de negocio (Arquitecto): no se fija.
  it('arranca el barrido de recordatorios a prospectos atorados', async () => {
    await startServer();
    expect([serverStart.startProspectReminderSweep.mock.calls.length, serverStart.listen.mock.calls.length]).toStrictEqual([1, 1]);
  });

  // spec-50 E1: el calendario (días agregados y quitados) se carga antes de escuchar; con uno incompleto se contarían mal
  // los atrasos, así que si falla el server no arranca.
  // spec-50 E3: el barrido de recordatorios de pago arranca (una vez) y el server escucha. Su lugar en el orden no es
  // regla de negocio (Arquitecto, spec-53): no se fija.
  it('arranca el barrido de recordatorios de pago', async () => {
    await startServer();
    expect([serverStart.startPaymentReminderSweep.mock.calls.length, serverStart.listen.mock.calls.length]).toStrictEqual([1, 1]);
  });

  // spec-55 E1: al arrancar se siembran los niveles iniciales (si el catálogo está vacío, lo decide el service) y el
  // server escucha. Su lugar en el orden no es regla de negocio (Arquitecto, spec-53): no se fija.
  it('siembra los niveles iniciales una vez', async () => {
    await startServer();
    expect([serverStart.seedLoyaltyLevels.mock.calls.length, serverStart.listen.mock.calls.length]).toStrictEqual([1, 1]);
  });

  // spec-61 ("Bordes de Tests" 5): al arrancar se crean las carpetas de media (la privada y las 4 de marketing); sin
  // MEDIA_ROOT, las de siempre. Su lugar en el orden no se fija.
  it('crea las carpetas de media una vez, con la privada y las 4 subcarpetas públicas', async () => {
    await startServer();
    const { serverRoot } = await import('../config/roots.js');
    expect(serverStart.ensureMediaFolders.mock.calls).toStrictEqual([[{
      privateMediaPath: `${serverRoot}/storage/private-media`, uploadsPath: `${serverRoot}/public/uploads`, publicSubdirs: ['broadcast', 'template', 'weekly-tip', 'piloto']
    }]]);
  });

  it('carga el calendario una vez antes de escuchar', async () => {
    await startServer();
    expect(serverStart.loadCalendarOverrides).toHaveBeenCalledTimes(1);
    expect(serverStart.loadCalendarOverrides.mock.invocationCallOrder[0]).toBeLessThan(serverStart.listen.mock.invocationCallOrder[0] ?? 0);
  });

  it.each([
    ['el calendario', () => serverStart.loadCalendarOverrides.mockRejectedValue(new Error('Mongo caído'))],
    // spec-50 E3 R1 (F2): si no se puede leer el día de arranque de los recordatorios de pago, el server no arranca.
    ['el día de arranque de los recordatorios de pago', () => serverStart.startPaymentReminderSweep.mockRejectedValue(new Error('Mongo caído'))],
    // spec-55 E1 ("Siembra al arrancar", Arquitecto): si la siembra de niveles falla con algo que no es el 11000, el server no arranca.
    ['la siembra de los niveles', () => serverStart.seedLoyaltyLevels.mockRejectedValue(new Error('Mongo caído'))],
    ['el worker', () => serverStart.startWebhookWorker.mockRejectedValue(new Error('Mongo caído'))],
    ['el barrido (primera pasada)', () => serverStart.startAsesorSweep.mockRejectedValue(new Error('Mongo caído'))]
  ])('falla %s al arrancar → no escucha y sale con código 1', async (_label, fail) => {
    fail();
    // process.exit se sustituye por un registro (`vi.fn`) para que vitest no salga; no lanza, porque index.ts lo llama
    // dentro de su `.catch` y un error ahí quedaría como rechazo sin atrapar. Se reemplaza la propiedad (y se restaura
    // en afterEach) en lugar de `vi.spyOn`, cuyo tipo exige una función que nunca regresa.
    const exitCalls = vi.fn();
    Object.defineProperty(process, 'exit', { value: exitCalls, configurable: true, writable: true });
    await startServer();
    await vi.waitFor(() => expect(exitCalls).toHaveBeenCalledWith(1));
    expect(serverStart.listen).not.toHaveBeenCalled();
  });

  // spec-61: si el disco no deja crear las carpetas de media, el server no arranca (antes de llegar a la BD, así que no
  // se espera a connectDB como en los demás casos).
  it('falla crear las carpetas de media → no escucha y sale con código 1', async () => {
    serverStart.ensureMediaFolders.mockRejectedValue(new Error('EACCES'));
    const exitCalls = vi.fn();
    Object.defineProperty(process, 'exit', { value: exitCalls, configurable: true, writable: true });
    vi.resetModules();
    await import('../index.js');
    await vi.waitFor(() => expect(exitCalls).toHaveBeenCalledWith(1));
    expect(serverStart.listen).not.toHaveBeenCalled();
  });

  it('no registra manejadores de apagado (SIGTERM / SIGINT)', async () => {
    const before = [process.listenerCount('SIGTERM'), process.listenerCount('SIGINT')];
    await startServer();
    expect([process.listenerCount('SIGTERM'), process.listenerCount('SIGINT')]).toStrictEqual(before);
  });
});
