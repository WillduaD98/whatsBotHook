// Cierre del menú ☰ (spec-06 E3): mientras está abierto, un clic fuera de él o la tecla Esc lo cierran.
import { useEffect } from 'react';
import type { MenuDismissInput } from '../../types/routes.types';

/** Escucha clic fuera del contenedor y Esc solo mientras el menú está abierto; Esc regresa el foco al botón. */
export function useMenuDismiss(input: MenuDismissInput): void {
  const { open, containerRef, returnFocusRef, onClose } = input;

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (event: MouseEvent) => {
      if (event.target instanceof Node && containerRef.current?.contains(event.target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      onClose();
      returnFocusRef.current?.focus();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, containerRef, returnFocusRef, onClose]);
}
