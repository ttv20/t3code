import "vite-plus/test/config";
import { defineConfig } from "vite-plus";

export default defineConfig({
  // Translation catalogs are large default-only imports; skip thousands of unused named exports.
  json: { namedExports: false, stringify: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "stories/**/*.story.ts", "benchmarks/**/*.test.ts"],
    setupFiles: [
      "../shared/src/testing/i18n.ts",
      "../shared/src/testing/longTempDir.ts",
      "../shared/src/testing/providerEnv.ts",
      "../shared/src/testing/gitEnv.ts",
    ],
  },
});
