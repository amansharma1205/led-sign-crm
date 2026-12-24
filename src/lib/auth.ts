import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

const cookieName = "lumen_signage_session";
const sessionLifetimeSeconds = 60 * 60 * 12;

export type EmployeeSession = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be configured with at least 32 characters.");
  return secret;
}

function sign(value: string) {
  return createHmac("sha256", getSecret()).update(value).digest("base64url");
}

function createSessionToken(userId: string) {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({ sub: userId, iat: now, exp: now + sessionLifetimeSeconds })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function verifySessionToken(token: string) {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { sub?: unknown; exp?: unknown };
    if (typeof decoded.sub !== "string" || typeof decoded.exp !== "number" || decoded.exp <= Math.floor(Date.now() / 1000)) return null;
    return decoded.sub;
  } catch {
    return null;
  }
}

export async function createEmployeeSession(userId: string) {
  const cookieStore = await cookies();
  cookieStore.set(cookieName, createSessionToken(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionLifetimeSeconds,
  });
}

export async function clearEmployeeSession() {
  const cookieStore = await cookies();
  cookieStore.delete(cookieName);
}

export async function getCurrentEmployee(): Promise<EmployeeSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;
  if (!token || !process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) return null;
  const userId = verifySessionToken(token);
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export async function requireEmployee() {
  const employee = await getCurrentEmployee();
  if (!employee) redirect("/login");
  return employee;
}

export async function requireSalesEmployee() {
  const employee = await requireEmployee();
  if (employee.role === "PRODUCTION") notFound();
  return employee;
}

export function leadVisibilityWhere(employee: EmployeeSession): Prisma.LeadWhereInput {
  if (employee.role === "ADMIN" || employee.role === "MANAGER") return {};
  if (employee.role === "PRODUCTION") return { orders: { some: { assignedToId: employee.id } } };
  return {};
}

export async function assertCanAccessLead(leadId: string, employee: EmployeeSession) {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: { id: true, assignedToId: true, createdById: true },
  });
  if (!lead) notFound();
  if (employee.role === "ADMIN" || employee.role === "MANAGER") return;
  if (employee.role === "PRODUCTION") notFound();
}

export async function assertCanAccessOrder(orderId: string, employee: EmployeeSession) {
  const order = await prisma.salesOrder.findUnique({ where: { id: orderId }, select: { leadId: true, assignedToId: true, lead: { select: { assignedToId: true, createdById: true } } } });
  if (!order) notFound();
  if (employee.role === "ADMIN" || employee.role === "MANAGER") return;
  if (employee.role === "PRODUCTION") {
    if (order.assignedToId !== employee.id) notFound();
    return;
  }
  if (order.lead.assignedToId !== employee.id && order.lead.createdById !== employee.id) notFound();
}

export function followUpVisibilityWhere(employee: EmployeeSession): Prisma.FollowUpWhereInput {
  if (employee.role === "ADMIN" || employee.role === "MANAGER") return {};
  return { OR: [{ assignedToId: employee.id }, { createdById: employee.id }] };
}

export function canManageAllEmployees(employee: EmployeeSession) {
  return employee.role === "ADMIN" || employee.role === "MANAGER";
}
