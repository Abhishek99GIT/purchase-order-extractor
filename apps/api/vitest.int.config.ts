import { defineConfig } from "vitest/config";

/**
 * Integration tests: the real Nest app and a real Postgres (a separate *_test database, emptied
 * before each test), with a fake AI provider. `npm run test:int -w @po/api`; needs the db running
 * (npm run db:up) or TEST_DATABASE_URL.
 */
export default defineConfig({
  test: {
    include: ["test/**/*.int.spec.ts"],
    globalSetup: ["test/global-setup.ts"],
    setupFiles: ["test/setup-env.ts"],
    // One database: run the files one after another.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
