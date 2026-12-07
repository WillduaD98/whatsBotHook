// Mapa de una ciudad con sus zonas coloreadas por tipo (verde con cobertura, amarillo revisar, rojo sin cobertura).
// Tocar una zona la abre para editar; con una zona en edición, un clic en el mapa pone su centro y la zona se mueve y
// se agranda arrastrando (el centro y el radio son datos nuestros, WD decisión 3).
import { Circle, Map } from '@vis.gl/react-google-maps';
import React from 'react';
import { kindStyle, MAP_ZOOM, MEXICO_CENTER } from '../../lib/coverage';
import type { CoverageMapProps, DraftCircleProps } from '../../types/coverage.types';

/** La zona en edición: arrastrable y con radio ajustable. */
const DraftCircle: React.FC<DraftCircleProps> = ({ draft }) => {
  const current = draft.draft;
  if (!current?.center) return null;
  const { color } = kindStyle({ kind: current.kind });
  return (
    <Circle
      center={current.center}
      radius={current.radiusMeters}
      editable
      draggable
      strokeColor={color}
      strokeWeight={3}
      fillColor={color}
      fillOpacity={0.35}
      onCenterChanged={(center) => center && draft.update({ center: { lat: center.lat(), lng: center.lng() } })}
      onRadiusChanged={(radius) => draft.update({ radiusMeters: radius })}
    />
  );
};

/** El mapa centrado en la primera zona de la ciudad (o en México si no tiene), con todas sus zonas. */
export const CoverageMap: React.FC<CoverageMapProps> = ({ city, draft }) => {
  const first = city.circles[0];
  const editingId = draft.draft?.id;
  return (
    <Map
      style={{ width: '100%', height: '420px', marginTop: '10px' }}
      defaultCenter={first ? first.center : MEXICO_CENTER}
      defaultZoom={first ? MAP_ZOOM.city : MAP_ZOOM.country}
      gestureHandling="greedy"
      onClick={(e) => { if (draft.draft && e.detail.latLng) draft.update({ center: e.detail.latLng }); }}
    >
      {city.circles.filter((circle) => circle.id !== editingId).map((circle) => (
        <Circle
          key={circle.id}
          center={circle.center}
          radius={circle.radiusMeters}
          strokeColor={kindStyle({ kind: circle.kind }).color}
          fillColor={kindStyle({ kind: circle.kind }).color}
          fillOpacity={circle.active ? 0.25 : 0.06}
          strokeOpacity={circle.active ? 0.9 : 0.3}
          onClick={() => draft.edit({ circle })}
        />
      ))}
      <DraftCircle draft={draft} />
    </Map>
  );
};
