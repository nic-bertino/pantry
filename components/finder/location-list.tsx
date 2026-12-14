"use client";

import { useState, useCallback } from "react";
import { ChevronRightIcon } from "lucide-react";
import { useLocationParam } from "@/hooks/use-location-param";
import type { LocationGroup } from "@/hooks/use-locations";
import type { DistanceRing } from "@/lib/geo/distance-ring";
import type { DisplayLocation, TimeFilter } from "@/lib/types/location";
import { approximateCount } from "@/lib/format/count";
import { formatDateInZone } from "@/lib/format/session";
import { useTranslations } from "@/lib/i18n/use-translations";
import { sectionId } from "./day-jump-bar";
import { EmptyState } from "./empty-state";
import { LocationCard } from "./location-card";
import { LocationDetailSheet } from "./location-detail-sheet";

// Wrapper component that provides stable onClick via useCallback
function LocationCardWrapper({
	location,
	now,
	underOpenHeading,
	onSelect,
}: {
	location: DisplayLocation;
	now: Date;
	underOpenHeading?: boolean;
	onSelect: (location: DisplayLocation) => void;
}) {
	const handleClick = useCallback(() => {
		onSelect(location);
	}, [location, onSelect]);

	return (
		<LocationCard
			location={location}
			now={now}
			underOpenHeading={underOpenHeading}
			onClick={handleClick}
		/>
	);
}

function GroupHeading({ group, id }: { group: LocationGroup; id: string }) {
	const { t, locale } = useTranslations();

	let title: string;
	let date: string | null = null;

	if (group.kind === "open-now") {
		title = t("groupOpenNow");
	} else if (group.kind === "later-today") {
		title = t("groupLaterToday");
	} else {
		const format = (options: Parameters<typeof formatDateInZone>[3]) =>
			formatDateInZone(group.date, group.timezone, locale, options);
		const weekday = format({ weekday: "long" });
		title =
			group.dayOffset === 1
				? t("groupTomorrow")
				: weekday.charAt(0).toLocaleUpperCase(locale) + weekday.slice(1);
		date = format({ month: "short", day: "numeric" });
	}

	// Sticks just below the filter bar (py-2 + h-10 chips + 1px border) so the
	// day stays visible while scrolling a long group
	return (
		<h2
			id={id}
			className="sticky top-[calc(3.5rem+1px)] z-30 -mx-1 mb-1 flex items-baseline gap-2 bg-background px-2 py-2 text-sm font-semibold"
		>
			{title}
			{date && <span className="font-normal text-muted-foreground">{date}</span>}
		</h2>
	);
}

/**
 * Cards that can be in view when the list first shows, on a tall screen.
 * They render in full; the rest wait until scrolled near.
 */
const FIRST_SCREEN = 12;

interface LocationListProps {
	groups: LocationGroup[];
	/** Locations without a parseable schedule */
	unknown: DisplayLocation[];
	/** Upcoming sessions, suggested when nothing matches */
	nextUp: DisplayLocation[];
	/** Every location, so a link to one opens whatever the filters show */
	allLocations: DisplayLocation[];
	filter: TimeFilter;
	distanceFilter: DistanceRing;
	/** Per-filter counts within the distance ring, and ignoring it */
	counts: Record<TimeFilter, number>;
	unfilteredCounts: Record<TimeFilter, number>;
	now: Date;
	isLoading?: boolean;
	onFilterChange: (filter: TimeFilter) => void;
	onClearDistance: () => void;
}

