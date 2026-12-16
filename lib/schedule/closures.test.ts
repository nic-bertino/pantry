import { describe, expect, it } from "vitest";
import type { FoodLocation, TimeRange } from "@/lib/types/location";
import { calculateAvailability, getNextSession, isNoteCurrent } from "./calculator";
import { withSourceText } from "./closures";

const TZ = "America/Los_Angeles";
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const range = (open: number, close: number): TimeRange => ({
	open: { hour: open, minute: 0 },
	close: { hour: close, minute: 0 },
});

function place(schedule: unknown, closures: string, text = ""): FoodLocation["schedule"] {
	return withSourceText({
		schedule,
		rawScheduleText: { en: text, es: "" },
		closures: { en: closures, es: "" },
	} as FoodLocation).schedule;
}

const weekly = (closures: string, hours = range(9, 12), days = DAYS) =>
	place(
		{
			type: "weekly",
			schedule: Object.fromEntries(DAYS.map((day) => [day, days.includes(day) ? hours : null])),
		},
		closures,
	);

const monthly = (weekday: number, occurrences: number[], hours: TimeRange, closures: string) =>
	place({ type: "special", pattern: { weekday, occurrences, timeRange: hours } }, closures);

/** Midnight in San Diego, in winter */
const day = (date: string) => new Date(`${date}T00:00:00-08:00`);

/** "9:00-12:00" on that date, or "closed" */
function hoursOn(schedule: FoodLocation["schedule"], date: string): string {
	const session = getNextSession(schedule, day(date), TZ, { fromDay: 0, toDay: 0 });
	if (!session) return "closed";
	const time = (at: Date) =>
		at.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
	return `${time(session.opensAt)}-${time(session.closesAt)}${session.change ? ` ${session.change}` : ""}`;
}

describe("closure notes", () => {
	it.each([
		["Closed 12/25, 1/1", ["2026-12-25", "2027-01-01"], ["2026-12-24", "2026-12-26", "2027-01-02"]],
		["No Food Distribution on 12/25 & 12/26", ["2026-12-25", "2026-12-26"], ["2026-12-27"]],
		["Closed 12/19-1/2", ["2026-12-19", "2026-12-31", "2027-01-02"], ["2026-12-18", "2027-01-03"]],
		["Closed from 12/21 - 1/3.", ["2026-12-21", "2027-01-03"], ["2026-12-20", "2027-01-04"]],
		["Closed 12/25/2026 through 1/4/2027", ["2026-12-25", "2027-01-04"], ["2026-12-24", "2027-01-05"]],
		["Closed from 5/19/26 to TBD", ["2026-12-16", "2027-02-01"], ["2026-05-18"]],
		["No food distribution on Friday 1/1/2027.", ["2027-01-01"], ["2026-01-01"]],
	])("%s", (note, closed, open) => {
		for (const date of closed) expect([date, hoursOn(weekly(note), date)]).toEqual([date, "closed"]);
		for (const date of open) expect([date, hoursOn(weekly(note), date)]).toEqual([date, "09:00-12:00"]);
	});

	it("moves a session to the date the note gives", () => {
		const school = monthly(3, [1, 3], range(15, 17), "Closed on 12/16. Open on 12/23");
		expect(hoursOn(school, "2026-12-16")).toBe("closed");
		expect(hoursOn(school, "2026-12-23")).toBe("15:00-17:00 moved");

		const moved = monthly(4, [3, 4, 5], range(14, 16), "Closed on 12/24 (Rescheduled to 12/23)");
		expect(hoursOn(moved, "2026-12-24")).toBe("closed");
		expect(hoursOn(moved, "2026-12-23")).toBe("14:00-16:00 moved");

		expect(hoursOn(monthly(5, [1, 3], range(15, 16), "12/18 rescheduled to 12/11"), "2026-12-18")).toBe("closed");
		const december = monthly(6, [4], range(8, 10), "December distribution will be on 12/19 and not 12/26");
		expect(hoursOn(december, "2026-12-19")).toBe("08:00-10:00 moved");
		expect(hoursOn(december, "2026-12-26")).toBe("closed");
	});

	it("uses the hours the note gives, for every date beside them", () => {
		const note = "Closed on 1/18, 2/15. Open on 1/22, 2/19 from 2:00 - 3:00 PM";
		expect(hoursOn(monthly(1, [1, 3], range(9, 10), note), "2027-01-22")).toBe("14:00-15:00 moved");
		expect(hoursOn(monthly(1, [1, 3], range(9, 10), note), "2027-02-19")).toBe("14:00-15:00 moved");
		// No AM or PM: the place usually opens in the afternoon
		const noon = monthly(4, [1], range(12, 13), "December distribution will be on 12/17 from 4:00 to 7:30");
		expect(hoursOn(noon, "2026-12-17")).toBe("16:00-19:30 moved");
	});

	it("keeps an open day open, and flags one whose hours need a call", () => {
		const promise = weekly("Open 12/24 & 12/25; call for 12/25 limited hours");
		expect(hoursOn(promise, "2026-12-24")).toBe("09:00-12:00");
		expect(hoursOn(promise, "2026-12-25")).toBe("09:00-12:00 uncertain");

		const early = weekly(
			"Closed on 12/25, 12/26, and 1/1. Early closures on Christmas Eve and New Years Eve (call for hours)",
		);
		expect(hoursOn(early, "2026-12-24")).toBe("09:00-12:00 uncertain");
		expect(hoursOn(early, "2026-12-25")).toBe("closed");
		expect(hoursOn(early, "2026-12-31")).toBe("09:00-12:00 uncertain");
	});

	it("skips closed days when it looks for the next opening", () => {
		const status = calculateAvailability(weekly("Closed 12/19-1/2"), day("2026-12-21"), TZ);
		expect(status).toEqual({ status: "closed", opensAt: new Date("2027-01-03T09:00:00-08:00") });
	});

	it("stays current until its last date, and when it has no dates", () => {
		const current = (note: string, date: string) => isNoteCurrent(weekly(note), day(date), TZ);
		expect(current("Closed on 12/12", "2026-12-12")).toBe(true);
		expect(current("Closed on 12/12", "2026-12-13")).toBe(false);
		expect(current("Closed on 12/12, 2/15", "2026-12-13")).toBe(true);
		expect(current("Closed on holidays", "2026-12-13")).toBe(true);
	});
});

describe("hours in the place's own words", () => {
	it("replace the made-up ones in the data", () => {
		const school = place(
			{ type: "special", pattern: { weekday: 2, occurrences: [2, 4], timeRange: range(9, 12) } },
			"",
			"2nd and 4th Tuesday of the month at 1:00 PM while supplies last",
		);
		const session = getNextSession(school, day("2026-12-22"), TZ, { fromDay: 0, toDay: 0 });
		expect(session).toMatchObject({ opensAt: new Date("2026-12-22T13:00:00-08:00"), openEnded: true });
	});
});
