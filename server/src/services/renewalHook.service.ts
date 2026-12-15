// Gancho de renovación (spec-55 E2): a qué créditos les toca hoy en el barrido (uno por teléfono, sin atraso en ningún
// crédito del teléfono, una sola vez por crédito), qué falta para mandar el de un crédito (teléfono, perfil del piloto,
// límite y la imagen de su nivel) y el envío manual desde el panel, que aparta la misma "una sola vez" o reenvía si ya
// salió. Sale con la imagen del nivel del cliente, sin respaldo a otro nivel (WD). Lo llaman el barrido de
// recordatorios y piloto.controller.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { manualHookActionOf, renewalHookDuePayments, selectHookTargets } from "../mappers/paymentReminderTurn.mapper.js";
import { buildPilotoTemplate, toPilotoClientData } from "../mappers/pilotoTemplate.mapper.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import { PILOTO_PROFILE_MISSING_FIELD, RENEWAL_HOOK_TURN } from "../shared/paymentReminderLog.constants.js";
import { RENEWAL_HOOK_TEMPLATE } from "../shared/pilotoTemplates.constants.js";
import type { CreditNumber } from "../types/creditNumber.types.js";
import type {
  ManualHookKeyInput,
  PaymentReminderLogKey,
  ReminderTarget,
  RenewalHookCreditLean,
  RenewalHookNamedCreditLean,
  RenewalHookOnceCreditsInput,
  RenewalHookPassInput,
  RenewalHookPaymentDayLean,
  SweepReadiness,
  SweepTargetInput
} from "../types/paymentReminderLog.types.js";
import type { SendPilotoTemplateInput } from "../types/piloto.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { todayInMexico } from "../utils/fecha.js";
import { normalizeTo } from "../utils/normalize.js";
import { findClienteCreditoByWaId } from "./clienteCredito.service.js";
import { findLevelImage } from "./loyaltyLevel.service.js";
import { claimManualReminder, readHookOnceCredits, readHookOnceStatus, runClaimedSend } from "./paymentReminderLog.service.js";
import {
  loadPilotoClient,
  requireLevelImage,
  sendPilotoTemplateToClient,
  sendPilotoTemplateWithClient
} from "./pilotoTemplates.service.js";
import { readLateWaIds } from "./portfolio.service.js";

/** El teléfono (formato interno; `null` = sin teléfono) de cada crédito activo de esos; los inactivos no aparecen. */
async function readHookCreditWaIds(input: RenewalHookOnceCreditsInput): Promise<Map<CreditNumber, WaId | null>> {
  const credits = await Credit.find(
    { numeroCredito: { $in: [...input.creditNumbers] }, activo: true },
    { numeroCredito: 1, waId: 1 }
  ).lean<RenewalHookCreditLean[]>();
  return new Map(credits.map((credit) => [credit.numeroCredito, credit.waId ? normalizeTo({ waId: credit.waId }) : null]));
}

/**
 * Los créditos a los que hoy les toca el gancho en la ventana de la mañana (`selectHookTargets`): solo se lee lo de los
 * que lo disparan (teléfonos, quién ya lo tiene y qué teléfonos tienen algo atrasado).
 */
export async function readHookTargets(input: RenewalHookPassInput): Promise<ReminderTarget[]> {
  const payments = renewalHookDuePayments({ payments: input.payments });
  if (payments.length === 0) return [];
  const creditNumbers = payments.map((payment) => payment.numeroCredito);
  const [waIdByCredit, onceCredits] = await Promise.all([
    readHookCreditWaIds({ creditNumbers }),
    readHookOnceCredits({ creditNumbers })
  ]);
  const waIds = [...waIdByCredit.values()].flatMap((waId) => (waId ? [waId] : []));
  const lateWaIds = await readLateWaIds({ waIds, now: input.now });
  return selectHookTargets({ payments, waIdByCredit, onceCredits, lateWaIds, rows: input.rows, today: input.today });
}

