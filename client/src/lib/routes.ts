// Tabla de rutas del panel (spec-06 E3): cada pantalla una sola vez, con su ruta, ícono, nombre y componente. De
// aquí salen la pantalla que se muestra (AdminScreen), las opciones del menú ☰ (NavigationMenu) y si la pantalla
// esconde la lista de chats (App): agregar o quitar una pantalla es agregar o quitar una fila.
import { CampaignsPanel } from '../components/campaigns/CampaignsPanel';
import { CoveragePanel } from '../components/coverage/CoveragePanel';
import { CreditsAdminPanel } from '../components/CreditsAdminPanel';
import { FunnelPanel } from '../components/funnel/FunnelPanel';
import { PaymentProofsPanel } from '../components/PaymentProofsPanel';
import { PilotoPanel } from '../components/PilotoPanel';
import { PortfolioPanel } from '../components/portfolio/PortfolioPanel';
import { ProspectsPanel } from '../components/prospects/ProspectsPanel';
import { StatsPanel } from '../components/StatsPanel';
import type { AdminScreenDefinition, AdminScreenLookupInput, NavigationMenuItem } from '../types/routes.types';

/** Ruta de la pantalla principal (lista de chats + conversación abierta). */
export const CHATS_PATH = '/';

/** Ruta del login. */
export const LOGIN_PATH = '/login';

/** Opción del menú para volver a los chats (la ruta `/` no está en la tabla: muestra ChatWindow). */
const CHATS_MENU_ITEM: NavigationMenuItem = { path: CHATS_PATH, icon: '💬', label: 'Chats' };

/** Pantallas del panel, en el orden del menú. Los nombres son los títulos que ya tenían sus botones. */
export const ADMIN_SCREENS: readonly AdminScreenDefinition[] = [
  { path: '/funnel', icon: '🧭', label: 'Embudo', Component: FunnelPanel, hidesChatList: true },
  { path: '/prospects', icon: '📝', label: 'Solicitudes por confirmar', Component: ProspectsPanel },
  { path: '/stats', icon: '📊', label: 'Estadísticas', Component: StatsPanel },
  { path: '/credits', icon: '💳', label: 'Créditos', Component: CreditsAdminPanel },
  { path: '/portfolio', icon: '📅', label: 'Cartera', Component: PortfolioPanel, hidesChatList: true },
  { path: '/payment-proofs', icon: '🧾', label: 'Comprobantes de pago', Component: PaymentProofsPanel },
  { path: '/piloto', icon: '🔥', label: 'Piloto: imagen del gancho y citas de renovación', Component: PilotoPanel },
  { path: '/campaigns', icon: '📢', label: 'Campañas', Component: CampaignsPanel },
  { path: '/coverage', icon: '🗺️', label: 'Cobertura', Component: CoveragePanel }
];

/** Opciones del menú ☰: los chats y luego todas las pantallas. */
export const NAVIGATION_MENU_ITEMS: readonly NavigationMenuItem[] = [CHATS_MENU_ITEM, ...ADMIN_SCREENS];

/** Pantalla de esa ruta, o `undefined` si la ruta no es de ninguna (se muestran los chats). */
export function findAdminScreen(input: AdminScreenLookupInput): AdminScreenDefinition | undefined {
  return ADMIN_SCREENS.find((screen) => screen.path === input.path);
}

/** La pantalla de esa ruta se muestra a todo el ancho, sin la lista de chats (lo dice su fila de la tabla). */
export function hidesChatList(input: AdminScreenLookupInput): boolean {
  return findAdminScreen(input)?.hidesChatList === true;
}
