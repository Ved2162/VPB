import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  // Keep the starter on the flat config export that actually runs under the pinned ESLint/Next toolchain.
  ...nextCoreWebVitals.map(config => config.name === 'next/typescript'
    ? { ...config, files: ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts'] }
    : config),
  globalIgnores([".next/**", ".next-e2e/**", "releases/**", "test-results/**", "playwright-report/**", "out/**", "build/**", "next-env.d.ts"]),
]);
