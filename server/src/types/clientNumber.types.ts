// Types del número de cliente (spec-56): la decisión de cada fila del CSV con el formato nuevo (cambia de número,
// se actualiza, es nueva o se rechaza), lo que se lee de BD para decidir, el resumen de la vista previa, el cambio de
// número de un crédito con todo su historial (E1b), la carga que lo aplica, la traducción de un número de cliente
// tecleado a su crédito sin liquidar (E1c) y las confirmaciones de "mismo cliente" (spec-60). Solo types (§2).
import type { ClientSession } from "mongoose";
import type { z } from "zod";
import type { clientNumberConfirmationSchema } from "../schemas/clientNumberConfirmation.schema.js";
import type { CreditLean, UpsertCreditsError } from "./credit.types.js";
import type { ClientNumber, CreditNumber } from "./creditNumber.types.js";
import type { CreditPaymentLean } from "./creditPayment.types.js";
import type { CreditsCsvLoadSummary, CreditsCsvPrepared, CreditsCsvRow, CreditsCsvUploadSummary } from "./creditsCsv.types.js";
import type { FlagLock } from "./systemFlag.types.js";
import type { WaId } from "./whatsapp.types.js";

/**
 * Lo que se lee de cada crédito guardado para decidir: su número de crédito, su número de cliente (si ya tiene) y si
 * está activo (para saber si es vigente, spec-55 E3b).
 */
export type ExistingCreditNumbersLean = Pick<CreditLean, "numeroCredito" | "numeroCliente" | "activo">;

/** Lo que se lee de cada cartera guardada para decidir: solo su número de crédito (spec-56 E1b R2). */
export type ExistingPaymentNumbersLean = Pick<CreditPaymentLean, "numeroCredito">;

/** Entrada de `isValidClientNumber`: el número de cliente ya en solo dígitos. */
export type ClientNumberInput = {
  numeroCliente: ClientNumber;
};

/** Los dos números de una fila, ya en solo dígitos: el de cliente (cv en la primera carga) y el de crédito (cn). */
export type RowNumbers = {
  clientNumber: ClientNumber;
  creditNumber: CreditNumber;
};

/** Números de una fila: válidos, o el motivo por el que se rechaza. */
export type RowNumbersOutcome = ({ ok: true } & RowNumbers) | { ok: false; reason: string };

/** Una fila con números válidos y su posición en las filas preparadas del CSV. */
export type NumberedRow = RowNumbers & {
  index: number;
};

/** Entrada de la revisión del archivo contra sí mismo: las filas con números válidos. */
export type FileConflictsInput = {
  rows: readonly NumberedRow[];
};

/**
 * Lo guardado en BD, ya en búsqueda rápida: el número de cliente de cada número de crédito (`null` = aún no tiene),
 * los números de cliente en uso, los números de crédito que solo tienen cartera, sin su crédito (también ocupados), y
 * los números de cliente que ya tienen un crédito vigente: activo y sin liquidar (spec-55 E3b, protección 2).
 */
export type ExistingNumbers = {
  clientNumberByCredit: ReadonlyMap<CreditNumber, ClientNumber | null>;
  clientNumbersInUse: ReadonlySet<ClientNumber>;
  orphanPaymentNumbers: ReadonlySet<CreditNumber>;
  clientNumbersWithCurrentCredit: ReadonlySet<ClientNumber>;
};

/**
 * Entrada de `toExistingNumbers`: los créditos y las carteras leídos de BD, y cuáles de esos créditos (los activos con
 * número de cliente) ya están liquidados.
 */
export type ExistingNumbersInput = {
  credits: readonly ExistingCreditNumbersLean[];
  payments: readonly ExistingPaymentNumbersLean[];
  settledNumbers: ReadonlySet<CreditNumber>;
};

/** Entrada de `countOf`: los números (o las decisiones) a contar. */
export type NumberCountInput = {
  values: readonly string[];
};

/**
 * Lo que dice BD de una fila: una de las decisiones, `TAKEN` = su número de crédito ya es de otro cliente, o
 * `HAS_CURRENT_CREDIT` = sería nueva, pero su número de cliente ya tiene un crédito vigente (spec-55 E3b, protección 2),
 * o `CONFIRM_SAME_CLIENT` = su número de crédito ya existe sin número de cliente y su número de cliente no está en uso:
 * WD confirma si es el mismo cliente (spec-60).
 */
