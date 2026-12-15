// Acceso a datos de los comprobantes de pago que mandan los clientes por WhatsApp (`PaymentProof`): alta desde el bot
// (y, solo tras "Reenviar comprobante", reemplazo del que estaba en revisión, spec-05 #11), listado del panel (los de
// un crédito de la Cartera o "Sin crédito ligado", spec-37), revisión del asesor con su aviso al cliente y descarte
// sin aviso ni pago (spec-40).
import { isValidObjectId, type QueryFilter } from "mongoose";
import { env } from "../config/env.js";
import { PaymentProofError } from "../errors/PaymentProofErrores.js";
import { sendButtonsAndLog, sendTextAndLog } from "../flows/_shared.js";
import { proofTranslationsOf, typedProofNumbers } from "../mappers/clientNumberTranslation.mapper.js";
import { creditContactOf } from "../mappers/credit.mapper.js";
import { linkedCreditNumbers } from "../mappers/creditPayment.mapper.js";
import {
  buildRejectedMessage,
  buildValidatedMessage,
  rejectedProofButton,
  toProofLinkedCredit,
  toReviewChanges,
  toReviewResult
} from "../mappers/paymentProof.mapper.js";
import { PaymentProof } from "../models/PaymentProof.js";
import { PAYMENT_PROOF_STATUS } from "../shared/paymentProof.constants.js";
import type { ProofLinks } from "../types/creditPayment.types.js";
import type { CalendarDay } from "../types/date.types.js";
import type { ListPage } from "../types/pagination.types.js";
import type {
  CreatePaymentProofInput,
  PaymentProofDtoInput,
  PaymentProofLean,
  PaymentProofListInput,
  PaymentProofCreditsInput,
  PaymentProofNotifyInput,
  PaymentProofIdInput,
  PaymentProofReviewOutcome,
  PanelPaymentProofDiscardInput,
  PanelPaymentProofReviewInput,
  ProofLinksReadInput,
  ProofReviewApplyInput,
  RejectedPaymentDayInput,
  RejectedProofLean,
  RejectedProofOwnerInput,
  ReturnPendingProofInput
} from "../types/paymentProof.types.js";
import { withoutUndefined } from "../utils/definedFields.js";
import { createLogger } from "../utils/logger.js";
import { normalizeTo } from "../utils/normalize.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { releasePendingReceipt } from "./clienteConversation.service.js";
import { readClientNumberTranslations } from "./clientNumberTranslation.service.js";
import { readClientNumbersByCreditNumber, readCreditNamesByWaId } from "./credit.service.js";
import { applyProofReviewSafely, findProofPaymentDay, isProofTargetSettled, readDuePayments } from "./creditPayment.service.js";
import { readScopedProofs } from "./proofLink.service.js";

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
  const created = await PaymentProof.create(
    withoutUndefined({
      fields: { waId: input.waId, numeroCredito: input.numeroCredito, mediaUrl: input.mediaUrl, mimeType: input.mimeType }
    })
  );
  if (input.replacesPending) await markLatestPendingAsReturned({ waId: input.waId, keepProofId: created._id });
}

/**
 * Los comprobantes con el crédito ligado a su teléfono (spec-16), el pago que toca de su crédito (spec-18: el número
 * que mandó el cliente, o el de su teléfono) y el crédito al que quedó ligado con su número de cliente (spec-56 E1c):
 * una lectura de cada cosa para toda la lista.
 */
