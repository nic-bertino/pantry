import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type ComponentProps, useState } from "react";
import type { LocationGroup } from "@/hooks/use-locations";
import type { DisplayLocation } from "@/lib/types/location";
import type { LocationDetails } from "./location-details";
import { closestOpenPlace, LocationList } from "./location-list";

vi.mock("@/lib/i18n/use-translations", () => ({
	useTranslations: () => ({ t: (key: string) => key, locale: "en" }),
}));

let hasPane = false;
vi.mock("@/hooks/use-has-pane", () => ({ useHasPane: () => hasPane }));

vi.mock("@/hooks/use-location-param", () => ({
	locationHref: (id: string) => `?loc=${id}`,
	useLocationParam: () => {
		const [id, setId] = useState<string | null>(null);
		return { id, open: setId, close: () => setId(null) };
	},
}));

vi.mock("./location-card", () => ({
	ROWS_CLASS: "",
	LocationCard: ({
		location,
		selected,
		onClick,
	}: {
		location: DisplayLocation;
		selected?: boolean;
		onClick: () => void;
	}) => (
		<article data-testid="card">
			<a
				href={`?loc=${location.id}`}
				aria-current={selected ? "true" : undefined}
				onClick={(event) => {
					event.preventDefault();
					onClick();
				}}
			>
				{location.id}
			</a>
		</article>
	),
}));

vi.mock("./location-detail-sheet", () => ({
	LocationDetailSheet: ({ open }: { open: boolean }) => (open ? <div role="dialog" /> : null),
}));

vi.mock("./location-details", () => ({
	LocationDetails: ({
		location,
		note,
		titleRef,
		titleId,
		onClose,
	}: ComponentProps<typeof LocationDetails>) => (
		<>
			<h2 ref={titleRef} id={titleId} tabIndex={-1}>{`details ${location.id}`}</h2>
			<p>{note}</p>
			{onClose && (
				<button type="button" onClick={onClose}>
					close
				</button>
			)}
		</>
	),
}));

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

const noCounts = { "open-now": 0, today: 0, tomorrow: 0, "this-week": 0 };
const baseProps: ComponentProps<typeof LocationList> = {
	groups: [],
	unknown: [],
	nextUp: [],
	allLocations: [],
	filter: "this-week",
	distanceFilter: null,
	counts: noCounts,
	unfilteredCounts: noCounts,
	now: new Date("2026-12-14T18:00:00Z"),
	onFilterChange: () => {},
	onClearDistance: () => {},
};

function renderList(overrides: Partial<ComponentProps<typeof LocationList>> = {}) {
	return render(<LocationList {...baseProps} {...overrides} />);
}

