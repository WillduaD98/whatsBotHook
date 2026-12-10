// Types de la corrección del teléfono de un crédito desde la Cartera (spec-41): el cuerpo ya validado, la entrada del
// service, quién más usa el número (otros créditos activos y el perfil del piloto), la decisión pura (409 o cambiar,
// y si el perfil se mueve) y el ajuste de las filas del CSV para no pisar un teléfono corregido. Solo types (§2).
import type { CreditCsvLoadRow, CreditLean } from "./credit.types.js";
import type { ClienteCreditoLean } from "./clienteCredito.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Cuerpo de "Corregir teléfono" ya validado: el teléfono en la forma interna (52 + 10 dígitos). */
export type CreditPhoneBody = {
  waId: WaId;
};

/** Entrada de `toCreditPhoneBody`: el cuerpo crudo de la petición. */
export type CreditPhoneBodyInput = {
  body: unknown;
};

/**
 * Entrada de `changeCreditPhone`: el crédito, el teléfono nuevo ya normalizado, quién lo cambia (del token) y cuándo.
 */
export type CreditPhoneChangeInput = CreditPhoneBody & {
  numeroCredito: string;
  username: string;
  now: Date;
};

/** El crédito de un perfil del piloto, lo único que se lee de él para saber de quién es. */
export type ProfileCreditLean = Pick<ClienteCreditoLean, "numeroCredito">;

/**
 * El perfil del piloto que ya tiene el número: ninguno, uno de otro crédito con el nombre de su crédito activo, o uno
 * de otro crédito cuyo crédito está inactivo o ya no existe (`creditName: null`).
 */
export type PhoneOwnerProfile = { kind: "NONE" } | { kind: "OTHER"; creditName: string | null };

/**
 * Entrada de `decideCreditPhoneChange`: el nombre del crédito, los de otros créditos activos con el número y el
 * perfil.
 */
export type CreditPhoneDecisionInput = {
  creditName: string;
  otherCreditNames: readonly string[];
  owner: PhoneOwnerProfile;
};

/**
 * Lo que se hace con el teléfono nuevo: 409 porque es de otra persona, o se cambia; `moveProfile` = el perfil del
 * piloto del crédito pasa también al número nuevo (no, si ese número ya es del perfil de la misma persona).
 */
export type CreditPhoneDecision = { kind: "IN_USE" } | { kind: "CHANGE"; moveProfile: boolean };

/** Entrada de `isSamePersonName`: los dos nombres a comparar. */
export type SamePersonNameInput = {
  first: string;
  second: string;
};

/** Entrada de la lectura de quién más usa un teléfono: el crédito que lo quiere y el teléfono. */
export type PhoneOwnersLookupInput = CreditPhoneBody & {
  numeroCredito: string;
};

/** Quién más usa un teléfono: los nombres de otros créditos activos y el perfil del piloto que ya lo tiene. */
export type PhoneOwners = {
  otherCreditNames: string[];
  owner: PhoneOwnerProfile;
};

/** Entrada de `readEditedPhones`: los números de crédito (solo dígitos) de las filas del CSV. */
export type EditedPhonesLookupInput = {
  numerosCredito: readonly string[];
};

/** Un crédito con el teléfono corregido a mano: su número y el teléfono que ya tiene (el que el CSV no pisa). */
export type EditedCreditPhoneLean = Pick<CreditLean, "numeroCredito" | "waId">;

/**
 * Entrada de `withEditedPhones`: las filas del CSV y, por número de crédito, el teléfono corregido a mano de los
 * créditos que lo tienen.
 */
export type EditedPhonesRowsInput<TRow extends CreditCsvLoadRow> = {
  rows: readonly TRow[];
  editedPhones: ReadonlyMap<string, WaId>;
};