async function withCreditContacts(input: PaymentProofCreditsInput): Promise<PaymentProofDtoInput[]> {
  const [contacts, allTranslations] = await Promise.all([
    readCreditNamesByWaId({ waIds: input.proofs.map((proof) => proof.waId) }),
    readClientNumberTranslations({ typed: typedProofNumbers({ proofs: input.proofs }) })
  ]);
  const linked = input.proofs.map((proof) => {
    const creditContact = creditContactOf({ contacts, waId: proof.waId });
    const translations = proofTranslationsOf({ translations: allTranslations, waId: proof.waId });
    const numbers = linkedCreditNumbers({ proofNumber: proof.numeroCredito, phoneCreditNumber: creditContact?.creditNumber ?? null, translations });
    return { proof, creditContact, numbers };
  });
  const numerosCredito = [...new Set(linked.flatMap((item) => item.numbers))];
  const [duePayments, clientNumbers] = await Promise.all([
    readDuePayments({ numerosCredito }),
    readClientNumbersByCreditNumber({ numerosCredito })
  ]);
  return linked.map(({ proof, creditContact, numbers }) => ({
    proof,
    creditContact,
    duePayment: (numbers[0] && duePayments.get(numbers[0])) || null,
    linkedCredit: toProofLinkedCredit({ numbers, withPayment: duePayments, clientNumbers })
  }));
}

/**
 * Página de los comprobantes de un crédito de la Cartera o de "Sin crédito ligado" (spec-37; la liga, en
 * proofLink.service), primero los por revisar y después los más nuevos, y su total. Cada uno con el crédito de su
 * teléfono (spec-16) y su pago que toca, en una sola lectura por página. El crédito pedido no existe → 404
 * (`PaymentProofError`).
 */
export async function listPaymentProofs(input: PaymentProofListInput): Promise<ListPage<PaymentProofDtoInput>> {
  const scoped = await readScopedProofs({ scope: input.scope });
  if (!scoped.found) throw new PaymentProofError({ paymentProofCode: "CREDITO_NO_ENCONTRADO" });
  const start = (input.page - 1) * input.pageSize;
  const items = await withCreditContacts({ proofs: scoped.proofs.slice(start, start + input.pageSize) });
  return { items, total: scoped.proofs.length, page: input.page, pageSize: input.pageSize };
}

/**
 * El mensaje del resultado: validado = texto con el monto; rechazado = el aviso con el botón de atención personalizada
 * (spec-19), con la fecha del pago si hay.
 */
async function sendReviewMessage(input: PaymentProofNotifyInput): Promise<void> {
  const { waId, result } = input;
  if (result.status === PAYMENT_PROOF_STATUS.VALIDADO) {
    return sendTextAndLog({ waId, text: buildValidatedMessage({ monto: result.monto }) });
  }
  const body = buildRejectedMessage({ contactTel: env.CONTACTO_TEL, paymentDay: input.paymentDay });
  return sendButtonsAndLog({ waId, body, buttons: [rejectedProofButton({ proofId: input.proofId })] });
}

/**
 * Avisa al cliente el resultado y saca su conversación de la espera. El cambio de estado ya se guardó: si algo falla
 * aquí solo se registra (la causa más común es que pasaron más de 24 h desde su último mensaje y Meta rechaza el
 * texto libre); no se revierte nada y la respuesta al panel no falla.
 */
async function notifyReviewResult(input: PaymentProofNotifyInput): Promise<void> {
  const waId = normalizeTo({ waId: input.waId });
  const { result } = input;
  try {
    const released = await releasePendingReceipt({ waId });
    if (released) log.info("Conversación regresada a start tras la revisión", { status: result.status });
    await sendReviewMessage({ ...input, waId });
  } catch (error) {
    log.warn("No se pudo avisar al cliente el resultado de su comprobante", { status: result.status, error: toSafeErrorFields(error) });
  }
}

/**
 * Una escritura condicionada al estado no encontró el comprobante: si existe, es que su estado ya no permitía el
 * cambio → 409 `COMPROBANTE_NO_PENDIENTE` (spec-40). Si no existe, no hace nada y quien llama decide el 404.
 */
async function rejectIfProofExists(input: PaymentProofIdInput): Promise<void> {
  const exists = await PaymentProof.exists({ _id: input.proofId });
  if (exists) throw new PaymentProofError({ paymentProofCode: "COMPROBANTE_NO_PENDIENTE" });
}

