import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    globalSetup: "./tests/global-setup.ts",
    setupFiles: "./tests/env.ts",
    // Database tests share one database.
    fileParallelism: false,
    testTimeout: 20000,
  },
});
