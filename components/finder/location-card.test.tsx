import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DisplayLocation } from "@/lib/types/location";
import { LocationCard } from "./location-card";

vi.mock("@/lib/i18n/use-translations", () => ({
	useTranslations: () => ({
		t: (key: string, vars?: Record<string, string>) =>
			vars ? `${key} ${Object.values(vars).join(" ")}` : key,
		tBilingual: (content: { en: string } | null) => content?.en ?? "",
		locale: "en",
	}),
}));

const location = {
	id: "pantry-one",
	name: { en: "Pantry One", es: "Pantry One" },
	city: "Santee",
	timezone: "America/Los_Angeles",
	eligibility: null,
} as DisplayLocation;
const now = new Date("2026-12-14T18:00:00Z");

describe("LocationCard", () => {
	afterEach(cleanup);

	it("opens here from its name, the one link in the row", () => {
		const onClick = vi.fn();
		render(<LocationCard location={location} now={now} onClick={onClick} />);
		const link = screen.getByRole("link", { name: "Pantry One" });
		expect(link).toHaveAttribute("href", "?loc=pantry-one");

		const followed = fireEvent.click(link);
		expect(onClick).toHaveBeenCalledOnce();
		expect(followed).toBe(false);
	});

	it("leaves a click meant for a new tab to the browser", () => {
		const onClick = vi.fn();
		render(<LocationCard location={location} now={now} onClick={onClick} />);
		const followed = fireEvent.click(screen.getByRole("link"), {
			metaKey: true,
		});
		expect(onClick).not.toHaveBeenCalled();
		expect(followed).toBe(true);
	});

	it("says when its details are the ones showing", () => {
		const { rerender } = render(<LocationCard location={location} now={now} />);
		expect(screen.getByRole("link")).not.toHaveAttribute("aria-current");
		rerender(<LocationCard location={location} now={now} selected />);
		expect(screen.getByRole("link")).toHaveAttribute("aria-current", "true");
	});

	it("shows how far it is once that is known", () => {
		const { rerender } = render(<LocationCard location={location} now={now} />);
		expect(screen.queryByText(/milesAway/)).toBeNull();

		rerender(
			<LocationCard location={{ ...location, distance: 13.46 }} now={now} />,
		);
		expect(screen.getByText("milesAway 13.5")).toBeInTheDocument();
	});

	it("says what the place requires", () => {
		const eligibility = { en: "ID required", es: "Se requiere identificación" };
		render(<LocationCard location={{ ...location, eligibility }} now={now} />);
		expect(screen.getByText("reqId")).toBeInTheDocument();
	});

	it("surfaces walk-up and drive-through service tags on the card", () => {
		render(
			<LocationCard
				location={{ ...location, tags: ["Walk-up", "Drive-through"] }}
				now={now}
			/>,
		);
		expect(screen.getByText("walkUp")).toBeInTheDocument();
		expect(screen.getByText("driveThrough")).toBeInTheDocument();
	});
});
