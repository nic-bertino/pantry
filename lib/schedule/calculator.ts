import type {
	AvailabilityStatus,
	DayOfWeek,
	SchedulePattern,
	Session,
	TimeRange,
} from "@/lib/types/location";
import { DAY_NAMES } from "@/lib/types/location";
import { changeOnDate, type DayChange, usualHours } from "./closures";

/**
 * Time components in a specific timezone
 */
interface LocalTimeComponents {
	hour: number;
	minute: number;
	dayOfWeek: DayOfWeek;
	dayOfMonth: number;
	month: number;
	year: number;
}

// Constructing Intl.DateTimeFormat is ~35x slower than reusing one, and
// schedule math calls this thousands of times per render pass
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timezone: string): Intl.DateTimeFormat {
	let formatter = formatterCache.get(timezone);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat("en-US", {
			timeZone: timezone,
			hour: "numeric",
			minute: "numeric",
			weekday: "short",
			day: "numeric",
			month: "numeric",
			year: "numeric",
			hour12: false,
		});
		formatterCache.set(timezone, formatter);
	}
	return formatter;
}

/**
 * Get current time components in a specific timezone using Intl API
 */
function getTimeInTimezone(date: Date, timezone: string): LocalTimeComponents {
	const parts = getFormatter(timezone).formatToParts(date);
	const getPart = (type: string) =>
		parts.find((p) => p.type === type)?.value || "";

	// Some engines report midnight as "24" with hour12: false
	const hour = Number.parseInt(getPart("hour"), 10) % 24;
	const minute = Number.parseInt(getPart("minute"), 10);
	const dayOfMonth = Number.parseInt(getPart("day"), 10);
	const month = Number.parseInt(getPart("month"), 10) - 1; // 0-indexed
	const year = Number.parseInt(getPart("year"), 10);

	// Map weekday string to DayOfWeek number
	const weekdayMap: Record<string, DayOfWeek> = {
		Sun: 0,
		Mon: 1,
		Tue: 2,
		Wed: 3,
		Thu: 4,
		Fri: 5,
		Sat: 6,
	};
	const dayOfWeek = weekdayMap[getPart("weekday")] ?? 0;

	return { hour, minute, dayOfWeek, dayOfMonth, month, year };
}

/**
 * Get the nth occurrence of a weekday in a given month
 * e.g., getNthWeekdayOfMonth(2024, 0, 3, 1) = 1st Wednesday of January 2024
 */
export function getNthWeekdayOfMonth(
	year: number,
	month: number,
	weekday: DayOfWeek,
	nth: number,
): Date | null {
	if (nth < 1 || nth > 5) return null;

	const firstOfMonth = new Date(year, month, 1);
	const firstWeekday = firstOfMonth.getDay() as DayOfWeek;

	// Calculate the first occurrence of the target weekday
	let dayOffset = weekday - firstWeekday;
	if (dayOffset < 0) dayOffset += 7;

	const firstOccurrence = 1 + dayOffset;
	const targetDay = firstOccurrence + (nth - 1) * 7;

	// Check if the target day is still in the same month
	const result = new Date(year, month, targetDay);
	if (result.getMonth() !== month) return null;

	return result;
}

/** How far ahead to look for the next opening; monthly places can be weeks away */
const NEXT_OPENING_DAYS = 62;

/**
 * Calculate current availability status for a location
 */
export function calculateAvailability(
	schedule: SchedulePattern,
	now: Date = new Date(),
	timezone = "America/Los_Angeles",
): AvailabilityStatus {
	if (schedule.type === "unknown") return { status: "unknown" };

	const session = getNextSession(schedule, now, timezone, {
		fromDay: 0,
		toDay: NEXT_OPENING_DAYS,
	});
	if (!session) return { status: "closed", opensAt: null };
	if (session.opensAt <= now) return { status: "open", closesAt: session.closesAt };

	const { opensAt, dayOffset } = session;
	const minutesUntil = Math.ceil((opensAt.getTime() - now.getTime()) / 60_000);
	return dayOffset === 0 && minutesUntil <= 30
		? { status: "opening-soon", opensAt, minutesUntil }
		: { status: "closed", opensAt };
}

/**
 * Check if a location is open during a specific day
 */
export function isOpenOnDay(
	schedule: SchedulePattern,
	date: Date,
	timezone = "America/Los_Angeles",
): boolean {
	const { year, month, dayOfMonth, dayOfWeek } = getTimeInTimezone(date, timezone);
	return hoursOnDate(schedule, year, month, dayOfMonth, dayOfWeek) !== null;
}

/**
 * Check if a location is open within a date range
 */
export function isOpenInRange(
	schedule: SchedulePattern,
	startDate: Date,
	endDate: Date,
	timezone = "America/Los_Angeles",
): boolean {
	const current = new Date(startDate);
	while (current <= endDate) {
		if (isOpenOnDay(schedule, current, timezone)) return true;
		current.setDate(current.getDate() + 1);
	}
	return false;
}

/**
 * Filter helpers for time-based filters
 */
export function isOpenNow(
	schedule: SchedulePattern,
	now: Date = new Date(),
	timezone = "America/Los_Angeles",
): boolean {
	const status = calculateAvailability(schedule, now, timezone);
	return status.status === "open";
}

export function isOpenToday(
	schedule: SchedulePattern,
	now: Date = new Date(),
	timezone = "America/Los_Angeles",
): boolean {
	return getNextSession(schedule, now, timezone, { fromDay: 0, toDay: 0 }) !== null;
}