export type RowDbOutcome = "MIGRATE" | "UPDATE" | "NEW" | "TAKEN" | "HAS_CURRENT_CREDIT" | "CONFIRM_SAME_CLIENT";

/** Entrada de la decisión de una fila contra BD: sus números y lo guardado. */
export type RowAgainstDbInput = RowNumbers & {
  existing: ExistingNumbers;
};

/**
 * Qué pasa con una fila (spec-56, "Bordes de E1"): `MIGRATE` = el crédito de hoy (cv) recibe su número de cliente y,
 * si cn ≠ cv, su número nuevo; `UPDATE` = ya está con ese número de cliente, carga normal; `NEW` = crédito nuevo;
 * `CONFIRM` = espera la confirmación de WD (solo en la vista previa, spec-60); `CONFIRMED` = WD la confirmó: recibe su
 * número de cliente y sigue como `UPDATE`; `REJECT` = se salta, con su motivo.
 */
export type ClientNumberRowDecision =
  | ({ kind: "MIGRATE" | "UPDATE" | "NEW" | "CONFIRM" | "CONFIRMED"; index: number } & RowNumbers)
  | { kind: "REJECT"; index: number; reason: string };

/**
 * Las confirmaciones de "mismo cliente" ya revisadas (spec-60): por posición en las filas preparadas, el par que WD
 * confirmó.
 */
export type ConfirmedRows = ReadonlyMap<number, RowNumbers>;

/**
 * Entrada de `classifyClientNumberRows`: las filas preparadas del CSV, lo guardado en BD y, al Aplicar, las filas
 * confirmadas (sin `confirmed`, la vista previa: los casos de "mismo cliente" quedan por confirmar).
 */
export type ClientNumberClassifyInput = {
  rows: readonly CreditsCsvRow[];
  existing: ExistingNumbers;
  confirmed?: ConfirmedRows;
};

/** Entrada de `toRowDecision`: la posición de la fila, sus números, lo que dijo BD y las confirmaciones (si es Aplicar). */
export type RowDecisionInput = RowNumbers & {
  index: number;
  outcome: RowDbOutcome;
  confirmed: ConfirmedRows | undefined;
};

/** Una confirmación de "mismo cliente" como la manda el panel, ya validada con Zod (números en solo dígitos). */
export type ClientNumberConfirmation = z.output<typeof clientNumberConfirmationSchema>;

/** Entrada de `readClientNumberConfirmations`: el body del multipart, tal como llega (frontera, §17). */
export type ConfirmationsBodyInput = {
  body: unknown;
};

/** Entrada de `toConfirmedRows`: el archivo alineado y las confirmaciones ya validadas. */
export type ConfirmedRowsInput = {
  prepared: CreditsCsvPrepared;
  confirmations: readonly ClientNumberConfirmation[];
};

/** Lo que se lee de un crédito "por confirmar" para la pista de la vista previa (spec-60): nombre y WhatsApp guardados. */
export type StoredCreditContactLean = Pick<CreditLean, "numeroCredito" | "nombre" | "waId">;

/**
 * Una fila "Para confirmar" de la vista previa (spec-60): su fila real, sus números, el nombre y el WhatsApp guardados
 * y los del CSV (`null` si no hay o no es válido), y si los dos WhatsApp coinciden (solo informa, no decide).
 */
export type SameClientCandidateDto = {
  fila: number;
  numeroCredito: CreditNumber;
  numeroCliente: ClientNumber;
  nombreGuardado: string;
  waIdGuardado: WaId | null;
  nombreCsv: string;
  waIdCsv: WaId | null;
  whatsappCoincide: boolean;
};

/** Entrada de `toSameClientCandidates`: el archivo alineado, las decisiones y los créditos guardados de esas filas. */
export type SameClientCandidatesInput = AcceptedCsvInput & {
  stored: readonly StoredCreditContactLean[];
};

/** Entrada de `rejectUnassignedRows`: las decisiones y las posiciones cuya asignación no coincidió con la BD. */
export type UnassignedRowsInput = ClientNumberPreviewInput & {
  unassigned: ReadonlySet<number>;
};

