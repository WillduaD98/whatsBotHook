// Clases base de los botones de las pantallas nuevas (spec-14 A6d): sin Preflight, el navegador le pone a cada
// `<button>` su borde gris "outset" (el cuadro 2D que reportó WD), su apariencia nativa y su propia letra. Todo botón
// de components/funnel y components/ui parte de una de estas piezas; el chat de antes no las usa.

/** Lo común a todo botón: sin apariencia nativa, con la letra del panel y, deshabilitado, el cursor normal. */
const BUTTON_CORE_CLASS = 'tw:appearance-none tw:font-sans tw:disabled:cursor-default';

/**
 * Base de los botones de texto o con borde propio (`tw:border`): lo común y, deshabilitado, texto gris que no cambia
 * al pasar el mouse.
 */
export const BUTTON_BASE_CLASS = `${BUTTON_CORE_CLASS} tw:disabled:text-muted tw:disabled:hover:text-muted`;

/** Base de los botones sin borde (texto, ícono o pestaña): la base más borde en 0. */
export const BUTTON_BORDERLESS_CLASS = `${BUTTON_BASE_CLASS} tw:border-0`;

/**
 * Base del botón relleno de color (el de confirmar de los diálogos): lo común más borde en 0. Su estado deshabilitado
 * lo pone el botón (se atenúa entero), porque texto gris sobre el color no se lee.
 */
export const BUTTON_FILLED_CLASS = `${BUTTON_CORE_CLASS} tw:border-0`;
