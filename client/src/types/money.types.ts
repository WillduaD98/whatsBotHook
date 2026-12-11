// Types del formato de dinero del panel (client/src/lib/money.ts). Solo types (§25).

/** Entrada de `pesosText`: el monto y si se escriben los centavos ("$1,250.00") o no ("$15,000"). */
export type PesosFormatInput = {
  amount: number;
  withCents: boolean;
};
