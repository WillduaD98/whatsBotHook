// Citas de renovación agendadas por el bot: se piden al abrir la pantalla y cada vez que cambia el filtro de estado.
// Cambiar el estado (spec-55 E3a), la fecha (spec-55 E3c) o capturar el crédito nuevo al renovar (spec-55 E3b-3) lo
// guarda en el servidor y pone en su renglón la cita como quedó.
import { useCallback, useEffect, useState } from 'react';
import { CITA_STATUS_SAVE_ERROR_MESSAGE, changeCitaStatus, fetchCitas } from '../../lib/pilotoPanel';
import type { ApiAccessInput } from '../../types/api.types';
import type {
  CitaStatusChangeHookInput,
  CitaStatusChangeInput,
  CitaStatusChangeState,
  CitaStatusFilter,
  CitaStatusFilterInput,
  CitasState,
  RenovacionCitaDto
} from '../../types/piloto.types';
import { useCitaReschedule } from './useCitaReschedule';
import { useRenewalCapture } from './useRenewalCapture';

/** Mensaje si falla sin texto del servidor. */
const CITAS_ERROR = 'Error al cargar las citas';

/** Guarda el estado elegido; mientras, `saving`. Si sale bien, avisa con la cita guardada; si no, deja el error. */
function useCitaStatusChange(input: CitaStatusChangeHookInput): CitaStatusChangeState {
  const { authToken, onUnauthorized, onSaved } = input;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changeStatus = async (change: CitaStatusChangeInput): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      const outcome = await changeCitaStatus({ authToken, ...change });
      if (outcome.status === 'unauthorized') return onUnauthorized();
      onSaved(outcome.data);
    } catch (e: unknown) {
      setError((e instanceof Error && e.message) || CITA_STATUS_SAVE_ERROR_MESSAGE);
    } finally {
      setSaving(false);
    }
  };

  return { changeStatus, saving, error };
}

/** Empieza filtrando "Por confirmar (mañana)". Si falla, la lista queda vacía con el error. 401 → `onUnauthorized`. */
export function useCitasRenovacion(input: ApiAccessInput): CitasState {
  const { authToken, onUnauthorized } = input;
  const [status, setStatusValue] = useState<CitaStatusFilter>('pendiente_confirmacion');
  const [citas, setCitas] = useState<RenovacionCitaDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onSaved = (saved: RenovacionCitaDto) => setCitas((current) => current.map((cita) => (cita.id === saved.id ? saved : cita)));
  const change = useCitaStatusChange({ authToken, onUnauthorized, onSaved });
  const reschedule = useCitaReschedule({ authToken, onUnauthorized, onSaved });
  const capture = useRenewalCapture({ authToken, onUnauthorized, onSaved });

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

  const setStatus = (chosen: CitaStatusFilterInput) => setStatusValue(chosen.status);
  return {
    status,
    setStatus,
    citas,
    loading,
    error: error ?? change.error,
    changeStatus: change.changeStatus,
    saving: change.saving,
    reschedule,
    capture
  };
}
