"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { createEmployeeSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/passwords";
import { prisma } from "@/lib/prisma";

export type LoginState = { error?: string };

const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(256),
});

export async function loginAction(_previousState: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Enter your work email and password." };
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.trim().toLowerCase() } });
  if (!user?.isActive || !user.passwordHash || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return { error: "The email or password is incorrect." };
  }
  await createEmployeeSession(user.id);
  redirect("/");
}

export async function logoutAction() {
  const { clearEmployeeSession } = await import("@/lib/auth");
  await clearEmployeeSession();
  redirect("/login");
}
