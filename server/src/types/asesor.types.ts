// Types del modo asesor (estado ASESOR): la entrada para pasar la conversación a una persona, la entrada de la
// máquina de estados mientras el bot está callado y lo que devuelve. Solo types (§2).
import type { SendOptions, WaId } from "../shared/whatsapp.types.js";
import type { FlowStepResult, IncomingContent } from "./incomingMessage.types.js";

/** Entrada de `enterAsesor`: de quién es la conversación y desde qué número del negocio se responde. */
export type EnterAsesorInput = {
  waId: WaId;
  sendOptions?: SendOptions | undefined;
};

/** Entrada de `handleAsesorFlow`: el texto y el botón del mensaje y su forma `exitCandidate` (para "menú"/"regresar"). */
export type AsesorFlowInput = Pick<IncomingContent, "text" | "interactiveBtnId"> & {
  exitCandidate: string;
};

/** Resultado de `handleAsesorFlow`: el de cualquier flujo, más si hay que mandar el menú de preguntas frecuentes. */
export type AsesorFlowResult = FlowStepResult & {
  goToFaqMenu?: boolean;
};
