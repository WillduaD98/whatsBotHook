// Valores fijos del "Recordatorio" de la Cartera con las plantillas del piloto (spec-27): las plantillas que puede
// elegir el servidor de 2 días antes al día de pago, los 2 beneficios de la de 2 días antes (espejo de
// server/src/shared/portfolio.constants.ts), el aviso de cuando aún no toca y el de los días inhábiles (spec-50). Los types, en types/portfolio.types.ts.

/** Las plantillas del piloto que manda "Recordatorio" (el servidor elige cuál por los días que faltan). */
export const PILOTO_REMINDER_TEMPLATES = ['faltan_dos_dias_pago_racha', 'streak_alert', 'due_date_action'] as const;

/** Los 2 beneficios fijos de la plantilla de 2 días antes (WD); el servidor acepta solo estos. */
export const PILOTO_REMINDER_BENEFITS = ['diferentes plazos en tu próximo crédito', 'un monto más alto para tu próximo crédito'] as const;

/** Aviso del botón deshabilitado cuando faltan más de 2 días para el pago (texto del spec-27). */
export const PORTFOLIO_REMINDER_NOT_YET_MESSAGE = 'Aún no toca: se puede mandar desde 2 días antes';

/** Aviso del botón deshabilitado en un día inhábil (spec-50 E2, texto aprobado por WD): ese día no aplica nada. */
export const PORTFOLIO_REMINDER_NON_WORKING_DAY_MESSAGE = 'Hoy no es día hábil: no se mandan recordatorios.';
