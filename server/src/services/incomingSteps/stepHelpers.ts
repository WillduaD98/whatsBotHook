// Piezas compartidas por los grupos de la escalera de un mensaje entrante (spec-02 Fase 2): los desenlaces,
// cómo correr las reglas de un grupo en orden, las opciones de envío por el número que recibió el mensaje y el
// resultado de un flujo (menú principal, atendido o sigue).
import { sendMainMenu } from "../../flows/mainMenu.flow.js";
import type { SendOptions } from "../../shared/whatsapp.types.js";
import type {
  HandledIfInput,
  IncomingMessageContext,
  ResolveFlowResultInput,
  RunRulesInput,
  StepOutcome
} from "../../types/incomingMessage.types.js";

/** El grupo atendió el mensaje: la escalera termina aquí. */
export const HANDLED: StepOutcome = { kind: "HANDLED" };

/** El grupo contestó "no te entendí": la escalera termina sin reiniciar el contador de "no entendí" seguidos. */
export const HANDLED_UNKNOWN: StepOutcome = { kind: "HANDLED_UNKNOWN" };

/** El grupo no aplica: sigue el siguiente. */
export const NEXT: StepOutcome = { kind: "NEXT" };

/** Opciones de envío por el número de WhatsApp que recibió el mensaje. */
export function sendOpts(context: IncomingMessageContext): SendOptions {
  return { senderPhoneNumberId: context.phoneNumberId };
}

/** `HANDLED` si la regla actuó; `NEXT` si no. */
export function handledIf(input: HandledIfInput): StepOutcome {
  return input.acted ? HANDLED : NEXT;
}

/** Corre las reglas de un grupo en orden; la primera que no devuelve `NEXT` decide. */
export async function runRules(input: RunRulesInput): Promise<StepOutcome> {
  const { context, rules } = input;
  for (const rule of rules) {
    const outcome = await rule(context);
    if (outcome.kind !== "NEXT") return outcome;
  }
  return NEXT;
}

/**
 * Texto del botón tocado, para reconocer botones de plantilla y la entrada a renovación: el título, o el id si no hay
 * título. `undefined` si el mensaje no trae botón.
 */
export function tappedButtonText(context: IncomingMessageContext): string | undefined {
  return context.content.interactiveBtnTitle ?? context.content.interactiveBtnId;
}

/** Manda el menú principal y termina la escalera. */
export async function mainMenuHandled(context: IncomingMessageContext): Promise<StepOutcome> {
  await sendMainMenu({ waId: context.waId, phoneNumberId: context.phoneNumberId });
  return HANDLED;
}

/** Resultado de un `handle*Flow`: `goToMainMenu` → menú principal; `handled` → termina; si no, sigue bajando. */
export async function resolveFlowResult(input: ResolveFlowResultInput): Promise<StepOutcome> {
  const { context, result } = input;
  if (result.goToMainMenu) return mainMenuHandled(context);
  return handledIf({ acted: result.handled });
}
