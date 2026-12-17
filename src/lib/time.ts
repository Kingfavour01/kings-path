import type { Cadence } from "./types";

export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partsCache = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = partsCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    partsCache.set(tz, f);
  }
  return f;
}

export function isValidTimezone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    formatter(tz).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

export function partsInTz(date: Date, tz: string): LocalParts {
  const parts = formatter(tz).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") % 24,
    minute: get("minute"),
    second: get("second"),
  };
}

export function tzOffsetMs(date: Date, tz: string): number {
  const p = partsInTz(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  tz: string,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  let ts = guess - tzOffsetMs(new Date(guess), tz);
  ts = guess - tzOffsetMs(new Date(ts), tz);
  return new Date(ts);
}

function pad(n: number, len = 2): string {
  return String(n).padStart(len, "0");
}

export function localDate(date: Date, tz: string): string {
  const p = partsInTz(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function localHour(date: Date, tz: string): number {
  return partsInTz(date, tz).hour;
}

export function addLocalDays(date: Date, tz: string, days: number): Date {
  const p = partsInTz(date, tz);
  const cal = new Date(Date.UTC(p.year, p.month - 1, p.day + days));
  return zonedTimeToUtc(cal.getUTCFullYear(), cal.getUTCMonth() + 1, cal.getUTCDate(), p.hour, p.minute, p.second, tz);
}

export function endOfLocalDay(date: Date, tz: string): Date {
  const p = partsInTz(date, tz);
  const next = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  return zonedTimeToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, 0, 0, tz);
}

/** ISO-8601 week key (Monday start) for the local calendar date. */
export function localWeekKey(date: Date, tz: string): string {
  const p = partsInTz(date, tz);
  return isoWeekKeyForCalendarDate(p.year, p.month, p.day);
}

export function isoWeekKeyForCalendarDate(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${isoYear}-W${pad(week)}`;
}

export function startOfLocalWeek(date: Date, tz: string): Date {
  const p = partsInTz(date, tz);
  const cal = new Date(Date.UTC(p.year, p.month - 1, p.day));
  const dow = cal.getUTCDay() || 7; // Mon=1..Sun=7
  cal.setUTCDate(cal.getUTCDate() - (dow - 1));
  return zonedTimeToUtc(cal.getUTCFullYear(), cal.getUTCMonth() + 1, cal.getUTCDate(), 0, 0, 0, tz);
}

export function endOfLocalWeek(date: Date, tz: string): Date {
  const start = startOfLocalWeek(date, tz);
  const p = partsInTz(start, tz);
  const cal = new Date(Date.UTC(p.year, p.month - 1, p.day + 7));
  return zonedTimeToUtc(cal.getUTCFullYear(), cal.getUTCMonth() + 1, cal.getUTCDate(), 0, 0, 0, tz);
}

export const CHALLENGE_DAYS = 14;
export const LONG_TERM_DAYS = 60;

export function expiryFor(cadence: Cadence, from: Date, tz: string): Date {
  switch (cadence) {
    case "daily":
    case "special":
      return endOfLocalDay(from, tz);
    case "weekly":
      return endOfLocalWeek(from, tz);
    case "challenge":
      return addLocalDays(from, tz, CHALLENGE_DAYS);
    case "long_term":
      return addLocalDays(from, tz, LONG_TERM_DAYS);
  }
}

export function periodKeyFor(cadence: Cadence, questId: string, date: Date, tz: string): string {
  if (cadence === "daily" || cadence === "special") return localDate(date, tz);
  if (cadence === "weekly") return localWeekKey(date, tz);
  return `once:${questId}`;
}

export function isValidDateKey(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}
