// Types comunes de los flujos del bot (flows/*.flow.ts): lo que devuelve cada paso. Solo types (§2).

/** Resultado común de los flujos (`handle*Flow`): si atendió y si hay que mandar el menú principal. */
export type FlowStepResult = {
  handled: boolean;
  goToMainMenu?: boolean;
};