export function LocationList({
	groups,
	unknown,
	nextUp,
	allLocations,
	filter,
	distanceFilter,
	counts,
	unfilteredCounts,
	now,
	isLoading,
	onFilterChange,
	onClearDistance,
}: LocationListProps) {
	const { t } = useTranslations();
	// The open location lives in the URL, so Back closes the details
	const { id: openId, open: openLocation, close: closeLocation } =
		useLocationParam();
	const openedLocation = openId
		? (allLocations.find((location) => location.id === openId) ?? null)
		: null;
	// Keep the last one shown so the sheet has content while it animates out
	const [lastShown, setLastShown] = useState<DisplayLocation | null>(null);
	if (openedLocation && openedLocation !== lastShown) {
		setLastShown(openedLocation);
	}
	const [showUnknown, setShowUnknown] = useState(false);

	const handleLocationSelect = useCallback(
		(location: DisplayLocation) => openLocation(location.id),
		[openLocation],
	);
	const handleSheetOpenChange = useCallback(
		(open: boolean) => {
			if (!open) closeLocation();
		},
		[closeLocation],
	);

	if (isLoading) {
		return (
			// A screen tall, so the footer doesn't show and then jump away
			<div className="container mx-auto min-h-dvh max-w-3xl px-4 py-4">
				<div className="space-y-2">
					{[...Array(3)].map((_, i) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: static skeleton list
						<div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />
					))}
				</div>
			</div>
		);
	}

	// The filter chip already says "Open now", so a heading would repeat it
	const showHeadings = filter !== "open-now";
	const isEmpty = groups.length === 0 && unknown.length === 0;

	// How many cards come before each group, to count from the top of the list
	const cardsBefore = groups.map((_, groupIndex) =>
		groups
			.slice(0, groupIndex)
			.reduce((count, earlier) => count + earlier.locations.length, 0),
	);

	return (
		<>
			{isEmpty ? (
				<EmptyState
					filter={filter}
					distanceFilter={distanceFilter}
					counts={counts}
					unfilteredCounts={unfilteredCounts}
					nextUp={nextUp}
					now={now}
					onSelect={handleLocationSelect}
					onFilterChange={onFilterChange}
					onClearDistance={onClearDistance}
				/>
			) : (
				<div className="container mx-auto max-w-3xl px-4 py-4">
					{groups.map((group, groupIndex) => {
						const headingId = `group-${group.key}`;
						return (
							<section
								key={group.key}
								id={sectionId(group)}
								aria-labelledby={showHeadings ? headingId : undefined}
								// A day chip moves focus here, so Tab carries on from this day
								tabIndex={-1}
								// Lands a jump just below the pinned day bar
								className="mt-4 scroll-mt-[calc(3.5rem+1px)] first:mt-0 focus:outline-none"
							>
								{showHeadings && <GroupHeading group={group} id={headingId} />}
								<div className="space-y-2">
									{group.locations.map((location, index) => (
										<div
											key={location.id}
											// A deferred card holds a guessed height until it renders,
											// which moves everything under it. Not on the first screen.
											style={
												cardsBefore[groupIndex] + index < FIRST_SCREEN
													? undefined
													: { contentVisibility: "auto", containIntrinsicSize: "0 80px" }
											}
										>
											<LocationCardWrapper
												location={location}
												now={now}
												underOpenHeading={showHeadings && group.kind === "open-now"}
												onSelect={handleLocationSelect}
											/>
										</div>
									))}
								</div>
							</section>
						);
					})}

					{/* Unknown schedule locations - collapsible */}
					{unknown.length > 0 && (
						<div className={groups.length > 0 ? "mt-8 pt-6 border-t border-border" : ""}>
							<button
								type="button"
								onClick={() => setShowUnknown(!showUnknown)}
								aria-expanded={showUnknown}
								className="flex w-full items-center gap-3 px-3 py-3 text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-md transition-colors"
							>
								<ChevronRightIcon
									aria-hidden="true"
									className="h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none"
									style={{ transform: showUnknown ? "rotate(90deg)" : "rotate(0deg)" }}
								/>
								<span className="flex flex-col items-start gap-0.5">
									<span className="font-medium text-foreground">
										{t("moreLocationsCount", { count: approximateCount(unknown.length) })}
									</span>
									<span className="text-xs">{t("callForHours")}</span>
								</span>
							</button>

							{showUnknown && (
								<div className="space-y-2 mt-3">
									{unknown.map((location) => (
										<LocationCardWrapper
											key={location.id}
											location={location}
											now={now}
											onSelect={handleLocationSelect}
										/>
									))}
								</div>
							)}
						</div>
					)}
				</div>
			)}

			<LocationDetailSheet
				location={openedLocation ?? lastShown}
				now={now}
				open={openedLocation !== null}
				onOpenChange={handleSheetOpenChange}
			/>
		</>
	);
}