/**
 * Guarda la revisión del asesor (una sola operación atómica que devuelve el estado anterior), la lleva a la cartera
 * (spec-18: aplica o deshace el monto; nunca hace fallar la revisión) y, si cambió a validado o rechazado, avisa al
 * cliente. Devuelve el comprobante con el crédito de su teléfono (spec-16) y su pago que toca. Un id que no es de un
 * comprobante da `found: false` (404); un comprobante descartado no se revisa: es final (409, spec-40); validar uno de
 * un crédito ya liquidado da 409 sin guardar nada (spec-42).
 */
export async function reviewPaymentProof(input: PanelPaymentProofReviewInput): Promise<PaymentProofReviewOutcome> {
  if (!isValidObjectId(input.id)) return { found: false };
  await rejectIfSettledTarget(input);
  const rejectedPaymentDay = await readRejectedPaymentDay({ review: input });
  const changes = toReviewChanges({ review: input, rejectedPaymentDay });
  const previous = await PaymentProof.findOneAndUpdate(
    { _id: input.id, status: { $ne: PAYMENT_PROOF_STATUS.DESCARTADO } },
    { $set: changes }
  ).lean<PaymentProofLean>();
  if (!previous) {
    await rejectIfProofExists({ proofId: input.id });
    return { found: false };
  }

  await applyReviewToPortfolio({ previous, review: input });
  const result = toReviewResult({ review: input, previousStatus: previous.status });
  if (result) await notifyReviewResult({ waId: previous.waId, result, proofId: input.id, paymentDay: rejectedPaymentDay });
  const [reviewed] = await withCreditContacts({ proofs: [{ ...previous, ...changes }] });
  return reviewed ? { found: true, ...reviewed } : { found: false };
}

/**
 * Descarta un comprobante pendiente (spec-40): una sola escritura atómica condicionada a `pendiente` que deja
 * `descartado`, quién (del token) y cuándo. No avisa al cliente, no toca la cartera ni la racha; el comprobante y su
 * imagen se conservan. Devuelve el comprobante como lo ve el panel. No existe → 404; ya no está pendiente → 409.
 */
export async function discardPaymentProof(input: PanelPaymentProofDiscardInput): Promise<PaymentProofDtoInput> {
  if (!isValidObjectId(input.id)) throw new PaymentProofError({ paymentProofCode: "COMPROBANTE_NO_ENCONTRADO" });
  const discarded = await PaymentProof.findOneAndUpdate(
    { _id: input.id, status: PAYMENT_PROOF_STATUS.PENDIENTE },
    { $set: { status: PAYMENT_PROOF_STATUS.DESCARTADO, discardedBy: input.username, discardedAt: new Date() } },
    { returnDocument: "after" }
  ).lean<PaymentProofLean>();
  if (!discarded) await rejectIfProofExists({ proofId: input.id });
  const [withContact] = discarded ? await withCreditContacts({ proofs: [discarded] }) : [];
  if (!withContact) throw new PaymentProofError({ paymentProofCode: "COMPROBANTE_NO_ENCONTRADO" });
  return withContact;
}

/**
 * Validar un comprobante cuyo crédito ya está liquidado da 409 ANTES de guardar (spec-42, P6): el comprobante sigue
 * pendiente, para descartarlo o atenderlo en persona. Solo al validar (rechazar o regresar no aplica pagos). Un
 * comprobante que no existe o está descartado sigue el camino de siempre (404 o 409 de spec-40). El crédito se elige
 * con la misma regla que lo aplica (`isProofTargetSettled`).
 */
async function rejectIfSettledTarget(input: PanelPaymentProofReviewInput): Promise<void> {
  if (input.status !== PAYMENT_PROOF_STATUS.VALIDADO) return;
  const proof = await PaymentProof.findById(input.id).lean<PaymentProofLean>();
  if (!proof || proof.status === PAYMENT_PROOF_STATUS.DESCARTADO) return;
  const links = await readProofLinks({ proof });
  if (await isProofTargetSettled({ proof, ...links })) throw new PaymentProofError({ paymentProofCode: "CREDITO_LIQUIDADO" });
}

