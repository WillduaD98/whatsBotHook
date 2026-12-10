// Lista de comprobantes de la ventana de la Cartera (spec-37): los de un crédito o los de "Sin crédito ligado", de a
// una página (primero los por revisar). Carga al abrir; "Cargar más" agrega la siguiente página; tras una revisión se
// vuelve a pedir desde la primera.
import { useCallback, useEffect, useState } from 'react';
import { fetchPaymentProofs, PAYMENT_PROOF_LIST_ERROR_MESSAGE } from '../../../lib/paymentProof';
import type {
  PaymentProofDto,
  PaymentProofList,
  PaymentProofListHookInput,
  PaymentProofPageLoadInput
} from '../../../types/paymentProof.types';

/** Los comprobantes del alcance pedido; si la sesión vence (401) avisa con `onUnauthorized`. */
export function usePaymentProofList(input: PaymentProofListHookInput): PaymentProofList {
  const { authToken, onUnauthorized, scope } = input;
  const [items, setItems] = useState<PaymentProofDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (request: PaymentProofPageLoadInput) => {
      const wanted = request.page;
      if (!scope) return;
      setLoading(true);
      setError(null);
      try {
        const outcome = await fetchPaymentProofs({ authToken, scope, page: wanted });
        if (outcome.status === 'unauthorized') return onUnauthorized();
        setItems((loaded) => (wanted === 1 ? outcome.data.items : [...loaded, ...outcome.data.items]));
        setTotal(outcome.data.total);
        setPage(wanted);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : PAYMENT_PROOF_LIST_ERROR_MESSAGE);
      } finally {
        setLoading(false);
      }
    },
    [authToken, onUnauthorized, scope]
  );

  const reload = useCallback(() => load({ page: 1 }), [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { items, total, loading, error, loadMore: () => load({ page: page + 1 }), reload };
}
