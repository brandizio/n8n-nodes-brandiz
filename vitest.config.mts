import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // n8n runs the node's CommonJS build, which requires n8n-workflow's CommonJS build: the tests
    // load that same one. (Its ESM build imports files without their extensions, which Node can't
    // load, so Vitest would rebuild it and warn about every source map.)
    alias: [
      {
        find: /^n8n-workflow$/,
        replacement: createRequire(import.meta.url).resolve("n8n-workflow"),
      },
    ],
  },
});
