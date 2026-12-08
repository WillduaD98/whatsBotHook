// Acceso a datos de los comprobantes de pago que mandan los clientes por WhatsApp (`PaymentProof`): alta desde el bot
// (y, solo tras "Reenviar comprobante", reemplazo del que estaba en revisión, spec-05 #11), listado del panel y
// revisión del asesor con su aviso al cliente.
import { isValidObjectId, type FilterQuery } from "mongoose";
import { env } from "../config/env.js";
import { sendTextAndLog } from "../flows/_shared.js";
import { creditContactOf } from "../mappers/credit.mapper.js";
import { buildRejectedMessage, buildValidatedMessage, toReviewResult } from "../mappers/paymentProof.mapper.js";
import { PaymentProof } from "../models/PaymentProof.js";
import { PAYMENT_PROOF_STATUS } from "../shared/paymentProof.constants.js";
import type { ListPage } from "../types/pagination.types.js";
import type {
  CreatePaymentProofInput,
  PaymentProofDtoInput,
  PaymentProofLean,
  PaymentProofListInput,
  PaymentProofCreditsInput,
  PaymentProofNotifyInput,
  PaymentProofReviewInput,
  PaymentProofReviewOutcome,
  ReturnPendingProofInput
} from "../types/paymentProof.types.js";
import { createLogger } from "../utils/logger.js";
import { normalizeTo } from "../utils/normalize.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { releasePendingReceipt } from "./clienteConversation.service.js";
import { readCreditNamesByWaId } from "./credit.service.js";

const log = createLogger("paymentProof");

/**
 * El más reciente en `pendiente` de ese WhatsApp (sin contar el recién creado) pasa a `regresado_por_cliente` para
 * que el asesor ya no lo revise. Una sola operación atómica; si no hay otro pendiente, no cambia nada.
 */
async function markLatestPendingAsReturned(input: ReturnPendingProofInput): Promise<void> {
  await PaymentProof.findOneAndUpdate(
    { waId: input.waId, status: PAYMENT_PROOF_STATUS.PENDIENTE, _id: { $ne: input.keepProofId } },
    { $set: { status: PAYMENT_PROOF_STATUS.REGRESADO_POR_CLIENTE } },
    { sort: { createdAt: -1 } }
  );
}

/**
 * Guarda el comprobante recibido; queda `pendiente` (valor por defecto del modelo) hasta que un asesor lo revise.
 * Si reemplaza al que seguía en revisión, se marca el anterior DESPUÉS de crear el nuevo: si la creación falla, el
 * anterior sigue pendiente. Sin reemplazo, el nuevo se suma como otro pendiente.
 */
export async function receivePaymentProof(input: CreatePaymentProofInput): Promise<void> {
  const created = await PaymentProof.create({
    waId: input.waId,
    numeroCredito: input.numeroCredito,
    mediaUrl: input.mediaUrl,
    mimeType: input.mimeType
  });
  if (input.replacesPending) await markLatestPendingAsReturned({ waId: input.waId, keepProofId: created._id });
}

/** Los comprobantes con el crédito ligado a su teléfono (spec-16): una sola lectura para toda la lista. */
async function withCreditContacts(input: PaymentProofCreditsInput): Promise<PaymentProofDtoInput[]> {
  const contacts = await readCreditNamesByWaId({ waIds: input.proofs.map((proof) => proof.waId) });
  return input.proofs.map((proof) => ({ proof, creditContact: creditContactOf({ contacts, waId: proof.waId }) }));
}

/**
 * Página de comprobantes (más recientes primero), filtrada por estado si se pidió, y el total con el mismo filtro.
 * Cada uno con el crédito ligado a su teléfono (spec-16), en una sola lectura por página.
 */
export async function listPaymentProofs(input: PaymentProofListInput): Promise<ListPage<PaymentProofDtoInput>> {
  const filter: FilterQuery<PaymentProofLean> = input.status ? { status: input.status } : {};
  const [items, total] = await Promise.all([
    PaymentProof.find(filter)
      .sort({ createdAt: -1 })
      .skip((input.page - 1) * input.pageSize)
      .limit(input.pageSize)
      .lean<PaymentProofLean[]>(),
    PaymentProof.countDocuments(filter)
  ]);
  return { items: await withCreditContacts({ proofs: items }), total, page: input.page, pageSize: input.pageSize };
}

/**
 * Avisa al cliente el resultado y saca su conversación de la espera. El cambio de estado ya se guardó: si algo falla
 * aquí solo se registra (la causa más común es que pasaron más de 24 h desde su último mensaje y Meta rechaza el
 * texto libre); no se revierte nada y la respuesta al panel no falla.
 */
async function notifyReviewResult(input: PaymentProofNotifyInput): Promise<void> {
  const waId = normalizeTo(input.waId);
  const { result } = input;
  try {
    const released = await releasePendingReceipt({ waId });
    if (released) log.info("Conversación regresada a start tras la revisión", { status: result.status });
    const text =
      result.status === PAYMENT_PROOF_STATUS.VALIDADO
        ? buildValidatedMessage({ monto: result.monto })
        : buildRejectedMessage({ contactTel: env.CONTACTO_TEL });
    await sendTextAndLog({ waId, text });
  } catch (error) {
    log.warn("No se pudo avisar al cliente el resultado de su comprobante", { status: result.status, error: toSafeErrorFields(error) });
  }
}

/**
 * Guarda la revisión del asesor (una sola operación atómica que devuelve el estado anterior) y, si cambió a validado o
 * rechazado, avisa al cliente. Devuelve el comprobante con el crédito de su teléfono (spec-16). Un id que no es de un
 * comprobante da `found: false` (404).
 */
export async function reviewPaymentProof(input: PaymentProofReviewInput): Promise<PaymentProofReviewOutcome> {
  if (!isValidObjectId(input.id)) return { found: false };
  const changes = input.status === PAYMENT_PROOF_STATUS.VALIDADO ? { status: input.status, monto: input.monto } : { status: input.status };
  const previous = await PaymentProof.findByIdAndUpdate(input.id, { $set: changes }).lean<PaymentProofLean>();
  if (!previous) return { found: false };

  const result = toReviewResult({ review: input, previousStatus: previous.status });
  if (result) await notifyReviewResult({ waId: previous.waId, result });
  const [reviewed] = await withCreditContacts({ proofs: [{ ...previous, ...changes }] });
  return reviewed ? { found: true, ...reviewed } : { found: false };
}
