// Errores del chat del panel (spec-49): la consulta de una página del historial no tiene la forma esperada. Sale 400
// con el texto genérico de "datos inválidos"; el panel nunca la manda así.
import { DomainError, INVALID_DATA_CODE, INVALID_DATA_MESSAGE, INVALID_DATA_STATUS } from "./DomainError.js";

/** `?before=`/`?limit=` mal formados, fuera de rango o con otra llave: 400 antes de tocar la base. */
export class ChatPageQueryInvalidError extends DomainError {
  constructor() {
    super({ message: INVALID_DATA_MESSAGE, status: INVALID_DATA_STATUS, code: INVALID_DATA_CODE });
  }
}
