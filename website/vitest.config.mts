import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// tests cover pure logic only, so node is enough (no dom). the alias matches tsconfig's "@/*".
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: { environment: "node", include: ["**/*.test.ts"], exclude: ["node_modules/**", ".next/**", "out/**"] },
});
