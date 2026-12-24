import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Keeping this empty lets schema-only commands run before a database is configured.
    url: process.env.DATABASE_URL ?? "",
  },
});
