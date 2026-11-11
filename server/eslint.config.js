// ESLint del server (spec-01 Tarea 0b): hace cumplir con herramienta las reglas mecánicas de CLAUDE.md
// §1 (tipado), §8 (tamaño/complejidad), §11 (nombres), §13 (promesas) y §22 (sin console).
// Se exige 0 errores en los archivos que toca cada tarea (`npm run lint -- <archivos>`); `lint:all` es informativo.
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  // src/server.ts: archivo legado comentado, excluido del tsconfig (build y tests) → typed linting no lo puede parsear (R33).
  { ignores: ["dist/**", "node_modules/**", "src/server.ts"] },
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        // tsconfig.test.json cubre src + tests (tsconfig.json excluye tests), necesario para typed linting.
        project: "./tsconfig.test.json",
        tsconfigRootDir: import.meta.dirname
      }
    },
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      // §1 tipado
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      // §1/§11 nombres (PascalCase en variables por los modelos Mongoose como `Message`)
      "@typescript-eslint/naming-convention": [
        "error",
        { selector: "typeLike", format: ["PascalCase"] },
        { selector: "function", format: ["camelCase"] },
        { selector: "variable", format: ["camelCase", "UPPER_CASE", "PascalCase"] }
      ],
      // §13
      "@typescript-eslint/no-floating-promises": "error",
      // §8 umbrales
      "max-lines-per-function": ["error", { max: 50, skipBlankLines: true, skipComments: true }],
      complexity: ["error", 10],
      "max-depth": ["error", 4],
      "max-params": ["error", 4],
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      // §22
      "no-console": "error"
    }
  },
  {
    // Declaration merging del Request de Express: único `interface` permitido por CLAUDE.md §1.
    files: ["src/types/express.d.ts"],
    rules: { "@typescript-eslint/consistent-type-definitions": "off" }
  },
  {
    // Los `describe` de los tests son largos por naturaleza; el resto de las reglas aplica igual.
    files: ["src/**/*.test.ts", "src/__tests__/**"],
    rules: { "max-lines-per-function": "off" }
  }
);
