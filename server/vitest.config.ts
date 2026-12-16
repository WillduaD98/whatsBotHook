import { configDefaults, defineConfig } from 'vitest/config';

// Un proyecto por grupo de tests con su preparación compartida (spec-03c): los `vi.mock` de setupFiles aplican a
// cada archivo del proyecto, así ningún archivo repite el bloque. Cada test cae en UN solo proyecto.
// incomingMessage.mapper.test.ts es puro: queda en "unit".
const ESCALERA_TESTS = ['src/__tests__/incomingMessage.{text,buttons,prep,campaign,funnel,unknown,ai,blocked,closed,mediaQuota,inboundLimit,reminderClock}.test.ts'];
const CLIENTES_TESTS = [
  'src/__tests__/cliente.flow.*.test.ts',
  'src/__tests__/piloto.services.test.ts',
  'src/__tests__/paymentProof{,Portfolio,Rejected,List,Discard}.routes.test.ts',
  // spec-08: controllers del panel que se quedan y flows de atención personalizada (spec-14 A4a)/menú, sobre la misma frontera falsa.
  'src/__tests__/{messages,messages.templates,messages.chatPage,conversations}.routes.test.ts',
  'src/__tests__/messages.paymentReminder.test.ts',
  // spec-18 B1: las rutas de la Cartera (el recordatorio sale por la misma frontera de WhatsApp).
  'src/__tests__/portfolio{,ReminderDays,Phone,Settled,NonWorkingDays,ReminderPrefs,NotSentReminders,ManualReminderLog}.routes.test.ts',
  'src/__tests__/{attention,attentionRejectedProof,mainMenu}.flow.test.ts',
  'src/__tests__/piloto.citas.routes.test.ts',
  // spec-56 E1b-1: el 409 de "carga de créditos en curso" en las rutas de escritura del panel.
  'src/__tests__/creditsUploadLock.routes.test.ts',
  // spec-55 E3b-2: la cotización de la renovación sobre el router real del piloto.
  'src/__tests__/renewalQuote.routes.test.ts',
  // spec-55 E1: el catálogo de niveles (service y rutas del panel 🔥 Piloto), con la BD falsa de niveles del setup.
  'src/__tests__/{loyaltyLevel.service,piloto.niveles.routes,renewalHook.manual.routes,renewalHook.service,clienteCredito.csvInsertOnly}.test.ts',
  // spec-12 ronda 5d: el flujo de renovación, sobre la misma frontera falsa.
  'src/__tests__/renovacion.flow.test.ts',
  // spec-55 E3c: el bot con una renovación en curso y su cambio de fecha.
  'src/__tests__/renovacion.openAppointment.flow.test.ts',
  // spec-12 ronda 5e: el menú de preguntas frecuentes, sobre la misma frontera falsa.
  'src/__tests__/faq.flow.test.ts'
];
// Catálogo de palabras de campaña (spec-06): service y rutas sobre la misma BD falsa; el entorno lo da app.setup.ts.
const CAMPANAS_TESTS = ['src/__tests__/campaignKeyword.{service,routes}.test.ts'];
// Cobertura configurable (spec-10): rutas /api/coverage/* sobre el router real de /api y la BD falsa de cobertura.
const COBERTURA_TESTS = ['src/__tests__/coverage.{auth,tree,states,cities,circles}.routes.test.ts'];
// Flujo de prospectos (spec-11): flujo, service y mappers reales sobre el modelo Prospect, la cobertura y los envíos falsos.
const PROSPECTOS_TESTS = ['src/__tests__/prospect.{entry,filter,coverage,calculator,application,openDays,submit,funnel,block,blockAttention,notEligible,visitChanged}.flow.test.ts'];
// Panel "Solicitudes por confirmar" (spec-12): rutas /api/prospects/* sobre el router real de /api, con los modelos,
// el envío de WhatsApp y el historial falsos.
const PANEL_PROSPECTOS_TESTS = ['src/__tests__/prospectPanel{,.confirmFailure,.funnel,.reschedule}.routes.test.ts'];
// Handler POST /webhook (spec-07): comparten la frontera falsa (cola, worker, estatus) y el servidor de prueba.
const WEBHOOK_TESTS = ['src/__tests__/webhookController{,.batch}.test.ts'];
// Rutas del tablero del embudo (spec-14 A1): router real de /api con los modelos del embudo y de las pestañas falsos.
const EMBUDO_TESTS = ['src/__tests__/funnel{.routes,.backfill.service,LeadDetail.routes,ConversationDetail.routes,AttentionTab.routes,StageChange.routes,LastMessage.routes,Application.routes,LeadDetail.reads.routes,Coverage.routes,Block.routes,BlockCascade.routes,BlockAttention.routes,PendingConfirmation.routes,LostReasons.routes,LostNotice.routes,VisitUndo.routes,Placed.routes}.test.ts', 'src/__tests__/panelRateLimit.routes.test.ts'];
// Cola de atención y su barrido (spec-14 A4a ronda 3): Conversation y node-cron falsos.
const BARRIDO_TESTS = ['src/__tests__/asesorSweep.service.test.ts'];
// Cartera y racha automática (spec-33): CreditPayment, ClienteCredito y node-cron falsos; services y mappers reales.
const CARTERA_TESTS = ['src/__tests__/{creditPayment,creditPaymentProof,creditStreak,creditStreakSweep,creditPaymentCsvCovered}.service.test.ts'];
// Limpieza de prospectos inactivos (spec-34): los modelos que lee o borra, la bandera del env, el borrado de archivos y
// node-cron falsos; services y mappers reales.
const LIMPIEZA_TESTS = ['src/__tests__/prospectPurge{.run,.exclusions,.preview,Sweep}.service.test.ts'];
// Arranque del server (spec-14 A4a ronda 3, línea base): index.ts real con la BD, la siembra, el worker y la app falsos.
const ARRANQUE_TESTS = ['src/__tests__/serverStart.test.ts'];
// Worker de la cola del webhook (spec-14, línea base): la cola en BD y el procesamiento del mensaje falsos.
const WORKER_TESTS = ['src/__tests__/webhookWorker{.service,Start.service}.test.ts'];
// Cambio de número y carga con el formato nuevo (spec-56 E1b-2): los seis modelos que toca y la sesión de mongoose
// falsos (helpers/creditNumberMigrationStore.ts); services, mappers, controller y upload reales.
const NUMERO_CLIENTE_TESTS = ['src/__tests__/{clientNumberMigration.service,clientNumberApply.routes,credits.preview,creditsUploadLock.service,clientNumberApplyLock.service,clientNumberTranslation.service,renewalCapture.service,clientNumberConfirm.routes}.test.ts'];
// Tests que importan la app o módulos con config/env: comparten el entorno de prueba y dotenv neutralizado.
const APP_TESTS = [
  'src/__tests__/app.{cors,uploads,webhook}.test.ts',
  'src/__tests__/asyncHandler.test.ts',
  // spec-57: la conexión a la BD lee la URI de config/env.
  'src/__tests__/db.config.test.ts',
  // spec-61: las rutas de los archivos leen MEDIA_ROOT de config/env.
  'src/__tests__/mediaRoot.paths.test.ts',
  'src/__tests__/api.removedRoutes.test.ts',
  'src/__tests__/limits.app.test.ts',
  'src/__tests__/loginRateLimit.app.test.ts',
  'src/__tests__/panelSession.app.test.ts',
  'src/__tests__/media.{download,routes,service,deleteFiles}.test.ts',
  'src/__tests__/mediaLogs.test.ts',
  // spec-11: envío de "pedir ubicación" (lee config/env para la URL y el token de Graph).
  'src/__tests__/whatsappMessage.service.test.ts'
];

