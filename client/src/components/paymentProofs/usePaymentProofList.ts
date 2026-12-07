// Estado de la lista de comprobantes del panel: filtro por estado, carga desde el servidor, resultados y error.
// Vuelve a cargar cada vez que cambia el filtro (al abrir, muestra los pendientes).
import { useCallback, useEffect, useState } from 'react';
import { fetchPaymentProofs, PAYMENT_PROOF_LIST_ERROR_MESSAGE } from '../../lib/paymentProof';
import type { ApiAccessInput } from '../../types/api.types';
import type { PaymentProofDto, PaymentProofList, PaymentProofStatusFilter } from '../../types/paymentProof.types';

/** Lista de comprobantes con su estado; si la sesión vence (401) avisa con `onUnauthorized`. */
export function usePaymentProofList(input: ApiAccessInput): PaymentProofList {
  const { authToken, onUnauthorized } = input;
  const [statusFilter, setStatusFilter] = useState<PaymentProofStatusFilter>('pendiente');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<PaymentProofDto[]>([]);
  const [total, setTotal] = useState(0);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const outcome = await fetchPaymentProofs({ status: statusFilter, authToken });
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return;
      }
      setItems(outcome.data.items);
      setTotal(outcome.data.total);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : PAYMENT_PROOF_LIST_ERROR_MESSAGE);
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, authToken, onUnauthorized]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { statusFilter, setStatusFilter, loading, error, setError, items, total, reload };
}
