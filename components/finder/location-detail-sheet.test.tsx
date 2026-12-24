import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withSourceText } from "@/lib/schedule/closures";
import type { DisplayLocation } from "@/lib/types/location";
import { LocationDetailSheet } from "./location-detail-sheet";
import { buildDirectionsUrl } from "./location-details";

vi.mock("@/lib/i18n/use-translations", () => ({
	useTranslations: () => ({
		t: (key: string, vars?: Record<string, string>) =>
			vars ? `${key} ${Object.values(vars).join(" ")}` : key,
		tBilingual: (content: { en: string } | null) => content?.en ?? "",
		locale: "en",
	}),
}));

const location: DisplayLocation = {
	id: "pantry-one",
	name: { en: "Pantry One", es: "Pantry One" },
	description: { en: "", es: "" },
	address: "123 Main St",
	city: "San Diego",
	state: "CA",
	postcode: "92101",
	timezone: "America/Los_Angeles",
	phone: null,
	website: null,
	schedule: { type: "unknown" } as DisplayLocation["schedule"],
	rawScheduleText: { en: "", es: "" },
	closures: null,
	eligibility: null,
	tags: [],
	hidden: false,
	availability: { status: "unknown" },
};

function openSheet(
	overrides: Partial<DisplayLocation> = {},
	onOpenChange = vi.fn(),
) {
	render(
		<LocationDetailSheet
			location={{ ...location, ...overrides }}
			now={new Date("2026-12-14T18:00:00Z")}
			open
			onOpenChange={onOpenChange}
		/>,
	);
	return within(screen.getByRole("dialog"));
}

