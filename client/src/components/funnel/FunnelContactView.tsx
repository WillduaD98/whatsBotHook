// Vista "Detalles del contacto" dentro del Embudo (spec-14 A5b, diseño aprobado por WD): reemplaza al tablero sin
// salir de la pantalla. En escritorio, dos columnas (ficha 40 % y chat 60 %), cada una con su propio scroll; en el
// celular, una a la vez con las pestañas "Ficha" / "Chat". La fila de las columnas tiene el alto que queda en la
// pantalla (spec-14 A5d): así el historial del chat hace scroll dentro y la caja para escribir queda a la vista.
import React from 'react';
import type { FunnelContactViewProps } from '../../types/funnelDetail.types';
import { FunnelChatColumn } from './FunnelChatColumn';
import { FunnelContactBar } from './FunnelContactBar';
import { FunnelContactTabs } from './FunnelContactTabs';
import { FunnelLeadDetail } from './FunnelLeadDetail';

/** Barra, pestañas (celular) y las dos columnas; la que no está elegida se oculta solo en el celular. */
export const FunnelContactView: React.FC<FunnelContactViewProps> = ({ screen, contactBlock, authToken, onUnauthorized }) => {
  const { lead, move, attended, pane, confirmVisit } = screen;
  const card = lead.detail?.card ?? null;

  return (
    <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-4">
      <FunnelContactBar
        card={card}
        onBack={screen.closeDetail}
        onOpenMove={move.open}
        onOpenAttended={attended.open}
        onOpenBlock={contactBlock.open}
      />
      <FunnelContactTabs pane={pane} onSelect={screen.selectPane} />
      <div className="tw:grid tw:min-h-0 tw:flex-1 tw:grid-rows-[minmax(0,1fr)] tw:gap-6 tw:md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className={`tw:min-h-0 tw:overflow-y-auto tw:pr-1 ${pane === 'ficha' ? '' : 'tw:hidden tw:md:block'}`}>
          <FunnelLeadDetail
            detail={lead.detail}
            error={lead.error}
            onOpenAttended={attended.open}
            authToken={authToken}
            onUnauthorized={onUnauthorized}
            open={confirmVisit.open}
            openReschedule={screen.reschedule.open}
          />
        </div>
        <div className={`tw:min-h-0 tw:flex-col ${pane === 'chat' ? 'tw:flex' : 'tw:hidden tw:md:flex'}`}>
          <FunnelChatColumn
            detail={lead.detail}
            authToken={authToken}
            onUnauthorized={onUnauthorized}
            onShowFicha={() => screen.selectPane({ pane: 'ficha' })}
          />
        </div>
      </div>
    </div>
  );
};
