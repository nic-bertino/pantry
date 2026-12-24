import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocationPrompt } from "./location-prompt";

vi.mock("@/lib/i18n/use-translations", () => ({
	useTranslations: () => ({ t: (key: string) => key }),
}));

vi.mock("@/lib/geo/zip-lookup", () => ({
	isValidZipFormat: (zip: string) => /^\d{5}$/.test(zip),
	hasCountyZipPrefix: (zip: string) => /^(919|920|921)/.test(zip),
	getCoordinatesForZip: (zip: string) =>
		zip === "92101" ? { lat: 32.72, lng: -117.16 } : null,
}));

vi.mock("@/lib/analytics/clarity", () => ({ trackClarityEvent: vi.fn() }));

function renderPrompt(
	overrides: Partial<ComponentProps<typeof LocationPrompt>> = {},
) {
	const props = {
		permissionState: "prompt" as const,
		isLoading: false,
		error: null,
		onRequestBrowserLocation: vi.fn(),
		onSetZipLocation: vi.fn(),
		...overrides,
	};
	render(<LocationPrompt {...props} />);
	return props;
}

const typeZip = (zip: string) => {
	fireEvent.change(screen.getByLabelText("zipCode"), {
		target: { value: zip },
	});
	fireEvent.click(screen.getByRole("button", { name: "zipSubmit" }));
};

describe("LocationPrompt", () => {
	afterEach(cleanup);

	it("asks for the browser's location in one tap", () => {
		const props = renderPrompt();
		fireEvent.click(screen.getByRole("button", { name: "useMyLocation" }));
		expect(props.onRequestBrowserLocation).toHaveBeenCalledOnce();
	});

	it("sets the location from a ZIP code", () => {
		const props = renderPrompt();
		typeZip("92101");
		expect(props.onSetZipLocation).toHaveBeenCalledWith("92101", {
			lat: 32.72,
			lng: -117.16,
		});
	});

	it("says what is wrong with a ZIP it can't use", () => {
		const props = renderPrompt();
		typeZip("123");
		expect(screen.getByRole("alert")).toHaveTextContent("invalidZip");
		typeZip("92199");
		expect(screen.getByRole("alert")).toHaveTextContent("zipNotFound");
		expect(props.onSetZipLocation).not.toHaveBeenCalled();
	});

	it("shows progress while the browser finds the location", () => {
		renderPrompt({ isLoading: true });
		expect(screen.getByRole("button", { name: "locatingYou" })).toBeDisabled();
	});

	it("leaves only the ZIP field when location access is blocked", () => {
		renderPrompt({ permissionState: "denied" });
		expect(screen.queryByRole("button", { name: "useMyLocation" })).toBeNull();
		expect(screen.getByText("locationBlocked")).toBeInTheDocument();
		expect(screen.getByLabelText("zipCode")).toBeInTheDocument();
	});

	it("opens the steps to turn location on from the warning, over the page", () => {
		renderPrompt({ permissionState: "denied" });
		expect(screen.queryAllByRole("listitem")).toHaveLength(0);

		fireEvent.click(screen.getByRole("button", { name: "locationBlocked" }));
		const dialog = screen.getByRole("dialog", { name: "turnOnLocation" });
		expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);

		fireEvent.click(within(dialog).getByRole("button", { name: "close" }));
		expect(screen.queryAllByRole("listitem")).toHaveLength(0);
	});

	it("says nothing about location access when it isn't blocked", () => {
		renderPrompt();
		expect(screen.queryByText("locationBlocked")).toBeNull();
	});

	it("names the ZIP field with a label in view and gives a sample ZIP placeholder", () => {
		renderPrompt();
		const field = screen.getByLabelText("zipCode");
		expect(screen.getByText("zipCode").tagName).toBe("LABEL");
		expect(field).toHaveAttribute("placeholder", "92101");
		expect(field).not.toHaveAttribute("aria-label");
	});

	it("offers the two ways as alternatives, joined by 'or'", () => {
		renderPrompt();
		const form = screen.getByLabelText("zipCode").closest("form");
		expect(form).toHaveTextContent(/^or\s*zipCode/);
	});

	it("drops the 'or' when the ZIP field is the only way", () => {
		renderPrompt({ permissionState: "denied" });
		expect(screen.queryByText("or")).toBeNull();
	});

	it("attaches the submit to the field, named for screen readers", () => {
		renderPrompt();
		const group = screen
			.getByLabelText("zipCode")
			.closest('[data-slot="input-group"]');
		const submit = screen.getByRole("button", { name: "zipSubmit" });
		expect(group).toContainElement(submit);
		expect(submit).toHaveAttribute("type", "submit");
		expect(submit).toHaveTextContent("");
	});

	it("fills one button at a time", () => {
		const filled = () =>
			screen
				.getAllByRole("button")
				.filter((button) => button.dataset.variant === "default")
				.map(
					(button) => button.getAttribute("aria-label") ?? button.textContent,
				);

		renderPrompt();
		expect(filled()).toEqual(["useMyLocation"]);
		cleanup();

		renderPrompt({ permissionState: "denied" });
		expect(filled()).toEqual(["zipSubmit"]);
	});

	it("explains itself in one line", () => {
		renderPrompt();
		expect(screen.getByRole("heading")).toHaveTextContent("closestFirst");
		expect(screen.getByRole("region").querySelectorAll("p")).toHaveLength(0);
	});

	it("shows why the browser could not find the location", () => {
		renderPrompt({ error: "Location request timed out" });
		expect(screen.getByRole("alert")).toHaveTextContent("locationTimedOut");
	});
});
