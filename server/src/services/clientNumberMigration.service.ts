// Cambio de número de un crédito con todo su historial (spec-56 E1b, "Migración: decisiones técnicas"): de su número
// de hoy (cv) a su número nuevo (cn), en una transacción por crédito (Atlas). Orden: cartera, bitácora de recordatorios
// (con la llave del gancho), mensajes, citas, perfil del piloto y al final el crédito, que es la marca de "ya cambió".
// Cada escritura filtra por cv, así que repetirlo no duplica nada. Al final de la carga se repite el paso de las citas
// (spec-56 E1c) por si el bot escribió una con cv mientras tanto. También la asignación del número de cliente de un
// "mismo cliente" confirmado (spec-60), sin cambio de número. Sin números en los logs (§22).
import { ClienteCredito } from "../models/ClienteCredito.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import { Message } from "../models/Message.js";
import { PaymentReminderLog } from "../models/PaymentReminderLog.js";
import { RenewalAppointment } from "../models/RenovacionCita.js";
import type {
  CreditNumberMigrationInput,
  CreditNumberMigrationStep,
  CreditNumberMigrationStepInput,
  CreditNumberStepsRunInput,
  RowNumbers,
  WithoutClientNumberFilter
} from "../types/clientNumber.types.js";

/**
 * "Sin NumeroCliente" en un filtro de Mongo (spec-60, definición única): el campo falta, es `null` o es `""`, igual que
 * la decisión de la fila (`toExistingNumbers` trata `""` como sin número). Lo usan el cambio de número de un crédito y
 * la asignación de "mismo cliente". Devuelve un filtro nuevo en cada llamada, para que nadie comparta ni mute uno.
 */
function withoutClientNumber(): WithoutClientNumberFilter {
  return { $in: [null, ""] };
}
import { runInTransaction } from "../utils/mongoTransaction.js";

/** La cartera del crédito pasa a cn. */
async function moveCreditPayment(input: CreditNumberMigrationStepInput): Promise<void> {
  await CreditPayment.updateOne({ numeroCredito: input.from }, { $set: { numeroCredito: input.to } }, { session: input.session });
}

/** La bitácora de recordatorios pasa a cn, incluida la llave del gancho (para no mandar un segundo gancho). */
async function moveReminderLogs(input: CreditNumberMigrationStepInput): Promise<void> {
  const { from, to, session } = input;
  await PaymentReminderLog.updateMany({ numeroCredito: from }, { $set: { numeroCredito: to } }, { session });
  await PaymentReminderLog.updateMany({ hookOnceKey: from }, { $set: { hookOnceKey: to } }, { session });
}

/** Los recordatorios mandados desde la Cartera pasan a cn (conservan el "último recordatorio" del renglón). */
async function moveMessages(input: CreditNumberMigrationStepInput): Promise<void> {
  await Message.updateMany({ numeroCredito: input.from }, { $set: { numeroCredito: input.to } }, { session: input.session });
}

/** Todas las citas de renovación del crédito, abiertas y cerradas, pasan a cn. */
async function moveRenewalAppointments(input: CreditNumberMigrationStepInput): Promise<void> {
  await RenewalAppointment.updateMany({ numeroCredito: input.from }, { $set: { numeroCredito: input.to } }, { session: input.session });
}

/** El perfil del piloto pasa a cn y recibe su número de cliente. */
async function moveProfiles(input: CreditNumberMigrationStepInput): Promise<void> {
  const { from, to, clientNumber, session } = input;
  await ClienteCredito.updateMany({ numeroCredito: from }, { $set: { numeroCredito: to, numeroCliente: clientNumber } }, { session });
}

/**
 * Al final, el crédito: pasa a cn con su número de cliente, solo si sigue en cv y aún no tenía número de cliente (marca
 * de cambio). Si ya no está así (cambió entre la decisión y el cambio), lanza para que la transacción deshaga los pasos
 * anteriores y nada del historial quede en cn sin su crédito (falla nuestra, §9; sin números en el mensaje).
 */
