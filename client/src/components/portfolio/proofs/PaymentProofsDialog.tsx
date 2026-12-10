// Ventana de comprobantes de la Cartera (spec-37): los de un cliente o los de "Sin crédito ligado", primero los por
// revisar (los descartados al final, spec-40), con su revisión ahí mismo. Al validar, la ventana cambia al campo del
// monto; al descartar, a la doble confirmación; al guardar, recarga la lista y avisa con `onReviewed` (recarga la
// Cartera y sus contadores).
import React, { useCallback } from 'react';
import { BUTTON_BASE_CLASS } from '../../../lib/buttons';
import type { PaymentProofListProps, PaymentProofsBodyProps, PaymentProofsDialogProps } from '../../../types/paymentProof.types';
import { Dialog } from '../../ui/Dialog';
import { PaymentProofAmountForm } from './PaymentProofAmountForm';
import { PaymentProofDiscardConfirm } from './PaymentProofDiscardConfirm';
import { PaymentProofItem } from './PaymentProofItem';
import { usePaymentProofDiscard } from './usePaymentProofDiscard';
import { usePaymentProofList } from './usePaymentProofList';
import { usePaymentProofReview } from './usePaymentProofReview';

/** Botón "Cargar más". */
const MORE_BUTTON_CLASS = `${BUTTON_BASE_CLASS} tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-4 tw:text-sm tw:text-ink tw:disabled:opacity-50`;

/** Los comprobantes cargados, sus avisos (cargando, vacío, error) y "Cargar más" si faltan. */
const PaymentProofListView: React.FC<PaymentProofListProps> = ({ list, review, discard, showOwner, authToken, onUnauthorized }) => (
  <div className="tw:flex tw:flex-col tw:gap-3">
    {list.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{list.error}</p>}
    {review.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{review.error}</p>}
    {list.loading && list.items.length === 0 && <p className="tw:m-0 tw:text-muted">Cargando…</p>}
    {!list.loading && !list.error && list.items.length === 0 && <p className="tw:m-0 tw:text-muted">No hay comprobantes.</p>}
    <ul className="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-2 tw:p-0">
      {list.items.map((proof) => (
        <PaymentProofItem
          key={proof.id}
          proof={proof}
          review={review}
          discard={discard}
          showOwner={showOwner}
          authToken={authToken}
          onUnauthorized={onUnauthorized}
        />
      ))}
    </ul>
    {list.items.length < list.total && (
      <button type="button" disabled={list.loading} onClick={() => void list.loadMore()} className={MORE_BUTTON_CLASS}>
        Cargar más ({list.items.length} de {list.total})
      </button>
    )}
  </div>
);

/**
 * El contenido de la ventana abierta: la lista, el campo del monto si se está validando uno, o la doble confirmación
 * si se está descartando uno (spec-40).
 */
const PaymentProofsBody: React.FC<PaymentProofsBodyProps> = ({ target, authToken, onUnauthorized, onReviewed }) => {
  const list = usePaymentProofList({ authToken, onUnauthorized, scope: target.scope });
  const reload = list.reload;
  const afterReview = useCallback(() => {
    void reload();
    onReviewed();
  }, [reload, onReviewed]);
  const review = usePaymentProofReview({ authToken, onUnauthorized, onReviewed: afterReview });
  const discard = usePaymentProofDiscard({ authToken, onUnauthorized, onReviewed: afterReview });
  if (review.validating) return <PaymentProofAmountForm key={review.validating.id} proof={review.validating} review={review} />;
  if (discard.discarding) return <PaymentProofDiscardConfirm discard={discard} />;
  const showOwner = target.scope.kind === 'unlinked';
  return (
    <PaymentProofListView list={list} review={review} discard={discard} showOwner={showOwner} authToken={authToken} onUnauthorized={onUnauthorized} />
  );
};

/** La ventana, abierta solo cuando se pidió desde un renglón o desde "Sin crédito ligado". */
export const PaymentProofsDialog: React.FC<PaymentProofsDialogProps> = ({ proofs, authToken, onUnauthorized, onReviewed }) => (
  <Dialog open={proofs.target !== null} title={proofs.target?.title ?? 'Comprobantes'} onClose={proofs.close}>
    {proofs.target && (
      <PaymentProofsBody target={proofs.target} authToken={authToken} onUnauthorized={onUnauthorized} onReviewed={onReviewed} />
    )}
  </Dialog>
);
