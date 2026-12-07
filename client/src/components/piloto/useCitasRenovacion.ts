// Citas de renovación agendadas por el bot: se piden al abrir la pantalla y cada vez que cambia el filtro de estado.
import { useCallback, useEffect, useState } from 'react';
import { fetchCitas } from '../../lib/pilotoPanel';
import type { ApiAccessInput } from '../../types/api.types';
import type { CitaStatusFilter, CitaStatusFilterInput, CitasState, RenovacionCitaDto } from '../../types/piloto.types';

/** Mensaje si falla sin texto del servidor. */
const CITAS_ERROR = 'Error al cargar las citas';

/** Empieza filtrando "Por confirmar (mañana)". Si falla, la lista queda vacía con el error. 401 → `onUnauthorized`. */
export function useCitasRenovacion(input: ApiAccessInput): CitasState {
  const { authToken, onUnauthorized } = input;
  const [status, setStatusValue] = useState<CitaStatusFilter>('pendiente_confirmacion');
  const [citas, setCitas] = useState<RenovacionCitaDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (filter: CitaStatusFilterInput) => {
      setLoading(true);
      setError(null);
      try {
        const outcome = await fetchCitas({ authToken, status: filter.status });
        if (outcome.status === 'unauthorized') return onUnauthorized();
        setCitas(outcome.data.items);
      } catch (e: unknown) {
        setError((e instanceof Error && e.message) || CITAS_ERROR);
        setCitas([]);
      } finally {
        setLoading(false);
      }
    },
    [authToken, onUnauthorized]
  );

  useEffect(() => {
    void load({ status });
  }, [load, status]);

  return { status, setStatus: (chosen) => setStatusValue(chosen.status), citas, loading, error };
}
