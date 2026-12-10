// Valores fijos del bloqueo de contactos (spec-35): los motivos (los mismos dos motivos de perdido del bloqueo, una sola
// fuente), el que pone la detección de morosos, de dónde vino el bloqueo, qué acciones quedan en el historial (con la
// marca de atención) y el mensaje neutro que recibe un bloqueado (texto aprobado por WD, 2026-12-09). Los types viven
// en types/contactBlock.types.ts.
import { FUNNEL_BLOCK_LOST_REASONS } from "./funnel.constants.js";

/** Motivos de bloqueo: cliente moroso o sospecha de fraude (son también sus motivos de perdido en el embudo). */
export const CONTACT_BLOCK_REASONS = FUNNEL_BLOCK_LOST_REASONS;

/** Motivo que pone la detección automática: escribe para una solicitud nueva y tiene pagos atrasados en la Cartera. */
export const CONTACT_BLOCK_LATE_CLIENT_REASON = "CLIENTE_MOROSO" satisfies (typeof CONTACT_BLOCK_REASONS)[number];

/** De dónde vino el bloqueo: el botón del panel o la detección automática de morosos. */
export const CONTACT_BLOCK_SOURCES = ["PANEL", "AUTO"] as const;

/** Bloqueo puesto con el botón "Bloquear" del panel. */
export const CONTACT_BLOCK_PANEL_SOURCE = "PANEL" satisfies (typeof CONTACT_BLOCK_SOURCES)[number];

/** Bloqueo puesto solo por la detección de morosos. */
export const CONTACT_BLOCK_AUTO_SOURCE = "AUTO" satisfies (typeof CONTACT_BLOCK_SOURCES)[number];

/**
 * Acciones que quedan en el historial del bloqueo: bloquear, desbloquear y la marca de atención (un moroso que el
 * equipo desbloqueó a mano y volvió a pedir crédito: no se bloquea, pero se avisa; WD 2026-12-10).
 */
export const CONTACT_BLOCK_ACTIONS = ["BLOCK", "UNBLOCK", "ATTENTION"] as const;

/** Acción del historial al bloquear. */
export const CONTACT_BLOCK_BLOCK_ACTION = "BLOCK" satisfies (typeof CONTACT_BLOCK_ACTIONS)[number];

/** Acción del historial al desbloquear. */
export const CONTACT_BLOCK_UNBLOCK_ACTION = "UNBLOCK" satisfies (typeof CONTACT_BLOCK_ACTIONS)[number];

/** Acción del historial de la marca de atención: la detección no lo bloqueó porque el desbloqueo manual gana. */
export const CONTACT_BLOCK_ATTENTION_ACTION = "ATTENTION" satisfies (typeof CONTACT_BLOCK_ACTIONS)[number];

/**
 * Lo único que recibe un bloqueado cuando intenta avanzar una solicitud, y quien tenía una visita confirmada al
 * bloquearlo. Nunca dice "estafa" ni "moroso" (WD 2026-12-09).
 */
export const CONTACT_BLOCK_NEUTRAL_TEXT = "Por el momento no podemos continuar con tu solicitud. Gracias por tu interés.";
