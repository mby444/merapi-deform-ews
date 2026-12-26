import { readFileSync } from "node:fs";
import path from "node:path";

export function testDatabaseUrl(): string {
  const envFile = readFileSync(path.resolve(import.meta.dirname, "../../../.env"), "utf-8");
  const match = envFile.match(/^DATABASE_URL=(.+)$/m);
  if (!match) throw new Error("DATABASE_URL tidak ada di web/.env");
  const url = new URL(match[1].trim());
  url.pathname = "/merapideform_test";
  return url.toString();
}
