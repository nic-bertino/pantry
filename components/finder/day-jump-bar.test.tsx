import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { LocationGroup } from "@/hooks/use-locations";
import { DayJumpBar, groupForFilter, sectionId } from "./day-jump-bar";

vi.mock("@/lib/i18n/use-translations", () => ({
	useTranslations: () => ({ t: (key: string) => key, locale: "en" }),
}));

const group = (
	key: string,
	kind: LocationGroup["kind"],
	dayOffset: number,
	count: number,
): LocationGroup => ({
	key,
	kind,
	dayOffset,
	// A Wednesday, in Pacific time
	date: new Date("2026-12-16T18:00:00Z"),
	timezone: "America/Los_Angeles",
	locations: Array.from({ length: count }, () => ({})) as LocationGroup["locations"],
});

const week = [
	group("open-now", "open-now", 0, 1),
	group("later-today", "later-today", 0, 2),
	group("day-1", "day", 1, 4),
	group("day-3", "day", 3, 7),
];

describe("DayJumpBar", () => {
	beforeAll(() => {
		vi.stubGlobal(
			"ResizeObserver",
			class {
				observe() {}
				disconnect() {}
			},
		);
		window.matchMedia = vi.fn().mockReturnValue({ matches: true });
	});
	afterEach(cleanup);

	it("offers every day in the list, with how many places each has", () => {
		render(<DayJumpBar groups={week} />);
		expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
			"groupOpenNow1",
			"groupLaterToday2",
			"groupTomorrow4",
			"Wed7",
		]);
	});

	it("scrolls to the day's section and hides nothing", () => {
		const section = document.createElement("section");
		section.id = sectionId(week[2]);
		section.scrollIntoView = vi.fn();
		document.body.append(section);

		render(<DayJumpBar groups={week} />);
		fireEvent.click(screen.getByRole("button", { name: /groupTomorrow/ }));

		expect(section.scrollIntoView).toHaveBeenCalledWith({
			behavior: "auto",
			block: "start",
		});
		expect(screen.getAllByRole("button")).toHaveLength(4);
		section.remove();
	});

	it("moves focus to the day's section, so Tab carries on from there", () => {
		const section = document.createElement("section");
		section.id = sectionId(week[2]);
		section.tabIndex = -1;
		section.scrollIntoView = vi.fn();
		document.body.append(section);

		render(<DayJumpBar groups={week} />);
		const chip = screen.getByRole("button", { name: /groupTomorrow/ });
		chip.focus();
		fireEvent.click(chip);

		expect(document.activeElement).toBe(section);
		section.remove();
	});

	it("renders nothing when the list is empty", () => {
		const { container } = render(<DayJumpBar groups={[]} />);
		expect(container).toBeEmptyDOMElement();
	});

	it("holds its space while the places load, with nothing to read or press", () => {
		const { container } = render(<DayJumpBar groups={[]} isLoading />);
		expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
		expect(screen.queryByRole("navigation")).toBeNull();
		expect(screen.queryAllByRole("button")).toHaveLength(0);
	});
});

describe("groupForFilter", () => {
	it("lands old filter links on the matching day", () => {
		expect(groupForFilter("tomorrow", week)?.key).toBe("day-1");
	});

	it("keeps a link for today at the top, where what is open now comes first", () => {
		expect(groupForFilter("today", week)).toBeNull();
		expect(groupForFilter("today", week.slice(1))).toBeNull();
	});

	it("leaves links that mean the top of the list alone", () => {
		expect(groupForFilter("open-now", week)).toBeNull();
		expect(groupForFilter("this-week", week)).toBeNull();
		expect(groupForFilter("tomorrow", week.slice(0, 2))).toBeNull();
	});
});
