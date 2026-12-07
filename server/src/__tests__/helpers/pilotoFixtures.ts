// Datos del piloto compartidos por piloto.services.test.ts y messages.routes.test.ts (spec-08: la ruta del panel
// piloto-template responde el DTO del mensaje). Datos ficticios. Solo constantes, sin código de la app.
import type { FakeClienteCredito, FakeCredit } from './clienteModule.types.js';
import { WAID } from './incomingMessageFixtures.js';

/** En BD el nombre viene "PATERNO MATERNO NOMBRE(S)": el primer nombre es la 3ª palabra (encabezado de streak_alert). */
export const CREDIT: FakeCredit = { numeroCredito: '000123', nombre: 'RUIZ LOPEZ ANA MARIA', clabe: '012180001234567890', referencia: 'REF-123', activo: true };
/** Perfil del piloto de ese crédito: racha 4, nivel 2, límite 8,000. */
export const PILOTO: FakeClienteCredito = { waId: WAID, numeroCredito: '000123', racha: 4, nivel: 2, limite: 8000, activo: true };

/** Pedido de streak_alert como lo manda el panel. */
export const STREAK = { plantilla: 'streak_alert', monto: '1500', fecha: 'vie 30 oct', beneficio: '' } as const;

/** El mismo pedido de streak_alert ya como entrada del service (spec-12 ronda 5a: campos en inglés). */
export const STREAK_TEMPLATE = { name: 'streak_alert', amount: '1500', dueDate: 'vie 30 oct', benefit: '' } as const;

/** Vista previa de streak_alert con CREDIT y PILOTO, como queda en el historial. */
export const STREAK_PREVIEW =
  '*Mañana toca tu pago, no rompas tu racha ANA!*\n\n' +
  'Hola RUIZ LOPEZ ANA MARIA, mañana toca tu pago de $*1,500* (vence *vie 30 oct*).\n\n' +
  '*🔥 Tu racha: 4*, sigue así!\n\n' +
  '¡Llevas una racha de *4 pagos en tiempo y forma*! 🔥 Así es como subes de nivel con TandaYa. No la rompas 💪';
