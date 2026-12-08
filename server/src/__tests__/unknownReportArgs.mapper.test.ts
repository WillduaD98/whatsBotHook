// Los argumentos del script del reporte de "no te entendí" (mappers/unknownReportArgs.mapper.ts, spec-23 paso 1).
// Esperados desde spec-23 "Paso 1: decisiones": (1) `--out <carpeta>` es obligatorio; sin él, se niega y muestra el
// uso; también se niega si la carpeta resuelta queda dentro del repo (los archivos no se suben al repo). (4) `--since
// YYYY-MM-DD` es opcional; "Paso 1: precisiones" (a): el día se toma en hora de México. Un argumento desconocido se
// rechaza. Los textos de los motivos no tienen fuente escrita: se fijan como están hoy.
import { describe, expect, it } from 'vitest';
import { readUnknownReportArgs, UNKNOWN_REPORT_USAGE } from '../mappers/unknownReportArgs.mapper.js';

const REPO = '/home/wd/whatsBotHook';
const CWD = '/home/wd/whatsBotHook/server';

describe('readUnknownReportArgs', () => {
  it('sin --out → se niega', () => {
    expect(readUnknownReportArgs({ argv: [], cwd: CWD, repoRoot: REPO })).toStrictEqual({ ok: false, reason: 'Falta --out <carpeta>.' });
  });

  it.each(['../reportes', '.', '/home/wd/whatsBotHook', '/home/wd/whatsBotHook/server/tmp'])('--out %j (queda dentro del repo) → se niega', (out) => {
    expect(readUnknownReportArgs({ argv: ['--out', out], cwd: CWD, repoRoot: REPO })).toStrictEqual({
      ok: false, reason: 'La carpeta de --out queda dentro del repo; usa una carpeta fuera de él.'
    });
  });

  it.each([
    ['/tmp/reporte', '/tmp/reporte'],
    ['../../reportes', '/home/wd/reportes'],
    ['../../whatsBotHook-reportes', '/home/wd/whatsBotHook-reportes']
  ])('--out %j (fuera del repo) → la carpeta absoluta %j, sin --since', (out, outFolder) => {
    expect(readUnknownReportArgs({ argv: ['--out', out], cwd: CWD, repoRoot: REPO })).toStrictEqual({ ok: true, args: { outFolder, since: null } });
  });

  it('--since 2026-12-01 → el inicio de ese día en México (06:00 UTC)', () => {
    const outcome = readUnknownReportArgs({ argv: ['--out', '/tmp/r', '--since', '2026-12-01'], cwd: CWD, repoRoot: REPO });
    // Es una fecha con zona (TZDate, subclase de Date): se compara el instante.
    expect(outcome.ok && [outcome.args.outFolder, outcome.args.since?.getTime()]).toStrictEqual(['/tmp/r', Date.parse('2026-12-01T06:00:00.000Z')]);
  });

  it.each(['2026-02-30', '8/12/2026', 'ayer'])('--since %j → se niega', (since) => {
    expect(readUnknownReportArgs({ argv: ['--out', '/tmp/r', '--since', since], cwd: CWD, repoRoot: REPO })).toStrictEqual({
      ok: false, reason: '--since debe ser un día YYYY-MM-DD válido.'
    });
  });

  it.each([['--out', '/tmp/r', '--desde', '2026-12-01'], ['--out']])('argumentos %j → se niega', (...argv) => {
    expect(readUnknownReportArgs({ argv, cwd: CWD, repoRoot: REPO })).toStrictEqual({ ok: false, reason: 'Argumentos no válidos.' });
  });

  it('el uso que acompaña al motivo', () => {
    expect(UNKNOWN_REPORT_USAGE).toBe('Uso: cd server && npm run report:unknown -- --out <carpeta fuera del repo> [--since YYYY-MM-DD]');
  });
});
