"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireEmployee } from "@/lib/auth";
import { hashPassword } from "@/lib/passwords";
import { prisma } from "@/lib/prisma";

const createEmployeeSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().trim().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(6).max(256),
  role: z.enum(["MANAGER", "SALES_REP", "PRODUCTION"]),
});

export async function createEmployeeAction(formData: FormData) {
  const current = await requireEmployee();
  if (current.role !== "ADMIN") redirect("/");
  const parsed = createEmployeeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/employees?error=invalid");
  try {
    await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash: await hashPassword(parsed.data.password),
        role: parsed.data.role,
      },
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") redirect("/employees?error=duplicate");
    console.error("[crm] employee creation failed", { errorType: error instanceof Error ? error.name : "UnknownError" });
    redirect("/employees?error=save");
  }
  revalidatePath("/employees");
  redirect("/employees?saved=created");
}
