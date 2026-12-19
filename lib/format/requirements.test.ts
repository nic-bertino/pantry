import { describe, expect, it } from "vitest";
import { requirementLabels } from "./requirements";

const labels = (en: string) => requirementLabels({ en, es: "" });

describe("requirementLabels", () => {
	it("shortens what applies to everyone", () => {
		expect(labels("ID required")).toEqual(["reqId"]);
		expect(labels("Call first to schedule an appointment")).toEqual(["reqAppointment"]);
		expect(labels("Serves zip codes: 92123")).toEqual(["reqZipCodes"]);
		expect(labels("Call first. Military ID required")).toEqual([
			"reqMilitaryId",
			"reqCallFirst",
		]);
	});

	it("puts who can come before what to bring, and stops at two", () => {
		expect(
			labels("Santee residents only. ID, utility bill, and proof of income required"),
		).toEqual(["reqResidents", "reqId"]);
	});

	it.each([
		"No eligibility required for your first 3 visits. After that, registration is needed.",
		"ID required for new neighbors",
		"By appointment only on Saturdays",
		"Wednesday is pre-registration only for seniors",
		"Families with children under 18 or seniors 65 and older",
		"Must be 21 or older, or accompanied by an adult",
		"Veterans and active-duty military prioritized at 2:00 PM",
	])("does not turn a condition into a rule for everyone: %s", (text) => {
		expect(labels(text)).toEqual(["seeRequirements"]);
	});

	it("points to the full text when it knows no short form", () => {
		expect(labels("Bring your own bags")).toEqual(["seeRequirements"]);
	});

	it("is empty when there is nothing to meet", () => {
		expect(requirementLabels(null)).toEqual([]);
		expect(labels(" ")).toEqual([]);
	});
});
