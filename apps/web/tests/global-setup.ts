/** Database uji terpisah (merapideform_test): dibuat ulang, dimigrasi, dan di-seed sebelum uji. */
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { testDatabaseUrl } from "./test-env";

export default async function setup() {
  const url = testDatabaseUrl();
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const prisma = new PrismaClient({ datasourceUrl: admin.toString() });
  await prisma.$executeRawUnsafe('DROP DATABASE IF EXISTS "merapideform_test" WITH (FORCE)');
  await prisma.$executeRawUnsafe('CREATE DATABASE "merapideform_test"');
  await prisma.$disconnect();

  const env = { ...process.env, DATABASE_URL: url };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "pipe" });
}
