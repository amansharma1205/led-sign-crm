"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireEmployee } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkIn, checkOut, correctAttendance, type AttendanceRecord, type AttendanceStore, type CorrectionWrite } from "@/lib/attendance-service";
import { dateFromKey, parseIstDateTime } from "@/lib/attendance-time";

const store: AttendanceStore = {
  async create(employeeId, attendanceDate, checkInAt, status) {
    await prisma.attendance.create({ data: { employeeId, attendanceDate, checkInAt, status } });
  },
  async findActive(employeeId) {
    return prisma.attendance.findFirst({ where: { employeeId, checkOutAt: null }, orderBy: [{ attendanceDate: "desc" }, { checkInAt: "desc" }] }) as Promise<AttendanceRecord | null>;
  },
  async complete(id, checkOutAt, totalWorkingMinutes) {
    const result = await prisma.attendance.updateMany({ where: { id, checkOutAt: null }, data: { checkOutAt, totalWorkingMinutes } });
    return result.count === 1;
  },
};

export async function checkInAction() {
  const employee = await requireEmployee();
  const result = await checkIn(store, employee.id);
  revalidatePath("/attendance");
  redirect(result.ok ? "/attendance?saved=check-in" : "/attendance?error=duplicate");
}

export async function checkOutAction() {
  const employee = await requireEmployee();
  const result = await checkOut(store, employee.id);
  revalidatePath("/attendance");
  redirect(result.ok ? "/attendance?saved=check-out" : `/attendance?error=${result.reason}`);
}

const correctionSchema = z.object({ attendanceId: z.string(), employeeId: z.string(), attendanceDate: z.string(), checkInAt: z.string().min(1), checkOutAt: z.string(), reason: z.string().trim().min(5).max(500) });

export async function correctAttendanceAction(formData: FormData) {
  const admin = await requireEmployee();
  if (admin.role !== "ADMIN") redirect("/attendance?error=forbidden");
  const parsed = correctionSchema.safeParse({ attendanceId: formData.get("attendanceId") ?? "", employeeId: formData.get("employeeId") ?? "", attendanceDate: formData.get("attendanceDate") ?? "", checkInAt: formData.get("checkInAt"), checkOutAt: formData.get("checkOutAt") ?? "", reason: formData.get("reason") });
  if (!parsed.success) redirect("/attendance?error=correction-invalid");
  const correctedCheckInAt = parseIstDateTime(parsed.data.checkInAt);
  const correctedCheckOutAt = parsed.data.checkOutAt ? parseIstDateTime(parsed.data.checkOutAt) : null;
  if (!correctedCheckInAt || (parsed.data.checkOutAt && !correctedCheckOutAt) || (correctedCheckOutAt && correctedCheckOutAt <= correctedCheckInAt)) redirect("/attendance?error=correction-invalid");
  const requestedDate = parsed.data.attendanceDate ? dateFromKey(parsed.data.attendanceDate) : null;
  if (!requestedDate || (!parsed.data.attendanceId && !parsed.data.employeeId)) redirect("/attendance?error=correction-invalid");
  const input: CorrectionWrite = {
    attendanceId: parsed.data.attendanceId || null,
    employeeId: parsed.data.attendanceId ? null : parsed.data.employeeId,
    attendanceDate: requestedDate,
    adminId: admin.id,
    checkInAt: correctedCheckInAt,
    checkOutAt: correctedCheckOutAt,
    totalWorkingMinutes: null,
    status: "INCOMPLETE",
    reason: parsed.data.reason,
  };
  const result = await correctAttendance({
    async writeCorrection(correction) {
      return prisma.$transaction(async (tx) => {
        const current = correction.attendanceId ? await tx.attendance.findUnique({ where: { id: correction.attendanceId } }) : null;
        if (correction.attendanceId && !current) return false;
        const attendanceDate = current?.attendanceDate ?? correction.attendanceDate;
        if (attendanceDate.toISOString().slice(0, 10) !== correction.attendanceDate.toISOString().slice(0, 10)) return false;
        if (current && current.employeeId !== correction.employeeId && correction.employeeId) return false;
        if (correction.employeeId && !(await tx.user.findFirst({ where: { id: correction.employeeId, isActive: true }, select: { id: true } }))) return false;
        const attendanceId = current?.id ?? (await tx.attendance.create({ data: {
          employeeId: correction.employeeId!, attendanceDate, checkInAt: correction.checkInAt, checkOutAt: correction.checkOutAt,
          totalWorkingMinutes: correction.totalWorkingMinutes, status: correction.status,
        } })).id;
        if (current) await tx.attendance.update({ where: { id: current.id }, data: {
          checkInAt: correction.checkInAt, checkOutAt: correction.checkOutAt,
          totalWorkingMinutes: correction.totalWorkingMinutes, status: correction.status,
        } });
        await tx.attendanceCorrection.create({ data: {
          attendanceId, adminUserId: correction.adminId,
          originalCheckInAt: current?.checkInAt ?? null, originalCheckOutAt: current?.checkOutAt ?? null,
          correctedCheckInAt: correction.checkInAt, correctedCheckOutAt: correction.checkOutAt, reason: correction.reason,
        } });
        return true;
      });
    },
  }, input);
  revalidatePath("/attendance");
  redirect(result ? "/attendance?saved=correction" : "/attendance?error=correction-invalid");
}
