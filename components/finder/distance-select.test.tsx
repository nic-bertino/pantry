import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DisplayLocation } from "@/lib/types/location";
import { DistanceSelect } from "./distance-select";

vi.mock("@/lib/i18n/use-translations", () => ({
	useTranslations: () => ({
		t: (key: string, vars?: Record<string, string | number>) =>
			vars ? `${key} ${Object.values(vars).join(" ")}` : key,
		locale: "en",
	}),
}));

const near = [{ distance: 1.2 }] as DisplayLocation[];

describe("DistanceSelect", () => {
	afterEach(cleanup);

	it("sets a radius and clears it again in one tap", () => {
		const onDistanceChange = vi.fn();
		const { rerender } = render(
			<DistanceSelect
				locations={near}
				distanceFilter={null}
				onDistanceChange={onDistanceChange}
			/>,
		);

		const anyBtn = screen.getByRole("button", { name: "anyDistance" });
		const fiveMiBtn = screen.getByRole("button", { name: "withinMiles 5" });
		expect(anyBtn).toHaveAttribute("aria-pressed", "true");
		expect(fiveMiBtn).toHaveAttribute("aria-pressed", "false");

		fireEvent.click(fiveMiBtn);
		expect(onDistanceChange).toHaveBeenLastCalledWith("within5");

		rerender(
			<DistanceSelect
				locations={near}
				distanceFilter="within5"
				onDistanceChange={onDistanceChange}
			/>,
		);
		expect(
			screen.getByRole("button", { name: "withinMiles 5" }),
		).toHaveAttribute("aria-pressed", "true");

		fireEvent.click(screen.getByRole("button", { name: "anyDistance" }));
		expect(onDistanceChange).toHaveBeenLastCalledWith(null);
	});

	it("stays away until distances are known", () => {
		const { container } = render(
			<DistanceSelect
				locations={[{}] as DisplayLocation[]}
				distanceFilter={null}
				onDistanceChange={() => {}}
			/>,
		);
		expect(container).toBeEmptyDOMElement();
	});
});
