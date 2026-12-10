// Encabezado del embudo: título, buscador (filtra lo ya cargado por nombre o número) y botón para volver a los chats.
import React from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { BUTTON_BASE_CLASS } from '../../lib/buttons';
import type { FunnelHeaderProps } from '../../types/funnelBoardProps.types';

/** Título y subtítulo a la izquierda; buscador y "Volver" a la derecha (abajo en el celular). */
export const FunnelHeader: React.FC<FunnelHeaderProps> = ({ query, onChange, onBack }) => (
  <header className="tw:flex tw:flex-wrap tw:items-end tw:justify-between tw:gap-4">
    <div>
      <h1 className="tw:m-0 tw:font-display tw:text-3xl tw:font-semibold">Embudo</h1>
      <p className="tw:m-0 tw:mt-1 tw:text-sm tw:text-muted">Dónde va cada persona, de su primer mensaje al crédito colocado</p>
    </div>
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
      <label className="tw:flex tw:h-11 tw:items-center tw:gap-2 tw:rounded-xl tw:border tw:border-line tw:bg-surface tw:px-3 tw:text-muted">
        <Search size={18} aria-hidden="true" />
        <span className="tw:sr-only">Buscar nombre o número</span>
        <input
          type="search"
          value={query}
          onChange={(event) => onChange({ query: event.target.value })}
          placeholder="Buscar nombre o número"
          className="tw:w-56 tw:border-0 tw:bg-transparent tw:text-sm tw:text-ink tw:outline-none"
        />
      </label>
      <button
        type="button"
        onClick={onBack}
        className={`${BUTTON_BASE_CLASS} tw:flex tw:h-11 tw:items-center tw:gap-2 tw:rounded-xl tw:border tw:border-line tw:bg-transparent tw:px-4 tw:text-sm tw:text-ink tw:hover:bg-surface`}
      >
        <ArrowLeft size={18} aria-hidden="true" />
        Volver
      </button>
    </div>
  </header>
);