describe("LocationDetailSheet", () => {
	afterEach(cleanup);

	it("keeps Directions and Call together at the end, after everything there is to check", () => {
		const sheet = openSheet({
			distance: 46.24,
			phone: "760-707-6681",
			website: "https://www.example.org/food/",
		});
		const directions = sheet.getByRole("link", { name: "directions" });
		const call = sheet.getByRole("link", { name: "call" });

		expect(directions).toHaveTextContent(/^directions$/);
		expect(directions).toHaveAttribute(
			"href",
			`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent("123 Main St, San Diego, CA 92101")}`,
		);
		expect(call).toHaveTextContent(/^call$/);
		expect(call).toHaveAttribute("href", "tel:7607076681");
		expect(call.parentElement).toBe(directions.parentElement);
		expect(sheet.getAllByRole("link").slice(-2)).toEqual([directions, call]);
	});

	it("offers only Directions when there is no phone number", () => {
		const sheet = openSheet();
		expect(sheet.getByRole("link", { name: "directions" })).toBeInTheDocument();
		expect(sheet.queryByRole("link", { name: "call" })).toBeNull();
	});

	it("gives the same distance as the list, and none when there is none", () => {
		expect(
			openSheet({ distance: 46.24 }).getByText("aboutMilesAway 46.2"),
		).toBeInTheDocument();
		cleanup();
		expect(openSheet().queryByText(/aboutMilesAway/)).toBeNull();
	});

	it("builds Apple Maps directions on iOS and Google Maps directions elsewhere", () => {
		const address = "123 Main St, San Diego, CA 92101";
		expect(buildDirectionsUrl(address, true)).toBe(
			`https://maps.apple.com/?daddr=${encodeURIComponent(address)}`,
		);
		expect(buildDirectionsUrl(address, false)).toBe(
			`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`,
		);
	});

	it("has a close button", () => {
		const onOpenChange = vi.fn();
		const sheet = openSheet({}, onOpenChange);
		fireEvent.click(sheet.getByRole("button", { name: "close" }));
		expect(onOpenChange).toHaveBeenCalled();
		expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
	});

	it("shares the place via navigator.share when available", () => {
		const share = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, "share", {
			value: share,
			configurable: true,
			writable: true,
		});
		const sheet = openSheet();
		fireEvent.click(sheet.getByRole("button", { name: "share" }));
		expect(share).toHaveBeenCalledWith(
			expect.objectContaining({
				title: "Pantry One",
				url: expect.stringContaining("?loc=pantry-one"),
			}),
		);
	});

	it("says how visitors are served", () => {
		const sheet = openSheet({ tags: ["Walk-up", "Drive-through"] });
		expect(sheet.getByText("walkUp, driveThrough")).toBeInTheDocument();
	});

	it("spells out the address, phone and website under Details, each linked like its action", () => {
		const sheet = openSheet({
			phone: "760-707-6681",
			website: "https://www.example.org/food/",
		});
		const details = within(sheet.getByRole("region", { name: "details" }));

		expect(details.getByText("address").nextElementSibling).toHaveTextContent(
			"123 Main St, San Diego, CA 92101",
		);
		expect(details.getByText("phone").nextElementSibling).toHaveTextContent(
			"760-707-6681",
		);
		expect(details.getByText("website").nextElementSibling).toHaveTextContent(
			"example.org/food",
		);

		const hrefs = (links: HTMLElement[]) =>
			links.map((link) => link.getAttribute("href"));
		const actions = sheet.getAllByRole("link").slice(-2);
		expect(hrefs(details.getAllByRole("link"))).toEqual([
			...hrefs(actions),
			"https://www.example.org/food/",
		]);
	});

	it("dials an extension after a pause instead of running it into the number", () => {
		const phoneHref = (phone: string) => {
			const href = openSheet({ phone })
				.getByRole("link", { name: phone })
				.getAttribute("href");
			cleanup();
			return href;
		};
		expect(phoneHref("760-757-2121 2200")).toBe("tel:7607572121,2200");
		expect(phoneHref("619-226-7625 2")).toBe("tel:6192267625,2");
		// Spaces inside the number are not an extension
		expect(phoneHref("(760) 757 2121")).toBe("tel:7607572121");
	});

	it("lists only the details the place has", () => {
		const details = within(
			openSheet().getByRole("region", { name: "details" }),
		);
		expect(details.getByText("address")).toBeInTheDocument();
		expect(details.queryByText("phone")).toBeNull();
		expect(details.queryByText("website")).toBeNull();
	});

	it("gives the place's note its own section, after the hours and before the details", () => {
		const sheet = openSheet({
			description: {
				en: "Wednesday: walk up\nThursday: drive through only",
				es: "",
			},
			rawScheduleText: { en: "Wed-Thu 9:00 AM - 11:00 AM", es: "" },
		});
		const heading = sheet.getByRole("heading", { name: "goodToKnow" });
		const note = within(heading.parentElement as HTMLElement).getByText(
			/Wednesday: walk up/,
		);

		// One line per day stays one line per day
		expect(note.textContent).toBe(
			"Wednesday: walk up\nThursday: drive through only",
		);
		expect(note).toHaveClass("whitespace-pre-line");
		const follows = Node.DOCUMENT_POSITION_FOLLOWING;
		expect(
			sheet
				.getByRole("heading", { name: "hours" })
				.compareDocumentPosition(heading) & follows,
		).toBeTruthy();
		expect(
			heading.compareDocumentPosition(
				sheet.getByRole("region", { name: "details" }),
			) & follows,
		).toBeTruthy();
	});

	it("leaves the section out when the place has no note", () => {
		expect(
			openSheet().queryByRole("heading", { name: "goodToKnow" }),
		).toBeNull();
	});

	describe("closure note", () => {
		const hours = {
			open: { hour: 9, minute: 0 },
			close: { hour: 12, minute: 0 },
		};
		const monday = (en: string) =>
			withSourceText({
				...location,
				schedule: {
					type: "weekly",
					schedule: {
						monday: hours,
						tuesday: null,
						wednesday: null,
						thursday: null,
						friday: null,
						saturday: null,
						sunday: null,
					},
				},
				rawScheduleText: { en: "Mon: 9:00 AM - 12:00 PM", es: "" },
				closures: { en, es: en },
			});

		it("is shown, and a day it closes is neither open nor marked Today", () => {
			const sheet = openSheet(monday("Closed on 12/14"));
			expect(sheet.getByText("Closed on 12/14")).toBeInTheDocument();
			expect(sheet.queryByText(/^openUntil/)).not.toBeInTheDocument();
			expect(sheet.queryByText("today")).not.toBeInTheDocument();
		});

		it("is dropped once its dates have passed", () => {
			const sheet = openSheet(monday("Closed on 12/7"));
			expect(sheet.queryByText("Closed on 12/7")).not.toBeInTheDocument();
			expect(sheet.getByText("today")).toBeInTheDocument();
		});
	});
});
