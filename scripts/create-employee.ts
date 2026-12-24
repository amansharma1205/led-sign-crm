import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/passwords";

const connectionString = process.env.DATABASE_URL;
const name = process.env.BOOTSTRAP_USER_NAME?.trim();
const email = process.env.BOOTSTRAP_USER_EMAIL?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_USER_PASSWORD;

async function main() {
  if (!connectionString || !name || !email || !password || password.length < 6) {
    throw new Error("Set DATABASE_URL, BOOTSTRAP_USER_NAME, BOOTSTRAP_USER_EMAIL and a 6+ character BOOTSTRAP_USER_PASSWORD in .env before running this command.");
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new Error("An employee with that email already exists; no changes were made.");
    await prisma.user.create({ data: { name, email, passwordHash: await hashPassword(password), role: "ADMIN" } });
    console.log("Administrator employee created. Remove BOOTSTRAP_USER_PASSWORD from .env after setup.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not create employee.");
  process.exitCode = 1;
});
