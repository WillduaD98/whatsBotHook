// El botón "Atención personalizada" del aviso de comprobante rechazado (spec-19): `enterAttentionForRejectedProof`
// (flows/attention.flow.ts) con su servicio real. Frontera falsa: setup/clientes.setup.ts. Esperados desde spec-19:
// - "Funcionamiento": entra DIRECTO a la cola, sin preguntar nombre ni motivo; el motivo queda escrito: "Comprobante
//   rechazado del pago del {fecha}", o "Comprobante rechazado" sin pago ligado.
// - "Precisiones" (b): el motivo sale del comprobante del id; un id que no es de un comprobante rechazado → sin fecha;
//   (c): `attention.name` = null. "Inventario" (3): se manda ATTENTION_QUEUED_TEXT (texto ya aprobado).
// - Hallazgo del Revisor (BOLA, ronda 2): solo se lee un comprobante rechazado DE ESE teléfono; el de otro → sin fecha.
import { describe, expect, it } from 'vitest';
import { enterAttentionForRejectedProof } from '../flows/attention.flow.js';
import { attentionWrites, clienteMocks as m } from './helpers/clienteModuleMocks.js';
import type { QueuedAttentionInput } from './helpers/botFlows.types.js';
import './helpers/clienteQuietReset.js';

const WAID = '525512345678';
const PROOF_ID = '64b7f0c2a1b2c3d4e5f60801';
const SEND_OPTS = { senderPhoneNumberId: 'test-inbound-phone-number-id' };
const HOURS = 'de lunes a viernes de 8:30 a.m. a 5:30 p.m.';
/** ATTENTION_QUEUED_TEXT, con un solo punto final (spec-19 "Doble punto", líneas 52–55). */
const QUEUED = `Listo ✅ Alguien del equipo te escribe por aquí ${HOURS}`;

/** La solicitud que deja en la cola, con ese motivo. */
function queuedWith(input: QueuedAttentionInput) {
  const { reason } = input;
  return {
    stage: 'ASESOR', lastIntent: 'ATENCION', consecutiveUnknown: 0,
    attention: {
      status: 'QUEUED', name: null, reason, reasonMessages: 1, requestedAt: expect.any(Date), asesorSince: expect.any(Date),
      lastPanelReplyAt: null, unansweredAt: null
    }
  };
}

describe('enterAttentionForRejectedProof · entra directo a la cola', () => {
  it('comprobante rechazado de ese teléfono con su pago → motivo con la fecha; sin nombre; avisa que quedó en la cola', async () => {
    m.paymentProofFindOne.mockResolvedValue({ status: 'rechazado', rejectedPaymentDay: '2026-12-07' });

    await enterAttentionForRejectedProof({ waId: '5215512345678', proofId: PROOF_ID, sendOptions: SEND_OPTS });

    expect(m.paymentProofFindOne).toHaveBeenCalledWith({ _id: PROOF_ID, waId: WAID, status: 'rechazado' });
    const [[filter, update]] = attentionWrites();
    expect(filter).toStrictEqual({ waId: WAID });
    expect(update).toStrictEqual({ $set: queuedWith({ reason: 'Comprobante rechazado del pago del lun 7 dic' }) });
    expect(m.sendText.mock.calls.map(([sent]) => sent.text)).toStrictEqual([QUEUED]);
    expect(m.sendButtons).not.toHaveBeenCalled();
  });

  it.each([
    ['rechazado sin pago ligado', { status: 'rechazado', rejectedPaymentDay: null }],
    ['de otro teléfono, o no rechazado (la lectura no lo encuentra)', null]
  ])('%s → "Comprobante rechazado", sin fecha', async (_label, proof) => {
    m.paymentProofFindOne.mockResolvedValue(proof);
    await enterAttentionForRejectedProof({ waId: WAID, proofId: PROOF_ID, sendOptions: SEND_OPTS });
    expect(attentionWrites()[0]?.[1]).toStrictEqual({ $set: queuedWith({ reason: 'Comprobante rechazado' }) });
  });

  it.each(['', 'no-es-un-id'])('id %j que no es de un comprobante → sin buscarlo; "Comprobante rechazado"', async (proofId) => {
    await enterAttentionForRejectedProof({ waId: WAID, proofId, sendOptions: SEND_OPTS });
    expect(m.paymentProofFindOne).not.toHaveBeenCalled();
    expect(attentionWrites()[0]?.[1]).toStrictEqual({ $set: queuedWith({ reason: 'Comprobante rechazado' }) });
  });
});