/**
 * Resumen de la vista previa del formato nuevo (spec-56), con las llaves del contrato del panel: recibidas, rechazadas
 * (`omitidos`) con su fila y motivo, y cuántas cambian de número, cuántas son nuevas y cuántas se actualizan.
 * `porConfirmar` (spec-60) cuenta las de "mismo cliente": están en `recibidos` y en ningún otro conteo.
 */
export type ClientNumberPreviewCounts = CreditsCsvLoadSummary & {
  migrados: number;
  nuevos: number;
  actualizados: number;
  porConfirmar: number;
};

/** La vista previa completa: los conteos y las filas "Para confirmar" con su pista (spec-60). */
export type ClientNumberPreview = ClientNumberPreviewCounts & {
  filasPorConfirmar: SameClientCandidateDto[];
};

/** Entrada de `toClientNumberPreview` y de `toCreditNumberMigrations`: la decisión de cada fila. */
export type ClientNumberPreviewInput = {
  decisions: readonly ClientNumberRowDecision[];
};

/**
 * Cambio de número de un crédito (spec-56 E1b, una fila MIGRATE): de su número de hoy (cv) a su número nuevo (cn), y
 * su número de cliente, que es cv. Con cn = cv solo se le pone el número de cliente.
 */
export type CreditNumberMigrationInput = {
  from: CreditNumber;
  to: CreditNumber;
  clientNumber: ClientNumber;
};

/** Entrada de cada paso del cambio de número: el cambio y la sesión de su transacción (todas las escrituras la llevan). */
export type CreditNumberMigrationStepInput = CreditNumberMigrationInput & {
  session: ClientSession;
};

/** Un paso del cambio de número: mueve una colección de cv a cn dentro de la transacción del crédito. */
export type CreditNumberMigrationStep = (input: CreditNumberMigrationStepInput) => Promise<void>;

/** Entrada de correr pasos del cambio de número en una transacción: el cambio (cv → cn) y los pasos, en orden. */
export type CreditNumberStepsRunInput = {
  migration: CreditNumberMigrationInput;
  steps: readonly CreditNumberMigrationStep[];
};

/** Un número que mandó o tecleó el cliente (tal como llegó) y el WhatsApp desde el que escribe (spec-56 E1c). */
export type TypedCreditNumber = {
  waId: WaId;
  number: string;
};

/** Entrada de `readClientNumberTranslations`: los números a traducir, cada uno con su teléfono. */
export type ClientNumberTranslationsInput = {
  typed: readonly TypedCreditNumber[];
};

/** Lo que se lee de un crédito del teléfono cuyo número de crédito coincide con lo tecleado: ese número gana. */
export type PhoneCreditNumberLean = Pick<CreditLean, "numeroCredito" | "waId">;

/** Lo que se lee de una cartera liquidada para descartar su crédito como traducción: solo su número de crédito. */
export type SettledCreditNumberLean = Pick<CreditPaymentLean, "numeroCredito">;

/** De un teléfono: el crédito sin liquidar al que se traduce cada número de cliente (uno solo; si no, no está). */
export type PhoneClientNumberTranslations = ReadonlyMap<ClientNumber, CreditLean>;

/** Por teléfono (normalizado, 52), sus traducciones de número de cliente → crédito sin liquidar (spec-56 E1c). */
export type ClientNumberTranslations = ReadonlyMap<WaId, PhoneClientNumberTranslations>;

/**
 * Entrada de `toClientNumberTranslations`: los créditos del teléfono que ya coinciden por número de crédito (esos no
 * se traducen), los créditos activos con ese número de cliente y los números de crédito ya liquidados.
 */
export type ClientNumberTranslationsBuildInput = {
  phoneCredits: readonly PhoneCreditNumberLean[];
  candidates: readonly CreditLean[];
  settledNumbers: ReadonlySet<CreditNumber>;
};

/** Entrada de `readSettledCreditNumbers`: los números de crédito que se revisan (spec-56 E1c y E2). */
export type SettledCreditNumbersInput = {
  numbers: readonly CreditNumber[];
};

