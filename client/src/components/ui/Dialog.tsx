// Diálogo reutilizable de las pantallas nuevas (spec-14): `<dialog>` nativo abierto con `showModal()`, así el
// navegador se encarga del foco, de Esc y de bloquear lo de atrás. Esc, "Cancelar" o la X cierran por `onClose`.
import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { BUTTON_BORDERLESS_CLASS } from '../../lib/buttons';
import type { DialogProps } from '../../types/dialog.types';

/** Abre o cierra el `<dialog>` según `open`; el título lo nombra para el lector de pantalla. */
export const Dialog: React.FC<DialogProps> = ({ open, title, onClose, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="tw:m-auto tw:w-[min(560px,calc(100vw-32px))] tw:max-h-[calc(100vh-32px)] tw:overflow-y-auto tw:rounded-2xl tw:border tw:border-line-strong tw:bg-surface-2 tw:p-6 tw:text-ink tw:font-sans tw:shadow-2xl tw:backdrop:bg-black/60"
    >
      <div className="tw:flex tw:items-start tw:justify-between tw:gap-4 tw:mb-4">
        <h2 id={titleId} className="tw:m-0 tw:font-display tw:text-xl tw:font-semibold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className={`${BUTTON_BORDERLESS_CLASS} tw:flex tw:size-11 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-lg tw:bg-transparent tw:text-muted tw:hover:text-ink`}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
};
