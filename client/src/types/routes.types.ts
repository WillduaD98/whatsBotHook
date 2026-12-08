// Types de la navegación del panel (spec-06 E3): las pantallas de la tabla de rutas, el menú ☰ que las lista y la
// pantalla que se muestra según la ruta. Solo types (§25); la tabla vive en lib/routes.ts.
import type { ComponentType, RefObject } from 'react';
import type { AdminPanelProps, NavigateToPanel, PanelPath } from './api.types';
import type { ConversationDto } from './conversation.types';

/** Una opción del menú ☰: a qué ruta lleva, su ícono y su nombre visible. */
export type NavigationMenuItem = {
  path: PanelPath;
  icon: string;
  label: string;
};

/** Una pantalla del panel en la tabla de rutas: su opción de menú y el componente que se muestra en esa ruta. */
export type AdminScreenDefinition = NavigationMenuItem & {
  Component: ComponentType<AdminPanelProps>;
  /**
   * La pantalla ocupa todo el ancho y no se muestra la lista de chats (spec-14 A3, WD: el Embudo). Sin el campo, la
   * lista se ve como siempre.
   */
  hidesChatList?: true;
};

/** Entrada de `findAdminScreen` y `hidesChatList`: la ruta actual. */
export type AdminScreenLookupInput = {
  path: PanelPath;
};

/** Ruta actual del panel y cómo cambiarla (historial del navegador). */
export type Navigation = {
  path: PanelPath;
  navigate: NavigateToPanel;
};

/** Props de `AdminScreen`: la ruta, la sesión y el chat abierto (la ruta `/` muestra el chat). */
export type AdminScreenProps = AdminPanelProps & {
  path: PanelPath;
  selectedConversation: ConversationDto | null;
  onCloseConversation: () => void;
};

/** Props del menú ☰: la ruta actual (para marcarla) y cómo navegar. */
export type NavigationMenuProps = Navigation;

/** Props de la lista desplegada del menú: la ruta actual y qué hacer al elegir una opción. */
export type NavigationMenuListProps = {
  path: PanelPath;
  onSelect: (item: NavigationMenuItem) => void;
};

/**
 * Entrada de `useMenuDismiss`: si el menú está abierto, su contenedor, cómo cerrarlo (clic fuera o Esc) y a dónde
 * regresa el foco al cerrar con Esc (con clic fuera el foco se queda donde se hizo clic).
 */
export type MenuDismissInput = {
  open: boolean;
  containerRef: RefObject<HTMLElement>;
  returnFocusRef: RefObject<HTMLElement>;
  onClose: () => void;
};
