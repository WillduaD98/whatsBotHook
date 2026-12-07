// Zona que se está dibujando o editando en el mapa: nueva (el centro lo pone el equipo con un clic) o una existente
// (se mueve y se agranda arrastrando). Al guardar se manda solo lo de `toCircleBody` (WD, decisión 3).
import { useCallback, useState } from 'react';
import { createCoverageCircle, NEW_CIRCLE_DRAFT, toCircleBody, updateCoverageCircle } from '../../lib/coverage';
import type { CircleDraft, CircleDraftChangesInput, CircleDraftInput, CircleDraftState } from '../../types/coverage.types';

/** Estado de la zona en edición y cómo guardarla (alta o cambio) o activarla/desactivarla. */
export function useCircleDraft(input: CircleDraftInput): CircleDraftState {
  const { authToken, cityId, action } = input;
  const [draft, setDraft] = useState<CircleDraft | null>(null);
  const cancel = () => setDraft(null);
  // Estable (useCallback): el buscador de Google la usa dentro de su efecto sin volver a montarse.
  const update = useCallback((changes: CircleDraftChangesInput) => {
    setDraft((current) => (current ? { ...current, ...changes } : current));
  }, []);

  const save = () => {
    const body = draft ? toCircleBody({ draft }) : null;
    if (!draft || !body) return;
    const id = draft.id;
    const request = id
      ? () => updateCoverageCircle({ authToken, id, patch: body })
      : () => createCoverageCircle({ authToken, cityId, circle: body });
    action.run({ request, onSaved: cancel });
  };

  const toggleActive = () => {
    const id = draft?.id;
    if (!draft || !id) return;
    action.run({ request: () => updateCoverageCircle({ authToken, id, patch: { active: !draft.active } }), onSaved: cancel });
  };

  return {
    draft,
    startNew: () => setDraft(NEW_CIRCLE_DRAFT),
    edit: ({ circle }) => setDraft({ ...circle }),
    update,
    cancel,
    save,
    toggleActive
  };
}
