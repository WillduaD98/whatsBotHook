// Types de los tests del reporte de "no te entendí" (spec-23 paso 1). Solo types (CLAUDE.md §2).
import type { UnknownReplyLean } from '../../types/unknownReport.types.js';

/** Entrada de `replyOn` (unknownReport.mapper.test.ts): el día y, si cambian, los demás campos del "no te entendí". */
export type ReplyOnInput = {
  day: string;
  overrides?: Partial<UnknownReplyLean>;
};
