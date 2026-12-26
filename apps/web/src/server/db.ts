import { PrismaClient } from "@prisma/client";

const holder = globalThis as unknown as { prisma?: PrismaClient };

export function db(): PrismaClient {
  holder.prisma ??= new PrismaClient({ log: ["warn", "error"] });
  return holder.prisma;
}
