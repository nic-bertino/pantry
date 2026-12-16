import type {
	CalendarDay,
	FoodLocation,
	SchedulePattern,
	ScheduleChanges,
	TimeRange,
} from "@/lib/types/location";
import { parseTimeRange, parseTimes } from "./parser";

const DATE = String.raw`(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?`;
const TIME = String.raw`\d{1,2}:\d{2}\s*(?:am|pm|a\.m\.|p\.m\.)?`;

// The parts of a closure note that matter, in the order they are tried.
// Anything between them ("on", "and", "distribution") is skipped.
const TOKEN = new RegExp(
	[
		String.raw`(?<uncertain>early closures?|call for)`,
		String.raw`(?<closed>\bclosed\b|\bno food distribution\b|\bnot\b)`,
		String.raw`(?<open>\brescheduled to\b|\bwill be on\b|\bopen\b)`,
		String.raw`(?<christmasEve>christmas eve)`,
		String.raw`(?<newYearsEve>new year['’]?s eve)`,
		String.raw`(?<dates>${DATE}(?:\s*(?:-|–|through|thru|to)\s*(?:${DATE}|(?<tbd>tbd)))?)`,
		String.raw`(?<hours>${TIME}\s*(?:-|–|to)\s*${TIME})`,
	].join("|"),
	"gi",
);

function calendarDay(month: string, day: string, year?: string): CalendarDay {
	const date: CalendarDay = { month: Number(month), day: Number(day) };
	if (year) date.year = Number(year.length === 2 ? `20${year}` : year);
	return date;
}

/** Hours with no AM or PM ("from 4:00 to 7:30") follow the place's usual half of the day */
function parseNoteHours(text: string, usual: TimeRange | null): TimeRange | null {
	const range = text.replace(/\s+to\s+/i, " - ");
	if (/[ap]\.?m/i.test(range)) return parseTimeRange(range);
	if (!usual) return null;
	return parseTimeRange(`${range.trim()} ${usual.open.hour >= 12 ? "PM" : "AM"}`);
}

/**
 * Read a closure note, such as "Closed on 12/23. Open on 12/22 from 8:30 - 9:30 AM".
 * Each date belongs to the last of "closed", "open" or "call for" before it. A date
 * with neither is one that moved: "12/18 rescheduled to 12/11".
 */
export function parseClosures(text: string, usual: TimeRange | null): ScheduleChanges {
	const changes: ScheduleChanges = { closed: [], open: [], uncertain: [] };
	let mode: keyof ScheduleChanges = "closed";
	let clauseStart = 0;

	const add = (from: CalendarDay, to: CalendarDay | null) => {
		if (mode === "open") changes.open.push({ date: from, hours: null });
		else if (mode === "uncertain") changes.uncertain.push(from);
		else changes.closed.push({ from, to });
	};

	for (const match of text.matchAll(TOKEN)) {
		const found = match.groups ?? {};
		if (found.uncertain) mode = "uncertain";
		else if (found.closed) mode = "closed";
		else if (found.open) {
			mode = "open";
			clauseStart = changes.open.length;
		} else if (found.christmasEve) add({ month: 12, day: 24 }, { month: 12, day: 24 });
		else if (found.newYearsEve) add({ month: 12, day: 31 }, { month: 12, day: 31 });
		else if (found.dates) {
			const [m1, d1, y1, m2, d2, y2] = [...found.dates.matchAll(new RegExp(DATE, "g"))].flatMap(
				(m) => [m[1], m[2], m[3]],
			);
			const from = calendarDay(m1, d1, y1);
			add(from, found.tbd ? null : m2 ? calendarDay(m2, d2, y2) : from);
		} else if (found.hours && mode === "open") {
			const hours = parseNoteHours(found.hours, usual);
			for (const day of changes.open.slice(clauseStart)) day.hours = hours;
		}
	}

	return changes;
}

/** The hours a place keeps on any day it opens, or null when they vary by day */
export function usualHours(schedule: SchedulePattern): TimeRange | null {
	if (schedule.type === "unknown") return null;
	if (schedule.type === "special") return schedule.pattern.timeRange;
	const ranges = Object.values(schedule.schedule).filter((range) => range !== null);
	const same = new Set(ranges.map((range) => JSON.stringify(range))).size === 1;
	return same ? ranges[0] : null;
}

/**
 * Correct a place's schedule from its own words. The published data drops the
 * closure note, and gives a monthly place with only a start time made-up hours.
 */
export function withSourceText(location: FoodLocation): FoodLocation {
	let { schedule } = location;
	if (schedule.type === "special") {
		const timeRange = parseTimes(location.rawScheduleText.en);
		if (timeRange) schedule = { ...schedule, pattern: { ...schedule.pattern, timeRange } };
	}
	if (location.closures?.en.trim()) {
		const changes = parseClosures(location.closures.en, usualHours(schedule));
		schedule = { ...schedule, changes };
	}
	return { ...location, schedule };
}

const order = (year: number, month: number, day: number) => year * 10000 + month * 100 + day;

/**
 * Notes rarely give a year, and only dates near today are ever asked about, so
 * a date without one matches the month and day of any year.
 */
function isWithin(
	{ from, to }: { from: CalendarDay; to: CalendarDay | null },
	year: number,
	month: number,
	day: number,
): boolean {
	if (from.year) {
		const date = order(year, month, day);
		if (date < order(from.year, from.month, from.day)) return false;
		if (!to) return true;
		// "12/24/2026 - 1/2" ends the next year
		const wraps = order(0, to.month, to.day) < order(0, from.month, from.day);
		return date <= order(to.year ?? from.year + (wraps ? 1 : 0), to.month, to.day);
	}
	if (!to) return true;
	const date = order(0, month, day);
	const start = order(0, from.month, from.day);
	const end = order(0, to.month, to.day);
	return start <= end ? date >= start && date <= end : date >= start || date <= end;
}

export type DayChange =
	| { kind: "closed" }
	| { kind: "open"; hours: TimeRange | null }
	| { kind: "uncertain" };

/** What a closure note says about one date (month is 1-12), or null when it says nothing */
export function changeOnDate(
	{ changes }: SchedulePattern,
	year: number,
	month: number,
	day: number,
): DayChange | null {
	if (!changes) return null;
	const isDay = (date: CalendarDay) => isWithin({ from: date, to: date }, year, month, day);

	if (changes.uncertain.some(isDay)) return { kind: "uncertain" };
	const open = changes.open.find(({ date }) => isDay(date));
	if (open) return { kind: "open", hours: open.hours };
	if (changes.closed.some((range) => isWithin(range, year, month, day))) return { kind: "closed" };
	return null;
}
