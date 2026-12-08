// Piezas puras de la cola de atención (spec-14 A4a ronda 3), sin BD: el filtro de "vencida", la liberación,
// "Atendido" y el filtro de la pestaña (la tarjeta de la solicitud está en attentionCardDto.mapper.test.ts). Esperados
// desde spec-14 "A4: alcance final aprobado" (WD 2026-12-07):
// - punto 4: salida a las 24 h sin respuesta humana (marcas asesorSince / lastPanelReplyAt), un solo constructor del
//   filtro de vencido; al liberarse queda "Sin contestar" hasta "Atendido"; no se manda mensaje.
// - punto 5: "Atendido" saca de la cola y quita "Sin contestar".
// - Corrección P2(i) del Revisor: al llegar un mensaje solo salen las solicitudes nuevas (onlyRequests); la cola vieja
//   la limpia migrate:asesor.
// El límite de 24 h va literal (86 400 000 ms, §4).
import { describe, expect, it } from 'vitest';
import { ATTENTION_TAB_FILTER, buildAsesorExpiredFilter, buildAsesorReleaseUpdate, buildAttendedUpdate } from '../services/asesorQueuePipeline.js';
import { momentBefore } from '../utils/fecha.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');
const CUTOFF_24H = new Date('2026-12-07T12:00:00.000Z');
const WAITING_REFERENCE = {
  $ifNull: [{ $max: ['$attention.asesorSince', '$attention.lastPanelReplyAt'] }, '$lastUserInteractionAt']
};

describe('buildAsesorExpiredFilter · vencida: más de 24 h sin movimiento', () => {
  it('solo solicitudes del flujo nuevo → en la cola, con solicitud, y su espera antes de hace 24 h', () => {
    expect(buildAsesorExpiredFilter({ now: NOW, onlyRequests: true })).toStrictEqual({
      stage: 'ASESOR',
      attention: { $type: 'object' },
      $expr: { $lt: [WAITING_REFERENCE, CUTOFF_24H] }
    });
  });

  it('también la cola vieja (migrate:asesor) → sin exigir solicitud', () => {
    expect(buildAsesorExpiredFilter({ now: NOW, onlyRequests: false })).toStrictEqual({
      stage: 'ASESOR',
      $expr: { $lt: [WAITING_REFERENCE, CUTOFF_24H] }
    });
  });
});

describe('buildAsesorReleaseUpdate · liberar sin mensaje', () => {
  it('vuelve a start; con solicitud: sin estado y "Sin contestar" (ahora) si nadie del panel contestó desde que entró', () => {
    expect(buildAsesorReleaseUpdate({ now: NOW })).toStrictEqual([{
      $set: {
        stage: 'start',
        attention: {
          $cond: [
            { $eq: [{ $type: '$attention' }, 'object'] },
            {
              $mergeObjects: [
                '$attention',
                {
                  status: null,
                  unansweredAt: {
                    $cond: [
                      {
                        $or: [
                          { $eq: [{ $ifNull: ['$attention.lastPanelReplyAt', null] }, null] },
                          { $lt: ['$attention.lastPanelReplyAt', '$attention.asesorSince'] }
                        ]
                      },
                      NOW,
                      null
                    ]
                  }
                }
              ]
            },
            '$attention'
          ]
        }
      }
    }]);
  });
});

describe('"Atendido" y la pestaña', () => {
  it('la pestaña: en la cola o "Sin contestar"', () => {
    expect(ATTENTION_TAB_FILTER).toStrictEqual({ $or: [{ stage: 'ASESOR' }, { 'attention.unansweredAt': { $ne: null } }] });
  });

  it('Atendido: en la cola → start y sin solicitud; "Sin contestar" → solo se quita la marca', () => {
    expect(buildAttendedUpdate()).toStrictEqual([{
      $set: {
        stage: { $cond: [{ $eq: ['$stage', 'ASESOR'] }, 'start', '$stage'] },
        attention: { $cond: [{ $eq: ['$stage', 'ASESOR'] }, null, { $mergeObjects: ['$attention', { unansweredAt: null }] }] }
      }
    }]);
  });
});

describe('momentBefore', () => {
  it('24 h antes de ahora', () => {
    expect(momentBefore({ now: NOW, ms: 86_400_000 })).toStrictEqual(CUTOFF_24H);
  });
});