/**
 * Lo que liga un comprobante a sus créditos, leído en paralelo: el número del crédito de su teléfono (spec-16; `null`
 * si no tiene) y, si mandó un número, sus traducciones de número de cliente (spec-56 E1c).
 */
async function readProofLinks(input: ProofLinksReadInput): Promise<ProofLinks> {
  const { waId, numeroCredito } = input.proof;
  const [contacts, translations] = await Promise.all([
    readCreditNamesByWaId({ waIds: [waId] }),
    readClientNumberTranslations({ typed: numeroCredito ? [{ waId, number: numeroCredito }] : [] })
  ]);
  return {
    phoneCreditNumber: creditContactOf({ contacts, waId })?.creditNumber ?? null,
    translations: proofTranslationsOf({ translations, waId })
  };
}

/**
 * El día del pago al que era el comprobante que se rechaza (spec-19), leído ANTES de guardar: al rechazarlo, la
 * cartera lo quita del pago donde estaba. Nunca hace fallar la revisión: si cualquier lectura falla, `null` (el aviso
 * sale sin fecha) y se registra sin PII. `null` también si no es un rechazo.
 */
async function readRejectedPaymentDay(input: RejectedPaymentDayInput): Promise<CalendarDay | null> {
  if (input.review.status !== PAYMENT_PROOF_STATUS.RECHAZADO) return null;
  try {
    return await computeRejectedPaymentDay(input);
  } catch (error) {
    log.warn("No se pudo leer el día del pago del comprobante rechazado", { proofId: input.review.id, error: toSafeErrorFields(error) });
    return null;
  }
}

/**
 * Las lecturas del día: el comprobante (si ya estaba rechazado, se conserva su día guardado), el crédito de su
 * teléfono y la cartera. `null` si no existe o no tiene pago ligado.
 */
async function computeRejectedPaymentDay(input: RejectedPaymentDayInput): Promise<CalendarDay | null> {
  const proof = await PaymentProof.findById(input.review.id).lean<PaymentProofLean>();
  if (!proof) return null;
  if (proof.status === PAYMENT_PROOF_STATUS.RECHAZADO) return proof.rejectedPaymentDay ?? null;
  return findProofPaymentDay({ proof, ...(await readProofLinks({ proof })) });
}

/**
 * El día del pago guardado de un comprobante rechazado (botón del aviso, spec-19). El id llega en el botón que manda
 * el cliente, así que solo cuenta si el comprobante es de quien lo tocó (§23, BOLA). Un id ajeno, inválido o que no
 * es de un comprobante rechazado da `null` (el motivo va sin fecha).
 */
export async function findRejectedPaymentDay(input: RejectedProofOwnerInput): Promise<CalendarDay | null> {
  if (!isValidObjectId(input.proofId)) return null;
  const filter: QueryFilter<PaymentProofLean> = {
    _id: input.proofId,
    waId: normalizeTo({ waId: input.waId }),
    status: PAYMENT_PROOF_STATUS.RECHAZADO
  };
  const proof = await PaymentProof.findOne(filter, { status: 1, rejectedPaymentDay: 1 }).lean<RejectedProofLean>();
  return proof?.rejectedPaymentDay ?? null;
}

/** Lleva la revisión a la cartera del crédito ligado (por el número que mandó el cliente o el de su teléfono). */
async function applyReviewToPortfolio(input: ProofReviewApplyInput): Promise<void> {
  const { previous, review } = input;
  await applyProofReviewSafely({
    proof: previous,
    ...(await readProofLinks({ proof: previous })),
    validatedAmount: review.status === PAYMENT_PROOF_STATUS.VALIDADO ? review.monto : null,
    username: review.username,
    now: new Date()
  });
}
