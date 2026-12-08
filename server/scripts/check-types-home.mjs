// Guardia del hogar de los types (spec-15, CLAUDE.md §2): todo type vive en un `*.types.ts` de `src/types/` (los
// helpers de test, en `src/__tests__/helpers/`). Lee cada archivo de src/ (tests incluidos) con el parser de
// TypeScript, sin regex, y falla si:
//   1. hay un `*.types.ts` en src/shared/, o fuera de `src/types/` (en tests, fuera de `src/__tests__/helpers/`);
//   2. hay una declaración de type en src/shared/;
//   3. hay una declaración de type (exportada o local, a cualquier profundidad) fuera de un `*.types.ts`;
//   4. el mismo nombre de type se declara dos veces en src/.
// Los `.d.ts` no cuentan (declaration merging de librerías). La única deuda aprobada es `APPROVED_DEBT`, congelada
// aquí: un caso que no está en ella falla, y uno de ella que ya no existe también, para que se quite (solo baja).
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const SRC = "src";
const TYPES_DIR = path.join(SRC, "types");
const SHARED_DIR = path.join(SRC, "shared");
const TESTS_DIR = path.join(SRC, "__tests__");
const TEST_HELPERS_DIR = path.join(TESTS_DIR, "helpers");

/**
 * Deuda aprobada: los 5 types de los 4 archivos legados que WD mandó a su propia tarea de limpieza (spec-15, opción b,
 * 2026-12-08: "me parece bien"). Congelada: agregar un caso es cambiar este script (lo ve el Revisor en el diff), y
 * cuando un caso se limpia hay que borrarlo de aquí o la guardia falla.
 */
const APPROVED_DEBT = Object.freeze([
  "type-outside-types-file src/controllers/stats.controller.ts ProspectStatsItem",
  "type-outside-types-file src/controllers/stats.controller.ts ProspectStatsResponse",
  "type-outside-types-file src/middleware/rateLimit.ts Bucket",
  "type-outside-types-file src/services/webhookWorker.service.ts ClaimedEvent",
  "type-outside-types-file src/services/whatsapp.service.ts WhatsAppSendResponse"
]);

/** Todos los `.ts` de una carpeta, recursivo y en orden alfabético (salida estable en cualquier sistema), sin `.d.ts`. */
function listSourceFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listSourceFiles(full);
    return entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts") ? [full] : [];
  });
}

/** Si el archivo está dentro de la carpeta (a cualquier profundidad). */
function isInside(file, dir) {
  return file.startsWith(dir + path.sep);
}

/** Nombres y líneas de cada `type` o `interface` declarado en el archivo, a cualquier profundidad. */
function typeDeclarations(file) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = (node) => {
    if (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) {
      found.push({ name: node.name.text, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Regla rota por la ubicación de un `*.types.ts`, o `null` si está en su carpeta. */
function typesFileLocationRule(file) {
  if (isInside(file, SHARED_DIR)) return "types-file-in-shared";
  const atHome = isInside(file, TESTS_DIR) ? isInside(file, TEST_HELPERS_DIR) : isInside(file, TYPES_DIR);
  return atHome ? null : "types-file-outside-types-dir";
}

/** Cada violación como texto estable ("regla archivo nombre"), sin línea, para compararla con `APPROVED_DEBT`. */
function findViolations() {
  const violations = new Map();
  const firstFileByName = new Map();
  for (const file of listSourceFiles(SRC)) {
    const isTypesFile = file.endsWith(".types.ts");
    const locationRule = isTypesFile ? typesFileLocationRule(file) : null;
    if (locationRule) violations.set(`${locationRule} ${file} *`, `${file}:1`);
    for (const { name, line } of typeDeclarations(file)) {
      const where = `${file}:${line}`;
      if (isInside(file, SHARED_DIR)) violations.set(`type-in-shared ${file} ${name}`, where);
      else if (!isTypesFile) violations.set(`type-outside-types-file ${file} ${name}`, where);
      const first = firstFileByName.get(name);
      if (first === undefined) firstFileByName.set(name, where);
      else violations.set(`duplicate-type-name ${file} ${name}`, `${where} (ya está en ${first})`);
    }
  }
  return violations;
}

const approved = new Set(APPROVED_DEBT);
const violations = findViolations();
const newOnes = [...violations].filter(([key]) => !approved.has(key));
const gone = APPROVED_DEBT.filter((key) => !violations.has(key));

for (const [key, where] of newOnes) console.error(`✗ ${key.split(" ")[0]}: ${where} (${key.split(" ")[2]})`);
for (const key of gone) console.error(`✗ ya no existe, quítalo de APPROVED_DEBT (scripts/check-types-home.mjs): ${key}`);
if (newOnes.length > 0 || gone.length > 0) process.exit(1);
console.log(`✔ types en su hogar (${APPROVED_DEBT.length} pendientes aprobados en APPROVED_DEBT)`);
