// Encabezado de la Cartera: título, los contadores de comprobantes por revisar (spec-37), buscador (busca en el
// servidor por nombre o número de crédito al darle Enter), "Recordatorios no enviados" (spec-50 E3), "Días inhábiles"
// (spec-50 E1) y botón para volver a los chats.
import React from 'react';
import { ArrowLeft, BellOff, CalendarOff, Search } from 'lucide-react';
import { BUTTON_BASE_CLASS } from '../../lib/buttons';
import { PORTFOLIO_SEARCH_LABEL } from '../../lib/portfolio';
import type { PortfolioHeaderProps } from '../../types/portfolio.types';
import { PortfolioProofCounters } from './PortfolioProofCounters';

/** Clases de los botones del encabezado ("Recordatorios no enviados", "Días inhábiles" y "Volver"). */
const HEADER_BUTTON_CLASS = `${BUTTON_BASE_CLASS} tw:flex tw:h-11 tw:items-center tw:gap-2 tw:rounded-xl tw:border tw:border-line tw:bg-transparent tw:px-4 tw:text-sm tw:text-ink tw:hover:bg-surface`;

/** Título y subtítulo a la izquierda; contadores, buscador y "Volver" a la derecha (abajo en el celular). */
export const PortfolioHeader: React.FC<PortfolioHeaderProps> = ({ list, proofs, onOpenCalendar, onOpenNotSent, onBack }) => (
  <header className="tw:flex tw:flex-wrap tw:items-end tw:justify-between tw:gap-4">
    <div>
      <h1 className="tw:m-0 tw:font-display tw:text-3xl tw:font-semibold">Cartera</h1>
      <p className="tw:m-0 tw:mt-1 tw:text-sm tw:text-muted">Quién paga hoy, quién se atrasó y qué hacer con cada uno</p>
    </div>
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
      <PortfolioProofCounters list={list} proofs={proofs} />
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          list.search();
        }}
        className="tw:flex tw:h-11 tw:items-center tw:gap-2 tw:rounded-xl tw:border tw:border-line tw:bg-surface tw:px-3 tw:text-muted"
      >
        <Search size={18} aria-hidden="true" />
        <label htmlFor="portfolio-search" className="tw:sr-only">{PORTFOLIO_SEARCH_LABEL}</label>
        <input
          id="portfolio-search"
          type="search"
          value={list.query}
          onChange={(event) => list.setQuery({ query: event.target.value })}
          placeholder={PORTFOLIO_SEARCH_LABEL}
          className="tw:w-56 tw:border-0 tw:bg-transparent tw:text-sm tw:text-ink tw:outline-none"
        />
      </form>
      <button type="button" onClick={onOpenNotSent} className={HEADER_BUTTON_CLASS}>
        <BellOff size={18} aria-hidden="true" />
        Recordatorios no enviados
      </button>
      <button type="button" onClick={onOpenCalendar} className={HEADER_BUTTON_CLASS}>
        <CalendarOff size={18} aria-hidden="true" />
        Días inhábiles
      </button>
      <button
        type="button"
        onClick={onBack}
        className={HEADER_BUTTON_CLASS}
      >
        <ArrowLeft size={18} aria-hidden="true" />
        Volver
      </button>
    </div>
  </header>
);
