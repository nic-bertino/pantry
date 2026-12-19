import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DisplayLocation } from "@/lib/types/location";
import { DistanceSelect } from "./distance-select";

vi.mock("@/lib/i18n/use-translations", () => ({
	useTranslations: () => ({ t: (key: string) => key, locale: "en" }),
}));

const near = [{ distance: 1.2 }] as DisplayLocation[];

describe("DistanceSelect", () => {
	afterEach(cleanup);

	it("sets a radius and clears it again", () => {
		const onDistanceChange = vi.fn();
		const { rerender } = render(
			<DistanceSelect locations={near} distanceFilter={null} onDistanceChange={onDistanceChange} />,
		);
		const select = screen.getByRole("combobox", { name: "distanceRings" });

		fireEvent.change(select, { target: { value: "within5" } });
		expect(onDistanceChange).toHaveBeenLastCalledWith("within5");

		rerender(
			<DistanceSelect locations={near} distanceFilter="within5" onDistanceChange={onDistanceChange} />,
		);
		fireEvent.change(select, { target: { value: "" } });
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
