// Types de la caracterización de las entradas del número de crédito (spec-56 E1a R3, Opción A). Solo types (CLAUDE.md §2).

/** Un crédito guardado en la BD falsa, ya en su forma canónica (solo dígitos), como lo deja la app. */
export type StoredCreditNumber = {
  numeroCredito: string;
  activo: boolean;
  waId: string;
  phoneEditedAt: Date | null;
};

/** Filtro de `findCreditByNumber` / `findCreditForPhone` (el segundo agrega el teléfono con sus variantes). */
export type FakeCreditLookupFilter = {
  numeroCredito: string;
  activo: boolean;
  waId?: { $in: string[] };
};

/** Filtro de `readEditedPhones`: los créditos del CSV con el teléfono corregido a mano. */
export type FakeEditedPhonesFilter = {
  numeroCredito: { $in: string[] };
};

/** Entrada de `csvRow`: el número de crédito tal como viene escrito en la fila del CSV. */
export type CreditNumberRowInput = {
  numeroCredito: string;
};
