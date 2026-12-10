// Orquesta la carga del CSV de créditos (spec-41 H1): primero lee, en una sola consulta, los créditos del CSV con el
// teléfono corregido a mano y pone ese teléfono en sus filas (así el CSV no lo pisa ni duplica el perfil del piloto);
// después corren en paralelo la carga del catálogo (con su cartera) y la del piloto, que escriben en colecciones
// distintas. Carrera conocida: una corrección que llegue entre la lectura y las escrituras puede quedar pisada por el
// CSV (igual que el chequeo no atómico de spec-41 D2).
import { withEditedPhones } from "../mappers/creditPhone.mapper.js";
import type { CreditsCsvLoadInput, CreditsCsvLoadResults } from "../types/creditsCsv.types.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { loadClientesCreditoFromCsv } from "./clienteCredito.service.js";
import { upsertCredits } from "./credit.service.js";
import { readEditedPhones } from "./creditPhone.service.js";

/** Carga el CSV ya preparado: el catálogo con su cartera y el piloto, respetando los teléfonos corregidos a mano. */
export async function loadCreditsCsv(input: CreditsCsvLoadInput): Promise<CreditsCsvLoadResults> {
  const numbers = input.rows.map((row) => normalizeCreditNumber({ text: row.numeroCredito ?? "" }));
  const editedPhones = await readEditedPhones({ numerosCredito: [...new Set(numbers)].filter(Boolean) });
  const rows = withEditedPhones({ rows: input.rows, editedPhones });
  const [credits, piloto] = await Promise.all([upsertCredits({ rows }), loadClientesCreditoFromCsv({ rows })]);
  return { credits, piloto };
}
