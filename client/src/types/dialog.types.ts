// Types del diálogo reutilizable de las pantallas nuevas (spec-14: `<dialog>` nativo con `showModal()`, accesible).
// Solo types (§25).
import type { ReactNode } from 'react';

/** Props del diálogo: si está abierto, su título (lo lee el lector de pantalla), cómo se cierra y su contenido. */
export type DialogProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};