describe("LocationList", () => {
	beforeEach(() => {
		hasPane = false;
	});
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

	it("shows and hides the places with no listed hours, and says which it will do", () => {
		renderList({ unknown: group("unknown", 0, 2).locations });
		expect(screen.queryAllByTestId("card")).toHaveLength(0);

		fireEvent.click(screen.getByRole("button", { name: /showMoreLocations/ }));
		expect(screen.getAllByTestId("card")).toHaveLength(2);

		fireEvent.click(screen.getByRole("button", { name: /hideMoreLocations/ }));
		expect(screen.queryAllByTestId("card")).toHaveLength(0);
	});

	it("fills the screen while the places load, so the footer stays below it", () => {
		const { container } = renderList({ isLoading: true });
		expect(container.firstElementChild).toHaveClass("min-h-dvh");
		expect(screen.queryAllByTestId("card")).toHaveLength(0);
	});

	describe("with room for details beside the list", () => {
		const openNow = (locations: Partial<DisplayLocation>[]): LocationGroup => ({
			...group("open-now", 0, 0),
			kind: "open-now",
			locations: locations as DisplayLocation[],
		});
		const near = openNow([
			{ id: "appointment", distance: 1, eligibility: { en: "By appointment only", es: "" } },
			{ id: "changed", distance: 2, session: { change: "moved" } as DisplayLocation["session"] },
			{ id: "walk-in", distance: 3 },
			{ id: "farther", distance: 4 },
		]);
		const renderPane = (group: LocationGroup) =>
			renderList({ groups: [group], allLocations: group.locations });

		beforeEach(() => {
			hasPane = true;
			vi.stubGlobal(
				"ResizeObserver",
				class {
					observe() {}
					disconnect() {}
				},
			);
		});
		afterEach(() => vi.unstubAllGlobals());

		it("starts with the closest open place that asks for nothing, and says why", () => {
			renderPane(near);
			expect(screen.getByRole("region", { name: "details walk-in" })).toBeInTheDocument();
			expect(screen.getByText("closestOpen")).toBeInTheDocument();
			expect(screen.getByRole("link", { name: "walk-in" })).toHaveAttribute("aria-current", "true");
			// The visitor opened nothing, so there is nothing to close and focus stays put
			expect(screen.queryByRole("button", { name: "close" })).toBeNull();
			expect(document.body).toHaveFocus();
		});

		it("suggests no place before a location is set, when the order isn't distance", () => {
			expect(closestOpenPlace([openNow([{ id: "first-by-name" }])])).toBeNull();
			renderPane(openNow([{ id: "first-by-name" }]));
			expect(screen.getByText("choosePlace")).toBeInTheDocument();
		});

		it("opens a place in the pane, not a sheet, and leaves the list in use", () => {
			renderPane(near);
			fireEvent.click(screen.getByRole("link", { name: "farther" }));
			expect(screen.queryByRole("dialog")).toBeNull();
			expect(screen.getByRole("heading", { name: "details farther" })).toHaveFocus();

			fireEvent.click(screen.getByRole("link", { name: "appointment" }));
			expect(screen.getByRole("heading", { name: "details appointment" })).toHaveFocus();
			expect(screen.getByRole("link", { name: "appointment" })).toHaveAttribute(
				"aria-current",
				"true",
			);
			expect(screen.queryByText("closestOpen")).toBeNull();
		});

		it("closes with its button or Escape, and puts focus back on the row", () => {
			renderPane(near);
			const row = screen.getByRole("link", { name: "farther" });

			fireEvent.click(row);
			fireEvent.click(screen.getByRole("button", { name: "close" }));
			expect(screen.getByRole("heading", { name: "details walk-in" })).toBeInTheDocument();
			expect(row).toHaveFocus();

			fireEvent.click(row);
			fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
			expect(screen.getByRole("heading", { name: "details walk-in" })).toBeInTheDocument();
			expect(row).toHaveFocus();
		});

		it("puts focus back on the row of the suggested place too", () => {
			renderPane(near);
			const row = screen.getByRole("link", { name: "walk-in" });
			fireEvent.click(row);
			fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
			expect(row).toHaveFocus();
		});

		it("goes back to its details when the open place is chosen again", () => {
			renderPane(near);
			const row = screen.getByRole("link", { name: "farther" });
			fireEvent.click(row);
			row.focus();
			fireEvent.click(row);
			expect(screen.getByRole("heading", { name: "details farther" })).toHaveFocus();
		});

		it("keeps focus at the list when the closed place has no row in it", () => {
			const { rerender } = renderPane(near);
			fireEvent.click(screen.getByRole("link", { name: "farther" }));
			rerender(
				<LocationList
					{...baseProps}
					groups={[openNow(near.locations.slice(0, 3))]}
					allLocations={near.locations}
				/>,
			);
			fireEvent.click(screen.getByRole("button", { name: "close" }));
			expect(document.body).not.toHaveFocus();
			expect(document.activeElement).toContainElement(
				screen.getByRole("link", { name: "walk-in" }),
			);
		});
	});

	it("opens a place in a sheet where there is no room beside the list", () => {
		const groups = [group("day-1", 1, 1)];
		renderList({ groups, allLocations: groups[0].locations });
		expect(screen.queryByText("choosePlace")).toBeNull();
		fireEvent.click(screen.getByRole("link", { name: "day-1-0" }));
		expect(screen.getByRole("dialog")).toBeInTheDocument();
	});
});
