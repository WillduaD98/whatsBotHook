// Sección "Cargar CSV" del panel de créditos: elegir el archivo, subirlo y ver el resumen de la carga (catálogo, con
// los avisos de pagos ya cubiertos y de avances que se conservaron, spec-41 y spec-42, y columnas del piloto).
import React from 'react';
import { keptCoveredPaymentsNotice, keptProgressNotice } from '../../lib/credit';
import type {
  CreditLoadSummaryViewProps,
  CreditsCsvUploadProps,
  CreditUploadSummaryViewProps
} from '../../types/credit.types';

/** Conteos de una carga y la lista de filas omitidas con su motivo. */
const CreditLoadSummaryView: React.FC<CreditLoadSummaryViewProps> = ({ summary, prefix }) => (
  <>
    {prefix}Recibidos: {summary.recibidos} · Insertados: {summary.insertados} · Actualizados: {summary.actualizados} · Omitidos: {summary.omitidos}
    {summary.errores.length > 0 && (
      <ul>
        {summary.errores.map((err) => (
          <li key={err.fila}>Fila {err.fila}: {err.motivo}</li>
        ))}
      </ul>
    )}
  </>
);

/**
 * Resumen del catálogo, los avisos de los créditos que conservaron su pago (spec-41) o su avance (spec-42), solo si
 * hay, y, si el CSV traía filas del piloto, también el del piloto.
 */
const CreditUploadSummaryView: React.FC<CreditUploadSummaryViewProps> = ({ summary }) => {
  const keptNotice = keptCoveredPaymentsNotice({ summary });
  const progressNotice = keptProgressNotice({ summary });
  return (
    <div className="stats-subtitle" style={{ marginTop: '12px' }}>
      <CreditLoadSummaryView summary={summary} prefix="" />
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

/** Selector del CSV, botón de subir, error y resumen de la última carga. */
export const CreditsCsvUpload: React.FC<CreditsCsvUploadProps> = ({ upload }) => (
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
          disabled={upload.uploading}
        />
      </div>
      <div className="stats-filter stats-filter--apply">
        <label className="stats-label" style={{ visibility: 'hidden' }}>Subir</label>
        <button className="stats-button stats-button--primary" onClick={() => void upload.upload()} disabled={upload.uploading || !upload.file}>
          {upload.uploading ? 'Subiendo...' : 'Subir'}
        </button>
      </div>
    </div>

    {upload.error && <div className="stats-error" style={{ marginTop: '12px' }}>{upload.error}</div>}
    {upload.summary && <CreditUploadSummaryView summary={upload.summary} />}
  </div>
);
