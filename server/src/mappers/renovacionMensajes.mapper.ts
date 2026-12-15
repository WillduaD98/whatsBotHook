// Textos, botones y lista que el bot manda en cada paso del flujo de renovación, y a quien ya tiene una renovación en
// curso o a quien el panel le cambia el día de su cita (spec-55 E3c). Puro, sin envío.
// Tono "de calle" del spec (PILOTO_DROGA_DEL_PAGO.md §1 y §3). Títulos de botón ≤ 20 caracteres (límite de Meta).
import { RENEWAL_APPOINTMENT_STATUS, RENEWAL_TERM_OPTION_PREFIX } from "../shared/renovacion.constants.js";
import type {
  AppointmentRescheduledTextInput,
  ChangedAppointmentTextInput,
  RenewalLimitTextInput,
  RenewalOfferTextInput,
  RenewalRequestTextInput,
  RenewalTermListInput,
  RenewalTermsTextInput
} from "../types/renovacion.types.js";
import type { MenuButton, WhatsAppListInput } from "../types/whatsapp.types.js";
import { formatPesos } from "../utils/money.js";
import { calculateWeeklyPayment } from "./cuota.mapper.js";
import { clientTerms, requestOfAppointment } from "./renovacion.mapper.js";

/** Botones del flujo de renovación (ids y títulos tal como los recibe el bot de vuelta al tocarlos). */
export const RENEWAL_BUTTONS = {
  CALCULATE: { id: "RENOV_CALCULAR", title: "Calcular 🧮" },
  NOT_NOW: { id: "RENOV_AHORITA_NO", title: "Ahorita no" },
  SCHEDULE: { id: "RENOV_PROGRAMAR", title: "Sí, programar ✅" },
  LATER: { id: "RENOV_LUEGO", title: "Luego" },
  BOOK: { id: "RENOV_AGENDAR", title: "Sí, agéndala 📅" },
  ANOTHER_DAY: { id: "RENOV_OTRO_DIA", title: "Otro día" },
  CHANGE_DATE: { id: "RENOV_CAMBIAR_FECHA", title: "Cambiar fecha" }
} as const satisfies Record<string, MenuButton>;

/** Botón de quien ya tiene una cita sin confirmar (spec-55 E3c). */
export const CHANGE_DATE_BUTTONS: MenuButton[] = [RENEWAL_BUTTONS.CHANGE_DATE];

/**
 * Ya tiene una cita que nadie ha confirmado (texto A, aprobado por WD, spec-55 E3c): no se abre otra renovación; con
 * el botón puede cambiarle la fecha.
 */
export const OPEN_UNCONFIRMED_APPOINTMENT_TEXT =
  "Ya tienes una renovación en curso; un asesor te confirmará tu cita pronto. Si quieres cambiar la fecha, toca el botón.";

/** Ya tiene una cita confirmada o por confirmar su renovación (texto B, aprobado por WD, spec-55 E3c): sin botón. */
export const OPEN_CONFIRMED_APPOINTMENT_TEXT = "Ya tienes una renovación en curso; un asesor te contacta pronto.";

/** Aviso al cliente cuando el panel le cambia el día de su cita de renovación (aprobado por WD, spec-55 E3c). */
export function buildAppointmentRescheduledText(input: AppointmentRescheduledTextInput): string {
  return `📅 Cambiamos tu cita de renovación para el *${input.dayText}*. Un asesor te contactará ese día.`;
}

/** Botones de la oferta (quien entró escribiendo "renovar"). */
export const OFFER_BUTTONS: MenuButton[] = [RENEWAL_BUTTONS.CALCULATE, RENEWAL_BUTTONS.NOT_NOW];

/** Botones de la pregunta "¿Quieres programar tu renovación?". */
export const SCHEDULE_BUTTONS: MenuButton[] = [RENEWAL_BUTTONS.SCHEDULE, RENEWAL_BUTTONS.LATER];

/** Botones de la pregunta de la cita (mañana u otro día). */
export const APPOINTMENT_BUTTONS: MenuButton[] = [RENEWAL_BUTTONS.BOOK, RENEWAL_BUTTONS.ANOTHER_DAY];

/** Gancho de nivel que acompaña a la cuota estimada. */
const LEVEL_HOOK_TEXT =
  "🔥 ¡Continúa creciendo tu racha! Con 2 créditos más con buenas rachas 🔥 subes al siguiente nivel y puedes desbloquear mejores opciones.";

/** Respuesta cuando el cliente deja el flujo ("Ahorita no" / "Luego"). */
export const EXIT_TEXT = "Va, cuando quieras escribe *renovar* y lo retomamos 👌";

/** Respuesta cuando el cliente elige "Otro día" para la cita. */
export const ANOTHER_DAY_TEXT =
  "Va 👌 Un asesor te va a contactar para agendar tu renovación otro día. Cuando quieras, también puedes escribir *renovar*.";

/** Flujo de NO RENOVACIÓN (límite 0): sin oferta ni monto; se cierra el flujo sin pasar a asesor. */
export const NOT_AUTHORIZED_TEXT =
  "Debido a tu historial crediticio, no tienes opciones de renovación prontas. Vuelve a intentarlo un tiempo después.";

