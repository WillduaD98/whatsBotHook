// Catálogo de niveles de la pantalla 🔥 Piloto (spec-55 E1): se pide al abrir y cada acción (agregar, editar, subir
// imagen, borrar) vuelve a pedirlo al salir bien, para mostrar lo que quedó guardado.
import { useCallback, useEffect, useState } from 'react';
import {
  createLoyaltyLevel,
  deleteLoyaltyLevel,
  fetchLoyaltyLevels,
  LOYALTY_LEVEL_LOAD_ERROR_MESSAGE,
  LOYALTY_LEVEL_SAVE_ERROR_MESSAGE,
  updateLoyaltyLevel,
  uploadLoyaltyLevelImage
} from '../../lib/loyaltyLevels';
import type { ApiAccessInput } from '../../types/api.types';
import type {
  LevelActionInput,
  LevelActionState,
  LevelActionsHookInput,
  LoyaltyLevelDto,
  LoyaltyLevelsList,
  LoyaltyLevelsState
} from '../../types/loyaltyLevel.types';

/** El catálogo: se pide al abrir; `reload` lo vuelve a pedir. Error: el del servidor o el de respaldo. */
function useLevelsList(input: ApiAccessInput): LoyaltyLevelsList {
  const { authToken, onUnauthorized } = input;
  const [levels, setLevels] = useState<LoyaltyLevelDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const outcome = await fetchLoyaltyLevels({ authToken });
      if (outcome.status === 'unauthorized') return onUnauthorized();
      setLevels(outcome.data.items);
      setError(null);
    } catch (e: unknown) {
      setError((e instanceof Error && e.message) || LOYALTY_LEVEL_LOAD_ERROR_MESSAGE);
    } finally {
      setLoading(false);
    }
  }, [authToken, onUnauthorized]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { levels, loading, error, reload };
}

/** Corre una acción: mientras, `saving`; si sale bien, recarga y responde `true`; si no, deja su error y `false`. */
function useLevelAction(input: LevelActionsHookInput): LevelActionState {
  const { onUnauthorized, reload } = input;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: LevelActionInput): Promise<boolean> => {
    setSaving(true);
    setError(null);
    try {
      const outcome = await action.call();
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return false;
      }
      await reload();
      return true;
    } catch (e: unknown) {
      setError((e instanceof Error && e.message) || LOYALTY_LEVEL_SAVE_ERROR_MESSAGE);
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { saving, error, run };
}

/** El catálogo con sus acciones; el error que se muestra es el de la última acción o, si no hay, el de la carga. */
export function useLoyaltyLevels(input: ApiAccessInput): LoyaltyLevelsState {
  const { authToken } = input;
  const list = useLevelsList(input);
  const action = useLevelAction({ onUnauthorized: input.onUnauthorized, reload: list.reload });
  return {
    levels: list.levels,
    loading: list.loading,
    saving: action.saving,
    error: action.error ?? list.error,
    create: (body) => action.run({ call: () => createLoyaltyLevel({ authToken, body }) }),
    update: (body) => action.run({ call: () => updateLoyaltyLevel({ authToken, body }) }),
    uploadImage: ({ number, imagen }) => action.run({ call: () => uploadLoyaltyLevelImage({ authToken, number, imagen }) }),
    remove: ({ number }) => action.run({ call: () => deleteLoyaltyLevel({ authToken, number }) })
  };
}