export function isOpenTomorrow(
	schedule: SchedulePattern,
	now: Date = new Date(),
	timezone = "America/Los_Angeles",
): boolean {
	return getNextSession(schedule, now, timezone, { fromDay: 1, toDay: 1 }) !== null;
}

/**
 * Open at some point in the next 7 days (today through 6 days out).
 * Matches the window used to label sessions, so nothing in "This Week"
 * resolves to a session that's actually a week or more away.
 */
export function isOpenThisWeek(
	schedule: SchedulePattern,
	now: Date = new Date(),
	timezone = "America/Los_Angeles",
): boolean {
	// Include unknown schedules - we can't determine they're NOT open this week
	if (schedule.type === "unknown") return true;
	return getNextSession(schedule, now, timezone, { fromDay: 0, toDay: 6 }) !== null;
}

/**
 * Build the instant at which the wall clock in `timezone` reads the given
 * local date and time. Day overflow (e.g. day 32) rolls into the next month.
 */
function dateAtLocalTime(
	year: number,
	month: number,
	day: number,
	hour: number,
	minute: number,
	timezone: string,
): Date {
	const wanted = Date.UTC(year, month, day, hour, minute);
	let guess = wanted;
	// Two passes settle the offset, including across DST transitions
	for (let i = 0; i < 2; i++) {
		const local = getTimeInTimezone(new Date(guess), timezone);
		const got = Date.UTC(
			local.year,
			local.month,
			local.dayOfMonth,
			local.hour,
			local.minute,
		);
		guess += wanted - got;
	}
	return new Date(guess);
}

/**
 * Hours the usual schedule gives a date, or null when it is closed that day
 */
function usualHoursOnDate(
	schedule: SchedulePattern,
	year: number,
	month: number,
	day: number,
	dayOfWeek: DayOfWeek,
): TimeRange | null {
	switch (schedule.type) {
		case "weekly":
			return schedule.schedule[DAY_NAMES[dayOfWeek]];
		case "special": {
			const { pattern } = schedule;
			if (pattern.weekday !== dayOfWeek) return null;
			const matches = pattern.occurrences.some(
				(nth) =>
					getNthWeekdayOfMonth(year, month, pattern.weekday, nth)?.getDate() ===
					day,
			);
			return matches ? pattern.timeRange : null;
		}
		case "unknown":
			return null;
	}
}

/**
 * Hours on a specific calendar date (month is 0-11) once the closure note is
 * taken into account, or null when closed that day
 */
function hoursOnDate(
	schedule: SchedulePattern,
	year: number,
	month: number,
	day: number,
	dayOfWeek: DayOfWeek,
): { range: TimeRange; change?: Session["change"] } | null {
	const usual = usualHoursOnDate(schedule, year, month, day, dayOfWeek);
	const change = changeOnDate(schedule, year, month + 1, day);

	if (change?.kind === "closed") return null;
	if (change?.kind === "uncertain") return usual && { range: usual, change: "uncertain" };
	if (change?.kind === "open") {
		const range = change.hours ?? usual ?? usualHours(schedule);
		if (!range) return null;
		return range === usual ? { range } : { range, change: "moved" };
	}
	return usual && { range: usual };
}

/**
 * What the closure note says about today at this place, or null when it says nothing
 */
export function changeToday(
	schedule: SchedulePattern,
	now: Date,
	timezone: string,
): DayChange | null {
	const { year, month, dayOfMonth } = getTimeInTimezone(now, timezone);
	return changeOnDate(schedule, year, month + 1, dayOfMonth);
}

/** How far ahead a closure note is still worth showing */
const NOTE_DAYS = 180;

/** Whether a closure note is about today or later. One with no dates we can read always is. */
export function isNoteCurrent(schedule: SchedulePattern, now: Date, timezone: string): boolean {
	const { changes } = schedule;
	if (!changes) return false;
	if (!changes.closed.length && !changes.open.length && !changes.uncertain.length) return true;

	const today = getTimeInTimezone(now, timezone);
	for (let offset = 0; offset <= NOTE_DAYS; offset++) {
		const date = new Date(Date.UTC(today.year, today.month, today.dayOfMonth + offset));
		if (changeOnDate(schedule, date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())) {
			return true;
		}
	}
	return false;
}

/**
 * Find the first session that hasn't ended yet, searching calendar days
 * `fromDay` through `toDay` (inclusive) relative to today in `timezone`.
 */
export function getNextSession(
	schedule: SchedulePattern,
	now: Date,
	timezone: string,
	{ fromDay = 0, toDay = 6 }: { fromDay?: number; toDay?: number } = {},
): Session | null {
	if (schedule.type === "unknown") return null;

	const today = getTimeInTimezone(now, timezone);

	for (let offset = fromDay; offset <= toDay; offset++) {
		const date = new Date(
			Date.UTC(today.year, today.month, today.dayOfMonth + offset),
		);
		const year = date.getUTCFullYear();
		const month = date.getUTCMonth();
		const day = date.getUTCDate();
		const hours = hoursOnDate(
			schedule,
			year,
			month,
			day,
			date.getUTCDay() as DayOfWeek,
		);
		if (!hours) continue;
		const { range, change } = hours;

		const opensAt = dateAtLocalTime(
			year,
			month,
			day,
			range.open.hour,
			range.open.minute,
			timezone,
		);
		const closesAt = dateAtLocalTime(
			year,
			month,
			day,
			range.close.hour,
			range.close.minute,
			timezone,
		);
		if (closesAt <= now) continue;

		return {
			opensAt,
			closesAt,
			dayOffset: offset,
			...(range.openEnded && { openEnded: true }),
			...(change && { change }),
		};
	}

	return null;
}

/**
 * Export timezone helper for use in display components
 */
export { getTimeInTimezone };