/**
 * Qué se puede hacer con el gancho de un crédito: sin crédito activo o con límite 0, nada (no va al reporte); sin
 * teléfono, sin perfil del piloto ("racha") o sin imagen de su nivel, todavía no (se reintenta en la ventana y al
 * cerrar va al reporte); si no, listo, con los datos del perfil. El bloqueo del número lo revisa el barrido.
 */
export async function readHookReadiness(input: SweepTargetInput): Promise<SweepReadiness> {
  const { numeroCredito } = input.target.key;
  const credit = await Credit.findOne({ numeroCredito, activo: true }, { nombre: 1, waId: 1 }).lean<RenewalHookNamedCreditLean>();
  if (!credit) return { kind: "SKIP" };
  if (!credit.waId) return { kind: "NOT_READY", reason: "SIN_TELEFONO", missingFields: [], waId: null };
  const { waId } = credit;
  const cliente = await findClienteCreditoByWaId({ waId });
  if (!cliente) return { kind: "NOT_READY", reason: "FALTAN_DATOS", missingFields: [PILOTO_PROFILE_MISSING_FIELD], waId };
  if (cliente.limite <= 0) return { kind: "SKIP" };
  if (!(await findLevelImage({ number: cliente.nivel }))) {
    return { kind: "NOT_READY", reason: "FALTA_IMAGEN_NIVEL", missingFields: [], waId, level: cliente.nivel };
  }
  const client = toPilotoClientData({ credit, cliente });
  const message = { waId, numeroCredito, client, template: { name: RENEWAL_HOOK_TEMPLATE } };
  return { kind: "READY", prepared: { kind: "PILOTO", message }, waId };
}

/** La fila de hoy del gancho manual de ese crédito (con su pago vigente); `null` si el crédito no tiene cartera. */
async function manualHookKey(input: ManualHookKeyInput): Promise<PaymentReminderLogKey | null> {
  const { numeroCredito, now } = input;
  const payment = await CreditPayment.findOne({ numeroCredito }, { dueDay: 1 }).lean<RenewalHookPaymentDayLean>();
  return payment ? { numeroCredito, dueDay: payment.dueDay, turn: RENEWAL_HOOK_TURN, day: todayInMexico({ now }) } : null;
}

/**
 * El gancho que manda una persona desde el panel (WD, spec-55 E2): no exige el disparo. El tope de 3 plantillas por
 * hora ya lo contó la ruta (`clientTemplatesLimit`, spec-48) antes de llegar aquí, igual que las demás plantillas del
 * panel. Antes de apartar nada revisa el límite (0 → 409) y la imagen del nivel (409 "Falta la imagen del nivel
 * N…"). Si el crédito aún no tiene su gancho, lo aparta (ya no sale el automático); si ya salió, se reenvía sin fila;
 * mandándose, 409. Luego el reclamo, la subida de la imagen y Meta.
 */
async function sendManualRenewalHook(input: SendPilotoTemplateInput) {
  const now = new Date();
  const { client, numeroCredito } = await loadPilotoClient({ waId: input.waId });
  buildPilotoTemplate({ client, template: input.template });
  await requireLevelImage({ number: client.level });
  const key = await manualHookKey({ numeroCredito, now });
  const action = key ? manualHookActionOf({ onceStatus: await readHookOnceStatus({ numeroCredito }) }) : null;
  if (action?.kind === "BLOCKED") throw new PortfolioError({ portfolioCode: action.code });
  const message = { ...input, client };
  if (!key || action?.kind === "RESEND") return sendPilotoTemplateWithClient(message);
  if (!(await claimManualReminder({ key, now }))) throw new PortfolioError({ portfolioCode: "RECORDATORIO_SALIENDO" });
  const sent = await runClaimedSend({ key, send: () => sendPilotoTemplateWithClient(message) });
  if (sent.kind === "FAILED") throw sent.error;
  return sent.value;
}

/** Plantilla del piloto desde el panel: el gancho pasa por su bitácora (`sendManualRenewalHook`); las demás, directo. */
export async function sendPilotoTemplateFromPanel(input: SendPilotoTemplateInput) {
  if (input.template.name === RENEWAL_HOOK_TEMPLATE) return sendManualRenewalHook(input);
  return sendPilotoTemplateToClient(input);
}
