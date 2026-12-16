// Sección "Cargar CSV" del panel de créditos: elegir el archivo, revisarlo con la vista previa del formato nuevo
// (spec-56, no guarda nada; con las filas "Para confirmar" y sus casillas, spec-60), subirlo ("Aplicar" si ya tiene vista previa, spec-56 E1b-3) y ver el resumen de la carga
// (catálogo, con los avisos de pagos ya cubiertos y de avances que se conservaron, spec-41 y spec-42, y columnas del
// piloto; con el formato nuevo, "Aplicado" con cuántos cambiaron de número).
import React from 'react';
import { appliedSummaryOf, creditUploadButtonLabel, keptCoveredPaymentsNotice, keptProgressNotice } from '../../lib/credit';
import { SameClientSection } from './SameClientSection';
import type {
  AppliedCreditSummaryViewProps,
  ClientNumberPreviewViewProps,
  CreditErrorListProps,
  CreditLoadSummaryViewProps,
  CreditsCsvUploadProps,
  CreditUploadSummaryViewProps
} from '../../types/credit.types';

/** Las filas que no se cargaron (o que se rechazarían), con su número de fila y su motivo; nada si no hay. */
const CreditErrorList: React.FC<CreditErrorListProps> = ({ errores }) =>
  errores.length > 0 ? (
    <ul>
      {errores.map((err) => (
        <li key={err.fila}>Fila {err.fila}: {err.motivo}</li>
      ))}
    </ul>
  ) : null;

/** Conteos de una carga y la lista de filas omitidas con su motivo. */
const CreditLoadSummaryView: React.FC<CreditLoadSummaryViewProps> = ({ summary, prefix }) => (
  <>
    {prefix}Recibidos: {summary.recibidos} · Insertados: {summary.insertados} · Actualizados: {summary.actualizados} · Omitidos: {summary.omitidos}
    <CreditErrorList errores={summary.errores} />
  </>
);

/** Conteos de una carga con el formato nuevo (textos aprobados por WD, spec-56 E1b-3) y las filas rechazadas. */
const AppliedSummaryView: React.FC<AppliedCreditSummaryViewProps> = ({ summary }) => (
  <>
    Aplicado → Recibidos: {summary.recibidos} · Cambiaron de número: {summary.migrados} · Nuevos: {summary.insertados} · Se actualizaron: {summary.actualizados} · Rechazados: {summary.omitidos}
    <CreditErrorList errores={summary.errores} />
  </>
);

/**
 * Resumen del catálogo ("Aplicado" si fue con el formato nuevo), los avisos de los créditos que conservaron su pago
 * (spec-41) o su avance (spec-42), solo si hay, y, si el CSV traía filas del piloto, también el del piloto.
 */
const CreditUploadSummaryView: React.FC<CreditUploadSummaryViewProps> = ({ summary }) => {
  const applied = appliedSummaryOf({ summary });
  const keptNotice = keptCoveredPaymentsNotice({ summary });
  const progressNotice = keptProgressNotice({ summary });
  return (
    <div className="stats-subtitle" style={{ marginTop: '12px' }}>
      {applied ? <AppliedSummaryView summary={applied} /> : <CreditLoadSummaryView summary={summary} prefix="" />}
      {keptNotice && <div style={{ marginTop: '8px' }}>{keptNotice}</div>}
      {progressNotice && <div style={{ marginTop: '8px' }}>{progressNotice}</div>}
      {summary.piloto.recibidos > 0 && (
        <div style={{ marginTop: '8px' }}>
          <CreditLoadSummaryView summary={summary.piloto} prefix="Piloto → " />
        </div>
      )}
    </div>
  );
};

/**
 * Resumen de la vista previa del formato nuevo (spec-56): cuántas filas cambian de número, son nuevas, se actualizan o
 * se rechazan, la lista de rechazadas con su motivo y la sección "Para confirmar" con sus casillas (spec-60). Aclara
 * que todavía no se guardó nada.
 */
const ClientNumberPreviewView: React.FC<ClientNumberPreviewViewProps> = ({ preview, selection }) => (
  <div className="stats-subtitle" style={{ marginTop: '12px' }}>
    Vista previa (todavía no se guardó nada) → Recibidos: {preview.recibidos} · Cambian de número: {preview.migrados} · Nuevos: {preview.nuevos} · Se actualizan: {preview.actualizados} · Rechazados: {preview.omitidos}
    <CreditErrorList errores={preview.errores} />
    <SameClientSection candidates={preview.filasPorConfirmar} selection={selection} />
  </div>
);

/** Botones "Vista previa" y "Subir" (o "Aplicar", si ya hay vista previa) del archivo elegido; uno a la vez. */
const CreditsCsvActions: React.FC<CreditsCsvUploadProps> = ({ upload, preview }) => {
  const busy = upload.uploading || preview.previewing;
  return (
    <div className="stats-filter stats-filter--apply">
      <label className="stats-label" style={{ visibility: 'hidden' }}>Subir</label>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button className="stats-button" onClick={() => void preview.runPreview()} disabled={busy || !upload.file}>
          {preview.previewing ? 'Revisando...' : 'Vista previa'}
        </button>
        <button className="stats-button stats-button--primary" onClick={() => void upload.upload()} disabled={busy || !upload.file}>
          {creditUploadButtonLabel({ applying: upload.applying, uploading: upload.uploading })}
        </button>
      </div>
    </div>
  );
};

/** Selector del CSV, botones de vista previa y de subir, errores y resúmenes. */
export const CreditsCsvUpload: React.FC<CreditsCsvUploadProps> = ({ upload, preview }) => (
  <div className="stats-section">
    <div className="stats-section__title">Cargar CSV</div>

    <div className="stats-filters" style={{ gridTemplateColumns: '1fr auto' }}>
      <div className="stats-filter">
        <label className="stats-label">
          Archivo (columnas: numeroCredito, nombre, clabe, referencia · piloto opcional: waId, limite, plazos, nivel, renovaciones · la racha se calcula sola con los pagos)
        </label>
        <input
          className="stats-input"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => upload.setFile(e.target.files?.[0] ?? null)}
          disabled={upload.uploading || preview.previewing}
        />
      </div>
      <CreditsCsvActions upload={upload} preview={preview} />
    </div>

    {preview.error && <div className="stats-error" style={{ marginTop: '12px' }}>{preview.error}</div>}
    {preview.preview && <ClientNumberPreviewView preview={preview.preview} selection={preview.selection} />}
    {upload.error && <div className="stats-error" style={{ marginTop: '12px' }}>{upload.error}</div>}
    {upload.summary && <CreditUploadSummaryView summary={upload.summary} />}
  </div>
);
