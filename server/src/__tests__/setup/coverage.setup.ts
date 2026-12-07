// Preparación compartida de los tests de la cobertura configurable (spec-10, proyecto vitest "cobertura"): se aísla
// solo la BD (los 5 modelos de cobertura); router, requireAuth, Zod, service, mappers y errorHandler corren reales.
// El entorno de prueba (config/env, dotenv neutralizado) viene de setup/app.setup.ts, que este proyecto carga antes.
// Los tests leen la BD falsa importando helpers/coverageDbMocks.ts.
import { vi } from 'vitest';

const fakes = await vi.hoisted(async () => import('../helpers/coverageDbMocks.js'));
vi.mock('../../models/CoverageState.js', () => fakes.fakeCoverageStateModule);
vi.mock('../../models/CoverageCity.js', () => fakes.fakeCoverageCityModule);
vi.mock('../../models/CoverageCircle.js', () => fakes.fakeCoverageCircleModule);
vi.mock('../../models/CoverageChange.js', () => fakes.fakeCoverageChangeModule);
vi.mock('../../models/CoverageCounter.js', () => fakes.fakeCoverageCounterModule);
