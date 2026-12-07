// Menú ☰ del panel (spec-06 E3, pedido por WD): un solo botón en la esquina que abre la lista de TODAS las pantallas
// (ícono + nombre) con la actual marcada. Elegir una navega y cierra; clic fuera o Esc también cierran. Las opciones
// salen de la tabla de rutas (lib/routes.ts).
import React, { useCallback, useRef, useState } from 'react';
import { NAVIGATION_MENU_ITEMS } from '../../lib/routes';
import type { NavigationMenuItem, NavigationMenuListProps, NavigationMenuProps } from '../../types/routes.types';
import { useMenuDismiss } from './useMenuDismiss';

/** Id de la lista, para `aria-controls` del botón. */
const MENU_LIST_ID = 'admin-navigation-menu';

/** Lista de pantallas; la actual lleva `aria-current="page"` y su estilo marcado. */
const NavigationMenuList: React.FC<NavigationMenuListProps> = ({ path, onSelect }) => (
  <nav id={MENU_LIST_ID} className="nav-menu" aria-label="Pantallas del panel">
    <ul className="nav-menu__list">
      {NAVIGATION_MENU_ITEMS.map((item) => {
        const current = item.path === path;
        return (
          <li key={item.path}>
            <button
              type="button"
              className={`nav-menu__item ${current ? 'nav-menu__item--current' : ''}`}
              aria-current={current ? 'page' : undefined}
              onClick={() => onSelect(item)}
            >
              <span aria-hidden="true">{item.icon}</span> {item.label}
            </button>
          </li>
        );
      })}
    </ul>
  </nav>
);

/** Botón ☰ y, si está abierto, la lista. Al cerrar con Esc o al elegir, el foco vuelve al botón. */
export const NavigationMenu: React.FC<NavigationMenuProps> = ({ path, navigate }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useMenuDismiss({ open, containerRef, returnFocusRef: toggleRef, onClose: close });

  const select = (item: NavigationMenuItem) => {
    close();
    toggleRef.current?.focus();
    navigate(item.path);
  };

  return (
    <div ref={containerRef}>
      {open && <NavigationMenuList path={path} onSelect={select} />}
      <button
        ref={toggleRef}
        type="button"
        className="floating-action-button floating-menu-button"
        aria-label={open ? 'Cerrar menú de pantallas' : 'Abrir menú de pantallas'}
        aria-expanded={open}
        aria-controls={MENU_LIST_ID}
        title="Menú"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
      >
        ☰
      </button>
    </div>
  );
};
