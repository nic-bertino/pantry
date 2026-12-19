import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmptyState } from "./empty-state";

vi.mock("@/lib/i18n/use-translations", () => ({
	useTranslations: () => ({ t: (key: string) => key, locale: "en" }),
}));

const none = { "open-now": 0, today: 0, tomorrow: 0, "this-week": 0 };

function renderEmpty(overrides: Partial<ComponentProps<typeof EmptyState>> = {}) {
	return render(
		<EmptyState
			filter="this-week"
			distanceFilter={null}
			counts={none}
			unfilteredCounts={none}
			nextUp={[]}
			now={new Date("2026-12-14T18:00:00Z")}
			onSelect={() => {}}
			onFilterChange={() => {}}
			onClearDistance={() => {}}
			{...overrides}
		/>,
	);
}

describe("EmptyState", () => {
	afterEach(cleanup);

	it("offers every distance when the distance filter emptied the list", () => {
		const onClearDistance = vi.fn();
		renderEmpty({
			distanceFilter: "within5",
			unfilteredCounts: { ...none, "this-week": 80 },
			onClearDistance,
		});
		fireEvent.click(screen.getByRole("button", { name: "showAllDistances" }));
		expect(onClearDistance).toHaveBeenCalledOnce();
		expect(screen.queryByRole("link")).toBeNull();
	});

	it("points to Feeding San Diego when nothing here can help", () => {
		renderEmpty();
		expect(screen.getByRole("link", { name: "visitFeedingSanDiego" })).toHaveAttribute(
			"href",
			"https://www.feedingsandiego.com",
		);
	});
});
