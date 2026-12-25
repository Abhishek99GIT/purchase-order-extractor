import { defineConfig } from "vitest/config";

// Unit tests: fast, no database. Integration tests (test/*.int.spec.ts) have their own config.
export default defineConfig({
  test: {
    include: ["src/**/*.spec.ts"],
  },
});
