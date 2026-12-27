const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  // typescript checks these itself, and knows the names eslint can't find
  { files: ["**/*.{ts,tsx}"], rules: { "import/namespace": "off" } },
  { files: ["scripts/**"], languageOptions: { globals: { Buffer: "readonly" } } },
  // jest.mock runs before imports, so its stand-ins have to be required
  { files: ["src/test/native.ts"], rules: { "@typescript-eslint/no-require-imports": "off" } },
  { ignores: ["dist/*", "android/*", "ios/*", ".expo/*"] },
]);
