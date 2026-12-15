// Piezas puras de la bitácora de recordatorios de pago (spec-50 E3): cruzar los pagos a los que les toca un turno con
// las filas de hoy, contar cómo quedó una pasada, leer el día que pide el panel y armar "Recordatorios no enviados" en
// el orden de los turnos. Sin BD ni red.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { notSentRemindersQuerySchema } from "../schemas/paymentReminderLog.schema.js";
import { PAYMENT_REMINDER_TURNS } from "../shared/paymentReminderLog.constants.js";
import type { CalendarDay } from "../types/date.types.js";
import type {
  NotSentListDtoInput,
  NotSentQueryInput,
  PaymentReminderNotSentListDto,
  ReminderLogKeyInput,
  ReminderRowsMatchInput,
  ReminderTarget,
  ReminderTurnInput,
  SweepCounts,
  SweepResultsInput
} from "../types/paymentReminderLog.types.js";
import { startOfCalendarDayInMexico } from "../utils/fecha.js";

/** Lo que identifica la fila de un pago dentro de un día: crédito, pago y turno. */
function reminderKeyId(input: ReminderLogKeyInput): string {
  const { numeroCredito, dueDay, turn } = input.key;
  return `${numeroCredito}|${dueDay}|${turn}`;
}

/**
 * Los pagos que todavía se pueden atender en la ventana abierta: sin fila, o con la fila `PENDIENTE` (faltaban datos o
 * se llegó al tope, P4 corregido). Una fila reclamada o final ya no se toca.
 */
export function openTargets(input: ReminderRowsMatchInput): ReminderTarget[] {
  const handled = new Set(input.rows.filter((row) => row.status !== "PENDIENTE").map((row) => reminderKeyId({ key: row })));
  return input.targets.filter((target) => !handled.has(reminderKeyId({ key: target.key })));
}

/** Los pagos sin ninguna fila de hoy en esa ventana: al cerrarla se anotan como no enviados (Bordes 1). */
export function targetsWithoutRow(input: ReminderRowsMatchInput): ReminderTarget[] {
  const existing = new Set(input.rows.map((row) => reminderKeyId({ key: row })));
  return input.targets.filter((target) => !existing.has(reminderKeyId({ key: target.key })));
}

/** Los conteos de una pasada del barrido para el log (sin datos del cliente); los saltados no cuentan. */
export function sweepCountsOf(input: SweepResultsInput): SweepCounts {
  const { results } = input;
  return {
    sent: results.filter((result) => result === "SENT").length,
    pending: results.filter((result) => result === "PENDING").length,
    omitted: results.filter((result) => result === "OMITTED").length,
    failed: results.filter((result) => result === "FAILED").length
  };
}

/** El lugar del turno en el orden del reporte (2 días antes primero, moroso al final). */
function turnPosition(input: ReminderTurnInput): number {
  return PAYMENT_REMINDER_TURNS.indexOf(input.turn);
}

/** El día de la lista: el que pide el panel o, sin él, hoy. Otra llave o un día que no existe → 400. */
export function toNotSentDay(input: NotSentQueryInput): CalendarDay {
  const parsed = notSentRemindersQuerySchema.safeParse(input.query);
  if (!parsed.success) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  const day = parsed.data.day ?? input.today;
  if (!startOfCalendarDayInMexico({ day })) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  return day;
}

/**
 * "Recordatorios no enviados" de un día (spec-50, sección 4): crédito, turno, motivo, datos que faltan y el motivo de
 * Meta, en el orden de los turnos y luego por crédito; `at` es la última vez que cambió la fila (ISO).
 */
export function toNotSentListDto(input: NotSentListDtoInput): PaymentReminderNotSentListDto {
  const items = input.rows
    .flatMap((row) => (row.reason ? [{ row, reason: row.reason }] : []))
    .sort(
      (a, b) =>
        turnPosition({ turn: a.row.turn }) - turnPosition({ turn: b.row.turn }) ||
        a.row.numeroCredito.localeCompare(b.row.numeroCredito)
    )
    .map(({ row, reason }) => ({
      numeroCredito: row.numeroCredito,
      turn: row.turn,
      reason,
      missingFields: row.missingFields,
      metaReason: row.metaReason,
      level: row.level ?? null,
      at: row.updatedAt.toISOString()
    }));
  return { day: input.day, items };
}