/**
 * Entrada de `isUnsettledCredit`, la regla única de "sin liquidar" (spec-56 E1c y E2): el crédito y los números de
 * crédito cuya cartera ya tiene `settledAt`.
 */
export type UnsettledCreditInput = {
  credit: Pick<CreditLean, "numeroCredito">;
  settledNumbers: ReadonlySet<CreditNumber>;
};

/**
 * Entrada de `toPhoneCreditOutcome`: TODOS los créditos de un WhatsApp, activos o no (para saber si está registrado), y
 * cuáles de los activos ya están liquidados (spec-56 E2).
 */
export type PhoneCreditPickInput = {
  credits: readonly CreditLean[];
  settledNumbers: ReadonlySet<CreditNumber>;
};

/**
 * Resultado de reconocer a un cliente por su WhatsApp (spec-56 E2): su único crédito activo sin liquidar (`found`), sin
 * ningún crédito con ese WhatsApp (`notRegistered`), registrado pero sin ninguno activo sin liquidar (`allSettled`: los
 * dados de baja cuentan aquí) o con más de uno (`ambiguous`). `notRegistered` y `ambiguous` piden el número;
 * `allSettled` ofrece solicitar un crédito.
 */
export type PhoneCreditOutcome =
  | { kind: "found"; credit: CreditLean }
  | { kind: "notRegistered" }
  | { kind: "allSettled" }
  | { kind: "ambiguous" };

/** Entrada de las lecturas de una traducción: todas las traducciones leídas y el teléfono que escribe. */
export type PhoneTranslationsInput = {
  translations: ClientNumberTranslations;
  waId: WaId;
};

/** Entrada de `translatedCreditOf`: las traducciones, el teléfono y el número tal como llegó. */
export type TranslatedCreditInput = PhoneTranslationsInput & {
  number: string;
};

/** Entrada de `toAcceptedCsv`: el CSV preparado y la decisión de cada una de sus filas (en el mismo orden). */
export type AcceptedCsvInput = ClientNumberPreviewInput & {
  prepared: CreditsCsvPrepared;
};

/**
 * Entrada de `countUpdatedRows` (spec-56, "Se actualizaron" por decisiones): las decisiones, el archivo alineado y los
 * errores del resumen final (con la fila original del CSV).
 */
export type UpdatedRowsCountInput = AcceptedCsvInput & {
  errores: readonly UpsertCreditsError[];
};

/** Entrada de `originalRowOf`: el archivo alineado y el índice de una fila en él. */
export type OriginalRowInput = {
  prepared: CreditsCsvPrepared;
  index: number;
};

/**
 * Entrada de la carga del CSV de créditos (con o sin número de cliente): el archivo ya leído y alineado y, con el
 * formato nuevo, las filas que WD confirmó como "mismo cliente" (spec-60; sin ellas, ninguna).
 */
export type CreditsUploadInput = {
  prepared: CreditsCsvPrepared;
  confirmed?: ConfirmedRows;
};

/** Condición de Mongo "sin NumeroCliente" sobre el campo `numeroCliente`: falta, es `null` o es `""` (spec-60). */
export type WithoutClientNumberFilter = {
  $in: Array<string | null>;
};

/** Entrada de la asignación de las filas confirmadas: las decisiones y el dueño de la marca, para renovarla. */
export type ConfirmedAssignmentsInput = ClientNumberPreviewInput & FlagLock;

/** Entrada de la aplicación ya con la marca tomada (spec-56 E1b-1): el archivo y el dueño de la marca, para renovarla. */
export type LockedUploadInput = CreditsUploadInput & FlagLock;

/** Entrada de la pasada final de citas (spec-56 E1c): los cambios de número aplicados y el dueño de la marca. */
export type LateAppointmentsInput = FlagLock & {
  migrations: readonly CreditNumberMigrationInput[];
};

/** Respuesta de la carga con el formato nuevo (spec-56 E1b): el resumen de siempre más cuántos cambiaron de número. */
export type ClientNumberApplyResult = CreditsCsvUploadSummary & {
  migrados: number;
};

/** Respuesta de `POST /api/credits/upload`: la de siempre con el formato viejo, o con `migrados` con el formato nuevo. */
export type CreditsUploadResult = CreditsCsvUploadSummary | ClientNumberApplyResult;
