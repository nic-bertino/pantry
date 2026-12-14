import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import type { LocationGroup } from "@/hooks/use-locations";
import type { DisplayLocation } from "@/lib/types/location";
import { LocationList } from "./location-list";

vi.mock("@/lib/i18n/use-translations", () => ({
	useTranslations: () => ({ t: (key: string) => key, locale: "en" }),
}));

vi.mock("@/hooks/use-location-param", () => ({
	useLocationParam: () => ({ id: null, open: vi.fn(), close: vi.fn() }),
}));

vi.mock("./location-card", () => ({
	LocationCard: ({ location }: { location: DisplayLocation }) => (
		<article data-testid="card">{location.id}</article>
	),
}));

vi.mock("./location-detail-sheet", () => ({ LocationDetailSheet: () => null }));

const group = (key: string, dayOffset: number, count: number): LocationGroup => ({
	key,
	kind: "day",
	dayOffset,
	date: new Date("2026-12-16T18:00:00Z"),
	timezone: "America/Los_Angeles",
	locations: Array.from({ length: count }, (_, i) => ({
		id: `${key}-${i}`,
	})) as LocationGroup["locations"],
});

function renderList(overrides: Partial<ComponentProps<typeof LocationList>> = {}) {
	const counts = { "open-now": 0, today: 0, tomorrow: 0, "this-week": 0 };
	return render(
		<LocationList
			groups={[]}
			unknown={[]}
			nextUp={[]}
			allLocations={[]}
			filter="this-week"
			distanceFilter={null}
			counts={counts}
			unfilteredCounts={counts}
			now={new Date("2026-12-14T18:00:00Z")}
			onFilterChange={() => {}}
			onClearDistance={() => {}}
			{...overrides}
		/>,
	);
}

describe("LocationList", () => {
	afterEach(cleanup);

	it("renders the first screen of cards in full and defers the rest", () => {
		// The first screen runs past the first group into the second
		renderList({ groups: [group("day-1", 1, 5), group("day-2", 2, 10)] });

		const deferred = screen
			.getAllByTestId("card")
			.filter((card) => card.parentElement?.style.contentVisibility === "auto")
			.map((card) => card.textContent);

		expect(deferred).toEqual(["day-2-7", "day-2-8", "day-2-9"]);
	});

	it("lets each day's section take focus from a day chip, without a tab stop", () => {
		const { container } = renderList({
			groups: [group("day-1", 1, 1), group("day-2", 2, 1)],
		});

		const sections = [...container.querySelectorAll("section")];
		expect(sections.map((section) => section.id)).toEqual([
			"section-day-1",
			"section-day-2",
		]);
		expect(sections.map((section) => section.tabIndex)).toEqual([-1, -1]);
	});

	it("fills the screen while the places load, so the footer stays below it", () => {
		const { container } = renderList({ isLoading: true });
		expect(container.firstElementChild).toHaveClass("min-h-dvh");
		expect(screen.queryAllByTestId("card")).toHaveLength(0);
	});
});