export default defineConfig({
  test: {
    environment: 'node',
    projects: [
      {
        extends: true,
        test: { name: 'escalera', include: ESCALERA_TESTS, setupFiles: ['src/__tests__/setup/escalera.setup.ts', 'src/__tests__/setup/funnel.setup.ts'] }
      },
      {
        extends: true,
        test: { name: 'clientes', include: CLIENTES_TESTS, setupFiles: ['src/__tests__/setup/clientes.setup.ts', 'src/__tests__/setup/panelSession.setup.ts'] }
      },
      {
        extends: true,
        test: {
          name: 'campanas',
          include: CAMPANAS_TESTS,
          setupFiles: ['src/__tests__/setup/app.setup.ts', 'src/__tests__/setup/panelSession.setup.ts', 'src/__tests__/setup/campaignKeyword.setup.ts']
        }
      },
      {
        extends: true,
        test: {
          name: 'cobertura',
          include: COBERTURA_TESTS,
          setupFiles: ['src/__tests__/setup/app.setup.ts', 'src/__tests__/setup/panelSession.setup.ts', 'src/__tests__/setup/coverage.setup.ts']
        }
      },
      {
        extends: true,
        test: {
          name: 'prospectos',
          include: PROSPECTOS_TESTS,
          setupFiles: ['src/__tests__/setup/prospect.setup.ts', 'src/__tests__/setup/funnel.setup.ts']
        }
      },
      {
        extends: true,
        test: {
          name: 'panelProspectos',
          include: PANEL_PROSPECTOS_TESTS,
          setupFiles: ['src/__tests__/setup/app.setup.ts', 'src/__tests__/setup/panelSession.setup.ts', 'src/__tests__/setup/panelProspect.setup.ts', 'src/__tests__/setup/funnel.setup.ts']
        }
      },
      {
        extends: true,
        test: {
          name: 'webhook',
          include: WEBHOOK_TESTS,
          setupFiles: ['src/__tests__/setup/app.setup.ts', 'src/__tests__/setup/panelSession.setup.ts', 'src/__tests__/setup/webhookIntake.setup.ts']
        }
      },
      {
        extends: true,
        test: {
          name: 'embudo',
          include: EMBUDO_TESTS,
          setupFiles: ['src/__tests__/setup/app.setup.ts', 'src/__tests__/setup/panelSession.setup.ts', 'src/__tests__/setup/funnel.setup.ts', 'src/__tests__/setup/funnelRoutes.setup.ts']
        }
      },
      {
        extends: true,
        test: { name: 'barrido', include: BARRIDO_TESTS, setupFiles: ['src/__tests__/setup/asesorSweep.setup.ts'] }
      },
      {
        extends: true,
        test: { name: 'cartera', include: CARTERA_TESTS, setupFiles: ['src/__tests__/setup/cartera.setup.ts'] }
      },
      {
        extends: true,
        test: { name: 'limpieza', include: LIMPIEZA_TESTS, setupFiles: ['src/__tests__/setup/prospectPurge.setup.ts'] }
      },
      {
        extends: true,
        test: {
          name: 'arranque',
          include: ARRANQUE_TESTS,
          setupFiles: ['src/__tests__/setup/app.setup.ts', 'src/__tests__/setup/panelSession.setup.ts', 'src/__tests__/setup/serverStart.setup.ts']
        }
      },
      {
        extends: true,
        test: { name: 'worker', include: WORKER_TESTS, setupFiles: ['src/__tests__/setup/webhookWorker.setup.ts'] }
      },
      {
        extends: true,
        test: { name: 'numeroCliente', include: NUMERO_CLIENTE_TESTS, setupFiles: ['src/__tests__/setup/creditNumberMigration.setup.ts', 'src/__tests__/setup/panelSession.setup.ts'] }
      },
      {
        extends: true,
        test: { name: 'app', include: APP_TESTS, setupFiles: ['src/__tests__/setup/app.setup.ts', 'src/__tests__/setup/panelSession.setup.ts'] }
      },
      {
        extends: true,
        test: {
          name: 'unit',
          setupFiles: ['src/__tests__/setup/panelSession.setup.ts'],
          include: ['src/**/*.test.ts'],
          exclude: [...configDefaults.exclude, ...ESCALERA_TESTS, ...CLIENTES_TESTS, ...CAMPANAS_TESTS, ...COBERTURA_TESTS, ...PROSPECTOS_TESTS, ...PANEL_PROSPECTOS_TESTS, ...WEBHOOK_TESTS, ...WORKER_TESTS, ...EMBUDO_TESTS, ...ARRANQUE_TESTS, ...BARRIDO_TESTS, ...CARTERA_TESTS, ...LIMPIEZA_TESTS, ...APP_TESTS, ...NUMERO_CLIENTE_TESTS]
        }
      }
    ]
  }
});