async function moveCredit(input: CreditNumberMigrationStepInput): Promise<void> {
  const { from, to, clientNumber, session } = input;
  const filter = { numeroCredito: from, numeroCliente: withoutClientNumber() };
  const result = await Credit.updateOne(filter, { $set: { numeroCredito: to, numeroCliente: clientNumber } }, { session });
  if (result.matchedCount !== 1) throw new Error("El crédito cambió antes de cambiarle el número; no se movió su historial");
}

/** Los pasos que solo cambian el número: con cn = cv no hace falta ninguno. */
const NUMBER_CHANGE_STEPS: readonly CreditNumberMigrationStep[] = [moveCreditPayment, moveReminderLogs, moveMessages, moveRenewalAppointments];

/** Los pasos que ponen el número de cliente (y cn, si cambia), siempre al final y en este orden. */
const CLIENT_NUMBER_STEPS: readonly CreditNumberMigrationStep[] = [moveProfiles, moveCredit];

/** Los pasos de este cambio, en orden: con cn = cv solo los del número de cliente. */
function stepsFor(input: CreditNumberMigrationInput): readonly CreditNumberMigrationStep[] {
  return input.from === input.to ? CLIENT_NUMBER_STEPS : [...NUMBER_CHANGE_STEPS, ...CLIENT_NUMBER_STEPS];
}

/**
 * Corre esos pasos en una sola transacción, uno tras otro (una sesión no admite escrituras en paralelo): o quedan
 * todos, o ninguno. Si falla, la excepción sube (falla nuestra, §9).
 */
async function runStepsInTransaction(input: CreditNumberStepsRunInput): Promise<void> {
  const { migration, steps } = input;
  await runInTransaction({
    work: async ({ session }) => {
      for (const step of steps) await step({ ...migration, session });
    }
  });
}

/**
 * Cambia el número de un crédito con todo su historial en una sola transacción: o quedan todas sus colecciones en cn,
 * o ninguna; si falla, el crédito queda como estaba.
 */
export async function migrateCreditNumber(input: CreditNumberMigrationInput): Promise<void> {
  await runStepsInTransaction({ migration: input, steps: stepsFor(input) });
}

/**
 * "Mismo cliente" confirmado por WD (spec-60): el crédito recibe su número de cliente sin cambiar de número, en una
 * transacción. Primero el crédito, solo si sigue sin número de cliente; si ya no (cambió entre la decisión y ahora),
 * no se escribe nada y responde `false` (la fila se rechaza). Si sí, sus perfiles del piloto que aún no tienen número
 * de cliente lo reciben también. Solo escribe el número de cliente; lo demás lo hace la carga de siempre.
 */
export async function assignConfirmedClientNumber(input: RowNumbers): Promise<boolean> {
  const { clientNumber, creditNumber } = input;
  const filter = { numeroCredito: creditNumber, numeroCliente: withoutClientNumber() };
  const change = { $set: { numeroCliente: clientNumber } };
  let assigned = false;
  await runInTransaction({
    work: async ({ session }) => {
      const credit = await Credit.updateOne(filter, change, { session });
      if (credit.matchedCount !== 1) return;
      await ClienteCredito.updateMany(filter, change, { session });
      assigned = true;
    }
  });
  return assigned;
}

/**
 * Repite, al final de la carga, el paso de las citas de un crédito que cambió de número (spec-56 E1c, decisión C): una
 * cita que el bot escribió con cv mientras corría la carga también pasa a cn. Es el mismo paso, así que repetirlo no
 * duplica nada; con cn = cv no hay nada que mover.
 */
export async function moveLateRenewalAppointments(input: CreditNumberMigrationInput): Promise<void> {
  if (input.from === input.to) return;
  await runStepsInTransaction({ migration: input, steps: [moveRenewalAppointments] });
}
