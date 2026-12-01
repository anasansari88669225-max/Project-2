/* Preload root .env for the standalone Next.js server. */
/* eslint-disable @typescript-eslint/no-require-imports */
const path = require("path");
const { loadEnvConfig } = require("@next/env");

loadEnvConfig(process.cwd());

// Next's standalone server changes cwd to .next/standalone at startup, so a
// relative SQLite URL from .env would point at the wrong directory there.
// Resolve it against the project root before the server changes directory.
const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl && /^file:\.\.?\//.test(databaseUrl)) {
  // Prisma resolves relative SQLite URLs from prisma/schema.prisma's folder.
  const resolved = path.resolve(process.cwd(), "prisma", databaseUrl.slice("file:".length));
  process.env.DATABASE_URL = `file:${resolved.replace(/\\/g, "/")}`;
}
