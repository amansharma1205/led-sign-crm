export const ATTENDANCE_TIME_ZONE = "Asia/Kolkata";

export type AttendanceSchedule = { start: string; close: string; graceMinutes: number };

function parseClock(value: string | undefined, fallback: string) {
  return value && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
}

export function getAttendanceSchedule(env: NodeJS.ProcessEnv = process.env): AttendanceSchedule {
  const rawGrace = Number(env.ATTENDANCE_LATE_GRACE_MINUTES ?? "10");
  return {
    start: parseClock(env.ATTENDANCE_OFFICE_START, "09:30"),
    close: parseClock(env.ATTENDANCE_OFFICE_CLOSE, "18:00"),
    graceMinutes: Number.isInteger(rawGrace) && rawGrace >= 0 && rawGrace <= 240 ? rawGrace : 10,
  };
}

export function istDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ATTENDANCE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function dateFromKey(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const date = new Date(`${key}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== key ? null : date;
}

export function minutesWorked(checkInAt: Date, checkOutAt: Date): number {
  return Math.max(0, Math.floor((checkOutAt.getTime() - checkInAt.getTime()) / 60_000));
}

export function statusForCheckIn(checkInAt: Date, schedule = getAttendanceSchedule()): "PRESENT" | "LATE" {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ATTENDANCE_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(checkInAt);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  const [startHour, startMinute] = schedule.start.split(":").map(Number);
  return hour * 60 + minute > startHour * 60 + startMinute + schedule.graceMinutes ? "LATE" : "PRESENT";
}

export function parseIstDateTime(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const date = new Date(`${value}:00+05:30`);
  if (Number.isNaN(date.getTime())) return null;
  const roundTrip = new Intl.DateTimeFormat("en-CA", {
    timeZone: ATTENDANCE_TIME_ZONE,
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(date).replace(", ", "T");
  return roundTrip === value ? date : null;
}

export function toIstDateTimeInput(date: Date | null): string {
  if (!date) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ATTENDANCE_TIME_ZONE,
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function formatIstDate(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: ATTENDANCE_TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
}

export function formatIstTime(date: Date | null): string {
  return date ? new Intl.DateTimeFormat("en-IN", { timeZone: ATTENDANCE_TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true }).format(date) : "—";
}
