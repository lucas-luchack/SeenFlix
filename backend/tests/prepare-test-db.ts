import { rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { $ } from "bun";

import { setTestEnvironment } from "./test-env.ts";

setTestEnvironment();

const testDatabaseFiles = ["../test.db", "../test.db-journal", "../test.db-shm", "../test.db-wal"];
await Promise.all(
  testDatabaseFiles.map((file) =>
    rm(fileURLToPath(new URL(file, import.meta.url)), { force: true }),
  ),
);

await $`bun run db:generate`;
await $`bun run db:migrate`;
