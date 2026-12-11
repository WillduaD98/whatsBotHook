// Estado de la ventana "Días inhábiles" de la Cartera (spec-50 E1): si está abierta, el año que se ve, la lista que
// manda el servidor y el envío de "Agregar día" o "Quitar". La lista se carga al abrir y al cambiar de año; un cambio
// guardado la reemplaza con la que responde el servidor (ya cambiada).
import { useCallback, useEffect, useState } from 'react';
import {
  addNonWorkingDay,
  fetchNonWorkingDays,
  NON_WORKING_DAYS_LOAD_ERROR_MESSAGE,
  NON_WORKING_DAYS_SAVE_ERROR_MESSAGE,
  removeNonWorkingDay
} from '../../../lib/calendar';
import type { ApiAccessInput } from '../../../types/api.types';
import type { NonWorkingDayChange, NonWorkingDaysDto, NonWorkingDaysState } from '../../../types/calendar.types';
import { useDialogSubmit } from '../../ui/useDialogSubmit';

/** La ventana, su lista y sus acciones; si la sesión vence (401) avisa con `onUnauthorized`. */
export function useNonWorkingDays(input: ApiAccessInput): NonWorkingDaysState {
  const { authToken, onUnauthorized } = input;
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState<number | null>(null);
  const [data, setData] = useState<NonWorkingDaysDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: NON_WORKING_DAYS_SAVE_ERROR_MESSAGE });

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setLoadError(null);
    fetchNonWorkingDays({ authToken, year })
      .then((outcome) => {
        if (!active) return;
        if (outcome.status === 'unauthorized') onUnauthorized();
        else setData(outcome.data);
      })
      .catch((e: unknown) => {
        if (active) setLoadError(e instanceof Error ? e.message : NON_WORKING_DAYS_LOAD_ERROR_MESSAGE);
      });
    return () => {
      active = false;
    };
  }, [open, year, authToken, onUnauthorized]);

  const change = useCallback(
    async (picked: NonWorkingDayChange) => {
      const send = picked.action === 'ADD' ? addNonWorkingDay : removeNonWorkingDay;
      await run({ send: () => send({ authToken, day: picked.day }), onDone: ({ data: changed }) => setData(changed) });
    },
    [authToken, run]
  );

  return {
    open,
    data,
    loadError,
    saving,
    error,
    show: () => {
      clearError();
      setOpen(true);
    },
    close: () => setOpen(false),
    shiftYear: ({ step }) => {
      if (data) setYear(data.year + step);
    },
    change
  };
}