/** Respuesta cuando el monto escrito no es un número válido. */
export const AMOUNT_NOT_A_NUMBER_TEXT = "Escríbeme solo el número, por ejemplo *8000*.";

/** Pregunta de la cita para mañana. */
export const APPOINTMENT_QUESTION_TEXT =
  "Si hoy completas tu pago, mañana te agendamos la visita 📅\n¿Agendamos tu cita de renovación para mañana?";

/** Plazos en texto: "4, 8 y 12 semanas". */
function listTerms(input: RenewalTermsTextInput): string {
  const { terms } = input;
  if (terms.length <= 1) return `${terms.join("")} semanas`;
  return `${terms.slice(0, -1).join(", ")} y ${terms[terms.length - 1]} semanas`;
}

/** Solo para quien entra escribiendo "renovar": no vio la plantilla, así que se le resume racha, nivel, límite y plazos. */
export function buildOfferText(input: RenewalOfferTextInput): string {
  const { client, clientName } = input;
  const greeting = clientName ? `🎉 ${clientName}, mira lo que has logrado:` : "🎉 Mira lo que has logrado:";
  return (
    `${greeting}\n\n` +
    `🔥 Racha: *${client.racha} pagos* en tiempo y forma\n` +
    `🏅 *Nivel ${client.nivel}* con TandaYa\n\n` +
    `Si llegas a 3 créditos bien pagados, al tercero subes de nivel y se te abren mejores opciones 🚀\n\n` +
    `💰 Tu límite: *${formatPesos(client.limite)}*\n` +
    `📆 Plazos: ${listTerms({ terms: clientTerms({ client }) })}\n\n` +
    `¿Calculamos tus cuotas?`
  );
}

/** Pide el monto recordándole su límite. */
export function buildAskAmountText(input: RenewalLimitTextInput): string {
  return `💰 ¿De cuánto te gustaría tu siguiente impulso?\nTu límite es *${formatPesos(input.limit)}*. Escríbeme el monto, por ejemplo *8000*.`;
}

/** El monto pasó de su límite: se le pide uno igual o menor. */
export function buildAmountAboveLimitText(input: RenewalLimitTextInput): string {
  return `Tu límite es *${formatPesos(input.limit)}*, dame uno igual o menor 🙏`;
}

/** Lista con SOLO los plazos del cliente; cada opción trae su cuota estimada para que compare antes de elegir. */
export function buildTermList(input: RenewalTermListInput): WhatsAppListInput {
  const { client, amount } = input;
  return {
    bodyText: `📆 Con *${formatPesos(amount)}*, ¿en cuántas semanas lo quieres pagar?`,
    buttonText: "Ver plazos",
    rows: clientTerms({ client }).map((termWeeks) => ({
      id: `${RENEWAL_TERM_OPTION_PREFIX}${termWeeks}`,
      title: `${termWeeks} semanas`,
      description: `~${formatPesos(calculateWeeklyPayment({ amount, termWeeks, weeklyRate: client.tasaSemanal }))}/semana`
    }))
  };
}

/** Monto, plazo y cuota, un dato por línea para que se lea de un vistazo en WhatsApp. */
function buildRequestSummary(input: RenewalRequestTextInput): string {
  const { request } = input;
  return (
    `💰 Monto: *${formatPesos(request.amount)}*\n` +
    `📆 Plazo: *${request.termWeeks} semanas*\n` +
    `💵 Tu tanda: *~${formatPesos(request.weeklyPayment)}/semana*`
  );
}

/** Cuota estimada de la solicitud y la pregunta de si quiere programar la renovación. */
export function buildWeeklyPaymentText(input: RenewalRequestTextInput): string {
  return (
    `🧮 *Tu cálculo (estimado)*\n\n` +
    `${buildRequestSummary(input)}\n\n` +
    `${LEVEL_HOOK_TEXT}\n\n` +
    `¿Quieres programar tu renovación?`
  );
}

/**
 * La respuesta al cambiarle la fecha a su cita (spec-55 E3c), igual que al agendarla: para mañana, la confirmación con
 * su resumen (monto, plazo y cuota guardados en la cita); "otro día", `ANOTHER_DAY_TEXT`. Si ya no se pudo cambiar (la
 * confirmaron en medio) o la cita guardada no se puede leer, el texto B.
 */
export function buildChangedAppointmentText(input: ChangedAppointmentTextInput): string {
  const { appointment } = input;
  if (!appointment) return OPEN_CONFIRMED_APPOINTMENT_TEXT;
  if (appointment.status === RENEWAL_APPOINTMENT_STATUS.PENDING_DATE) return ANOTHER_DAY_TEXT;
  const request = requestOfAppointment({ appointment });
  return request ? buildAppointmentBookedText({ request }) : OPEN_CONFIRMED_APPOINTMENT_TEXT;
}

/** Confirmación de la cita agendada para mañana, con el resumen de la solicitud. */
export function buildAppointmentBookedText(input: RenewalRequestTextInput): string {
  return (
    `¡Listo! 🙌 En unos momentos un asesor confirmará tu cita de mañana con:\n\n` +
    `${buildRequestSummary(input)}\n\n` +
    `Recuerda completar tu pago de hoy 💪\n` +
    `Si ya hiciste tu pago, haz caso omiso.`
  );
}
