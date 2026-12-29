import assert from "node:assert/strict";
import { test } from "node:test";
import { checkIn, checkOut, correctAttendance, canViewEmployeeAttendance, type AttendanceRecord, type AttendanceStore, type CorrectionWrite } from "@/lib/attendance-service";
import { dateFromKey, istDateKey, minutesWorked, parseIstDateTime, statusForCheckIn } from "@/lib/attendance-time";

class FakeStore implements AttendanceStore {
  records: AttendanceRecord[] = [];
  async create(employeeId: string, attendanceDate: Date, checkInAt: Date, status: "PRESENT" | "LATE") {
    if (this.records.some((record) => record.employeeId === employeeId && record.attendanceDate.getTime() === attendanceDate.getTime())) throw { code: "P2002" };
    this.records.push({ id: `${employeeId}-${attendanceDate.toISOString()}`, employeeId, attendanceDate, checkInAt, checkOutAt: null, status, totalWorkingMinutes: null });
  }
  async findActive(employeeId: string) { return this.records.find((record) => record.employeeId === employeeId && !record.checkOutAt) ?? null; }
  async complete(id: string, checkOutAt: Date, totalWorkingMinutes: number) {
    const record = this.records.find((item) => item.id === id && !item.checkOutAt);
    if (!record) return false;
    record.checkOutAt = checkOutAt;
    record.totalWorkingMinutes = totalWorkingMinutes;
    return true;
  }
}

test("check-in creates a single server-timestamped session and rejects duplicates", async () => {
  const store = new FakeStore();
  const time = new Date("2026-12-24T04:00:00.000Z");
  assert.deepEqual(await checkIn(store, "employee-1", time), { ok: true });
  assert.equal(store.records[0].checkInAt, time);
  assert.deepEqual(await checkIn(store, "employee-1", time), { ok: false, reason: "duplicate" });
});

test("concurrent duplicate check-ins resolve to one session", async () => {
  const store = new FakeStore();
  const result = await Promise.all([checkIn(store, "employee-1", new Date("2026-12-24T04:00:00Z")), checkIn(store, "employee-1", new Date("2026-12-24T04:00:01Z"))]);
  assert.equal(result.filter((item) => item.ok).length, 1);
  assert.equal(store.records.length, 1);
});

test("checkout calculates duration and rejects missing or repeated checkout", async () => {
  const store = new FakeStore();
  const inAt = new Date("2026-12-24T04:00:00Z");
  const outAt = new Date("2026-12-24T12:15:00Z");
  assert.deepEqual(await checkOut(store, "employee-1", outAt), { ok: false, reason: "not-checked-in" });
  await checkIn(store, "employee-1", inAt);
  assert.deepEqual(await checkOut(store, "employee-1", outAt), { ok: true });
  assert.equal(store.records[0].totalWorkingMinutes, 495);
  assert.deepEqual(await checkOut(store, "employee-1", outAt), { ok: false, reason: "not-checked-in" });
});

test("a concurrent checkout can only complete the active row once", async () => {
  const store = new FakeStore();
  await checkIn(store, "employee-1", new Date("2026-12-24T04:00:00Z"));
  const result = await Promise.all([checkOut(store, "employee-1", new Date("2026-12-24T12:00:00Z")), checkOut(store, "employee-1", new Date("2026-12-24T12:00:01Z"))]);
  assert.equal(result.filter((item) => item.ok).length, 1);
});

test("employees only see their own records while administrators can view all", () => {
  assert.equal(canViewEmployeeAttendance("a", "b", false), false);
  assert.equal(canViewEmployeeAttendance("a", "a", false), true);
  assert.equal(canViewEmployeeAttendance("a", "b", true), true);
});

test("admin correction writes the original and corrected values to an audit entry", async () => {
  const audits: CorrectionWrite[] = [];
  const store = { async writeCorrection(input: CorrectionWrite) { audits.push(input); return true; } };
  const date = dateFromKey("2026-12-24")!;
  const checkInAt = parseIstDateTime("2026-12-24T09:15")!;
  const checkOutAt = parseIstDateTime("2026-12-24T18:00")!;
  assert.equal(await correctAttendance(store, { attendanceId: "record-1", employeeId: null, attendanceDate: date, adminId: "admin-1", checkInAt, checkOutAt, totalWorkingMinutes: null, status: "INCOMPLETE", reason: "Forgot to check in" }), true);
  assert.equal(audits[0]?.adminId, "admin-1");
  assert.equal(audits[0]?.totalWorkingMinutes, 525);
  assert.equal(audits[0]?.status, "PRESENT");
  assert.equal(audits[0]?.reason, "Forgot to check in");
});

test("IST dates and midnight boundaries remain stable", () => {
  assert.equal(istDateKey(new Date("2026-12-23T18:29:59.999Z")), "2026-12-23");
  assert.equal(istDateKey(new Date("2026-12-23T18:30:00.000Z")), "2026-12-24");
  assert.equal(istDateKey(dateFromKey("2026-12-24")!), "2026-12-24");
  assert.equal(dateFromKey("2026-02-30"), null);
});

test("working minutes floor elapsed seconds and late status respects configured grace", () => {
  assert.equal(minutesWorked(new Date("2026-12-24T04:00:00Z"), new Date("2026-12-24T04:01:59Z")), 1);
  assert.equal(statusForCheckIn(parseIstDateTime("2026-12-24T09:40")!, { start: "09:30", close: "18:00", graceMinutes: 10 }), "PRESENT");
  assert.equal(statusForCheckIn(parseIstDateTime("2026-12-24T09:41")!, { start: "09:30", close: "18:00", graceMinutes: 10 }), "LATE");
});
