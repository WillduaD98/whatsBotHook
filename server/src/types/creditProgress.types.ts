// Types del avance de un crédito (spec-42): en qué pago va y su saldo, como lo trae el CSV, la base guardada y el
// avance ya derivado que lee la Cartera. Las entradas de sus transiciones viven en creditPayment.types, que usa estos
// (nunca al revés, para no hacer un ciclo). Solo types (§2).

/** El avance de un crédito como lo trae una fila del CSV (spec-42): pagos totales, realizados y el saldo (si trae). */
export type CsvPaymentProgress = {
  totalPayments: number;
  paymentsMade: number;
  balance: number | null;
};

/**
 * La base del avance (spec-42, P2): lo que trajo el CSV (o lo que se conservó porque traía menos pagos, borde 3) y
 * cuándo se cargó. Lo que pasa después se deriva de los pagos (`paymentProgressOf`), no se suma aparte.
 */
export type CreditProgressBase = CsvPaymentProgress & {
  loadedAt: Date;
};

/**
 * El avance del crédito ya derivado (spec-42): pagos totales, realizados, restantes (nunca negativos) y el saldo
 * (`null` si el CSV no lo trajo). Se guarda en cada escritura para que la Cartera lo lea sin recalcular.
 */
export type CreditPaymentProgress = {
  totalPayments: number;
  paymentsMade: number;
  remainingPayments: number;
  balance: number | null;
};

/** Lectura del avance de una fila: el avance (o `null` si no trae esas columnas) o el motivo del rechazo. */
export type CsvProgressOutcome = { ok: true; progress: CsvPaymentProgress | null } | { ok: false; reason: string };
