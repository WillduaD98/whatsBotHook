// Types de los eventos a Meta que muestra la ficha del embudo (spec-17 C1b): el evento como llega del servidor, las
// props de su renglón y la entrada de los textos.
import type { z } from 'zod';
import type { metaEventDtoSchema } from '../schemas/funnel.schema';

/** Un evento a Meta de la persona, ya validado (sale del schema de la ficha). */
export type MetaEventDto = z.output<typeof metaEventDtoSchema>;

/** Props de los renglones "Meta · …" de la ficha: los eventos de la persona (puede venir `[]`). */
export type FunnelMetaEventsProps = {
  events: MetaEventDto[];
};

/** Nombre en español por nombre de evento de Meta (puede no tenerlo: entonces se muestra el original). */
export type MetaEventLabels = Readonly<Partial<Record<string, string>>>;

/** Entrada de `metaEventLine` y de `metaEventDetailLine` (spec-29): un evento de la persona. */
export type MetaEventLineInput = {
  event: MetaEventDto;
};
