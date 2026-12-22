import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

// One .env at the repo root is shared by docker compose, the API and the Prisma CLI.
config({ path: "../../.env", quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: env("DATABASE_URL") },
});
