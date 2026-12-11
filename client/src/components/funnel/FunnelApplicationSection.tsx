// Sección "Solicitud" de la ficha (spec-31): lo que antes solo tenía "Solicitudes por confirmar" (nombre completo,
// marcas, fotos del negocio y comprobante), con los mismos archivos y textos (ProspectFiles, flagsLabel). Si la
// solicitud está por confirmar, el botón "Confirmar cita" abre la ventana para elegir el día; si ya tiene cita en
// "Cita agendada", "Reagendar" abre la ventana para cambiar el día (spec-45).
import React from 'react';
import { CalendarCheck, CalendarClock, FileText } from 'lucide-react';
import {
  FUNNEL_CONFIRM_VISIT_BUTTON,
  FUNNEL_OUTLINE_BUTTON_CLASS,
  FUNNEL_RESCHEDULE_BUTTON,
  FUNNEL_SECTION_TITLES
} from '../../lib/funnelContact';
import { FUNNEL_APPLICATION_FLAGS_LABEL, FUNNEL_APPLICATION_NO_NAME } from '../../lib/funnelLabels';
import { flagsLabel } from '../../lib/prospect';
import type { FunnelApplicationSectionProps } from '../../types/funnelDetail.types';
import { ProspectFiles } from './ProspectFiles';
import { FunnelInfoSection } from './FunnelInfoSection';

/** Nombre completo, marcas, archivos y, si se puede, "Confirmar cita" o "Reagendar". */
export const FunnelApplicationSection: React.FC<FunnelApplicationSectionProps> = ({
  card,
  application,
  authToken,
  onUnauthorized,
  open,
  openReschedule
}) => (
  <FunnelInfoSection icon={FileText} title={FUNNEL_SECTION_TITLES.application}>
    <p className="tw:m-0 tw:text-sm tw:font-semibold tw:text-ink">{application.fullName ?? FUNNEL_APPLICATION_NO_NAME}</p>
    <p className="tw:m-0 tw:text-sm tw:text-muted">
      {FUNNEL_APPLICATION_FLAGS_LABEL} {flagsLabel({ prospect: application })}
    </p>
    <ProspectFiles prospect={application} authToken={authToken} onUnauthorized={onUnauthorized} />
    {application.canConfirm && (
      <button type="button" onClick={() => open({ card, application })} className={FUNNEL_OUTLINE_BUTTON_CLASS}>
        <CalendarCheck size={16} aria-hidden="true" />
        {FUNNEL_CONFIRM_VISIT_BUTTON}
      </button>
    )}
    {application.canReschedule && (
      <button type="button" onClick={() => openReschedule({ card, application })} className={FUNNEL_OUTLINE_BUTTON_CLASS}>
        <CalendarClock size={16} aria-hidden="true" />
        {FUNNEL_RESCHEDULE_BUTTON}
      </button>
    )}
  </FunnelInfoSection>
);
