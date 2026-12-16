/**
 * Bilingual text content for English and Spanish
 */
export interface BilingualText {
	en: string;
	es: string;
}

/**
 * Parsed time range for schedule calculations
 */
export interface TimeRange {
	open: { hour: number; minute: number };
	close: { hour: number; minute: number };
	/** Only a start time is known, as in "1 PM while supplies last"; `close` is a guess */
	openEnded?: boolean;
}

/**
 * Weekly schedule with day-specific hours
 */
export interface WeeklySchedule {
	monday: TimeRange | null;
	tuesday: TimeRange | null;
	wednesday: TimeRange | null;
	thursday: TimeRange | null;
	friday: TimeRange | null;
	saturday: TimeRange | null;
	sunday: TimeRange | null;
}

/**
 * Day of week (0 = Sunday, 6 = Saturday)
 */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Special schedule pattern like "1st and 3rd Wednesday"
 */
export interface SpecialPattern {
	weekday: DayOfWeek;
	occurrences: number[]; // e.g., [1, 3] for "1st and 3rd"
	timeRange: TimeRange;
}

/**
 * Union type for all schedule patterns
 */
export type SchedulePattern = (
	| { type: "weekly"; schedule: WeeklySchedule }
	| { type: "special"; pattern: SpecialPattern }
	| { type: "unknown"; rawText: string }
) & {
	/** Read from the closure note when the data loads, never published with it */
	changes?: ScheduleChanges;
};

/** A date in a closure note, which rarely gives the year. Month is 1-12. */
export interface CalendarDay {
	month: number;
	day: number;
	year?: number;
}

/** Dates that break a place's usual schedule */
export interface ScheduleChanges {
	/** `to` is null when no end is given ("from 5/19/26 to TBD") */
	closed: { from: CalendarDay; to: CalendarDay | null }[];
	/** `hours` is null when the note gives only the date */
	open: { date: CalendarDay; hours: TimeRange | null }[];
	/** Open, but the place asks people to call for the hours */
	uncertain: CalendarDay[];
}

/**
 * Service type tags
 */
export type ServiceTag = "Walk-up" | "Drive-through";

/**
 * Core food distribution location
 */
export interface FoodLocation {
	id: string;
	name: BilingualText;
	description: BilingualText;
	address: string;
	city: string;
	state: string;
	postcode: string;
	timezone: string; // IANA timezone ID, e.g., "America/Los_Angeles"
	coordinates?: { lat: number; lng: number };
	phone: string | null;
	website: string | null;
	schedule: SchedulePattern;
	rawScheduleText: BilingualText;
	closures: BilingualText | null;
	eligibility: BilingualText | null;
	tags: ServiceTag[];
	hidden: boolean;
}

/**
 * Computed availability status
 */
export type AvailabilityStatus =
	| { status: "open"; closesAt: Date }
	| { status: "closed"; opensAt: Date | null }
	| { status: "opening-soon"; opensAt: Date; minutesUntil: number }
	| { status: "unknown" };

/**
 * A single distribution window, resolved to concrete instants
 */
export interface Session {
	opensAt: Date;
	closesAt: Date;
	dayOffset: number; // Calendar days from today in the location's timezone
	/** The closing time is a guess, so never show it */
	openEnded?: boolean;
	/** A closure note moved this session here, or says to call for its hours */
	change?: "moved" | "uncertain";
}

/**
 * Location with computed fields for display
 */
export interface DisplayLocation extends FoodLocation {
	availability: AvailabilityStatus;
	distance?: number; // Miles from user
	session?: Session | null; // Session matching the active time filter
}

/**
 * Time filter options
 */
export type TimeFilter = "open-now" | "today" | "tomorrow" | "this-week";

/**
 * App locale
 */
export type Locale = "en" | "es";

/**
 * Day names for lookup
 */
export const DAY_NAMES = [
	"sunday",
	"monday",
	"tuesday",
	"wednesday",
	"thursday",
	"friday",
	"saturday",
] as const;

export type DayName = (typeof DAY_NAMES)[number];
