import type { BilingualText } from "@/lib/types/location";

export type RequirementKey =
	| "reqZipCodes"
	| "reqResidents"
	| "reqSeniors"
	| "reqStudents"
	| "reqMilitary"
	| "reqMilitaryId"
	| "reqId"
	| "reqAppointment"
	| "reqCallFirst"
	| "reqRegistration"
	| "seeRequirements";

/** A row has room for two; the details sheet has the full text */
const MAX_LABELS = 2;

/**
 * Wording that makes a requirement apply only to some people or some days.
 * A short label would state it as a rule for everyone and could turn away
 * someone who qualifies, so these point to the full text instead.
 */
const CONDITIONAL =
	/\bnew (neighbors|clients)\b|\bfirst \d+ visits\b|\bprioritized\b|\baccompanied\b|\blottery\b|\bchoice\b|\b\d(st|nd|rd|th)\b|\bon (sun|mon|tues|wednes|thurs|fri|satur)days\b|day is\b|\bor seniors\b/i;

// Who can come, then what to do or bring: the first can end the trip
const RULES: [RequirementKey, RegExp][] = [
	["reqZipCodes", /\bzip codes?\b|\bresidents of \d{5}/i],
	["reqResidents", /\bresidents only\b/i],
	["reqSeniors", /\bseniors only\b/i],
	["reqStudents", /\bstudents only\b/i],
	["reqMilitary", /\b(military|veterans)\b[^.]*\bonly\b/i],
	["reqMilitaryId", /\bmilitary ID\b/i],
	["reqAppointment", /\bby appointment only\b|\bschedule an appointment\b/i],
	["reqCallFirst", /\bcall first\b/i],
	["reqId", /\bID\b/],
	["reqRegistration", /\bregistration\b|\bsign up\b/i],
];

/** Short labels for a list row, read from the English text; none when there is nothing to meet */
export function requirementLabels(eligibility: BilingualText | null): RequirementKey[] {
	const text = eligibility?.en.trim();
	if (!text) return [];
	if (CONDITIONAL.test(text)) return ["seeRequirements"];

	const found = RULES.filter(([, pattern]) => pattern.test(text)).map(([key]) => key);
	const labels = found.filter(
		(key) =>
			!(key === "reqId" && found.includes("reqMilitaryId")) &&
			!(key === "reqCallFirst" && found.includes("reqAppointment")),
	);
	return labels.length > 0 ? labels.slice(0, MAX_LABELS) : ["seeRequirements"];
}
