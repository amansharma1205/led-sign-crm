import { dateFromKey, istDateKey, minutesWorked, statusForCheckIn, type AttendanceSchedule } from "@/lib/attendance-time";

export type AttendanceRecord = {
  id: string;
  employeeId: string;
  attendanceDate: Date;
  checkInAt: Date;
  checkOutAt: Date | null;
  status: "PRESENT" | "LATE" | "INCOMPLETE";
  totalWorkingMinutes: number | null;
};

export type AttendanceStore = {
  create(employeeId: string, attendanceDate: Date, checkInAt: Date, status: "PRESENT" | "LATE"): Promise<void>;
  findActive(employeeId: string): Promise<AttendanceRecord | null>;
  complete(id: string, checkOutAt: Date, totalWorkingMinutes: number): Promise<boolean>;
};

export type AttendanceResult = { ok: true } | { ok: false; reason: "duplicate" | "not-checked-in" | "already-checked-out" };

export type CorrectionWrite = {
  attendanceId: string | null;
  employeeId: string | null;
  attendanceDate: Date;
  adminId: string;
  checkInAt: Date;
  checkOutAt: Date | null;
  totalWorkingMinutes: number | null;
  status: "PRESENT" | "LATE" | "INCOMPLETE";
  reason: string;
};

export type CorrectionStore = { writeCorrection(input: CorrectionWrite): Promise<boolean> };

export function canViewEmployeeAttendance(viewerId: string, employeeId: string, isAdmin: boolean) {
  return isAdmin || viewerId === employeeId;
}

export async function correctAttendance(store: CorrectionStore, input: CorrectionWrite): Promise<boolean> {
  if (!input.reason.trim() || istDateKey(input.checkInAt) !== istDateKey(input.attendanceDate)) return false;
  if (input.checkOutAt && input.checkOutAt <= input.checkInAt) return false;
  const status = input.checkOutAt ? statusForCheckIn(input.checkInAt) : "INCOMPLETE";
  return store.writeCorrection({
    ...input,
    reason: input.reason.trim(),
    status,
    totalWorkingMinutes: input.checkOutAt ? minutesWorked(input.checkInAt, input.checkOutAt) : null,
  });
}

function isUniqueConflict(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export async function checkIn(store: AttendanceStore, employeeId: string, now = new Date(), schedule?: AttendanceSchedule): Promise<AttendanceResult> {
  const date = dateFromKey(istDateKey(now));
  if (!date) throw new Error("Could not determine the attendance date.");
  try {
    await store.create(employeeId, date, now, statusForCheckIn(now, schedule));
    return { ok: true };
  } catch (error) {
    if (isUniqueConflict(error)) return { ok: false, reason: "duplicate" };
    throw error;
  }
}

export async function checkOut(store: AttendanceStore, employeeId: string, now = new Date()): Promise<AttendanceResult> {
  const active = await store.findActive(employeeId);
  if (!active) return { ok: false, reason: "not-checked-in" };
  const didComplete = await store.complete(active.id, now, minutesWorked(active.checkInAt, now));
  return didComplete ? { ok: true } : { ok: false, reason: "already-checked-out" };
}
