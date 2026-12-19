"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRightIcon } from "lucide-react";
import { useHasPane } from "@/hooks/use-has-pane";
import { locationHref, useLocationParam } from "@/hooks/use-location-param";
import type { LocationGroup } from "@/hooks/use-locations";
import type { DistanceRing } from "@/lib/geo/distance-ring";
import type { DisplayLocation, TimeFilter } from "@/lib/types/location";
import { approximateCount } from "@/lib/format/count";
import { formatDateInZone } from "@/lib/format/session";
import { useTranslations } from "@/lib/i18n/use-translations";
import { cn } from "@/lib/utils";
import { sectionId } from "./day-jump-bar";
import { EmptyState } from "./empty-state";
import { LocationCard, ROWS_CLASS } from "./location-card";
import { LocationDetailPane } from "./location-detail-pane";
import { LocationDetailSheet } from "./location-detail-sheet";

// Wrapper component that provides stable onClick via useCallback
function LocationCardWrapper({
	location,
	now,
	underOpenHeading,
	selected,
	onSelect,
}: {
	location: DisplayLocation;
	now: Date;
	underOpenHeading?: boolean;
	selected: boolean;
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
			selected={selected}
			onClick={handleClick}
		/>
	);
}

/**
 * The height a group heading takes above its rows (py-2, a text-sm line, mb-1).
 * The pane drops by this much, so its top edge meets the first row's.
 */
const BELOW_HEADING_CLASS = "mt-10";

function GroupHeading({ group, id }: { group: LocationGroup; id: string }) {
	const { t, locale } = useTranslations();

	const isOpenNow = group.kind === "open-now";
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

	// Sticks just below the day bar (h-11 + 1px border) so the
	// day stays visible while scrolling a long group
	return (
		<h2
			id={id}
			className={cn(
				"sticky top-[calc(2.75rem+1px)] z-30 -mx-1 mb-1 flex items-baseline gap-2 bg-background px-2 py-2 text-sm font-semibold",
				// What can be acted on right away leads the list. A step larger on
				// the same line height, so every heading is as tall as the others.
				isOpenNow && "text-base leading-5 text-brand-green",
			)}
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

/** The list, with room for details beside it from the width useHasPane names */
const COLUMNS_CLASS =
	"container mx-auto max-w-6xl px-4 py-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(20rem,38%)] md:items-start md:gap-5";

/**
 * What the pane shows before a place is chosen: the closest one open now that
 * lists nothing a visitor would need to check first. Null until a location is
 * set, since the list isn't in order of distance before then.
 */
export function closestOpenPlace(groups: LocationGroup[]): DisplayLocation | null {
	const open = groups.find((group) => group.kind === "open-now");
	return (
		open?.locations.find(
			(location) =>
				location.distance !== undefined &&
				!location.eligibility?.en.trim() &&
				!location.session?.change,
		) ?? null
	);
}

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

	const hasPane = useHasPane();
	const suggested = hasPane && !openedLocation ? closestOpenPlace(groups) : null;
	const selectedId = hasPane ? (openedLocation ?? suggested)?.id : null;

	// The sheet moves focus in and back out by itself. The pane is part of the
	// page, so do the same for it: to the name on opening, to the row on closing.
	const listRef = useRef<HTMLDivElement>(null);
	const paneRef = useRef<HTMLElement>(null);
	const paneTitleRef = useRef<HTMLHeadingElement>(null);
	const focusPane = useRef(false);
	const previousId = useRef(openId);
	useEffect(() => {
		const closedId = openId === null ? previousId.current : null;
		previousId.current = openId;
		if (!hasPane) {
			focusPane.current = false;
			return;
		}
		if (openId && focusPane.current) {
			paneTitleRef.current?.focus({ preventScroll: true });
		} else if (
			closedId &&
			// Focus went with the details, or is still in the pane. Elsewhere, leave it be.
			(document.activeElement === document.body ||
				paneRef.current?.contains(document.activeElement))
		) {
			const href = CSS.escape(locationHref(closedId));
			// A filter can leave the place without a row, so fall back to the list
			const row = listRef.current?.querySelector<HTMLElement>(`a[href="${href}"]`);
			(row ?? listRef.current)?.focus({ preventScroll: true });
		}
		focusPane.current = false;
	}, [openId, hasPane]);

	const handleLocationSelect = useCallback(
		(location: DisplayLocation) => {
			if (location.id === previousId.current) {
				// Already open, so nothing changes but where focus is
				paneTitleRef.current?.focus({ preventScroll: true });
				return;
			}
			focusPane.current = true;
			openLocation(location.id);
		},
		[openLocation],
	);
	const handleSheetOpenChange = useCallback(
		(open: boolean) => {
			if (!open) closeLocation();
		},
		[closeLocation],
	);
	const handleKeyDown = (event: React.KeyboardEvent) => {
		if (event.key === "Escape" && hasPane && openedLocation) closeLocation();
	};

	if (isLoading) {
		return (
			// A screen tall, so the footer doesn't show and then jump away
			<div className={cn(COLUMNS_CLASS, "min-h-dvh")}>
				<div className="space-y-2">
					{[...Array(3)].map((_, i) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: static skeleton list
						<div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />
					))}
				</div>
				<div className="hidden h-80 animate-pulse rounded-xl bg-muted md:block" />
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
			{/* biome-ignore lint/a11y/noStaticElementInteractions: Escape is a shortcut; the pane has a close button */}
			<div className={COLUMNS_CLASS} onKeyDown={handleKeyDown}>
				<div ref={listRef} tabIndex={-1} className="min-w-0 outline-none">
					{isEmpty ? (
						<EmptyState
							filter={filter}
							distanceFilter={distanceFilter}
							counts={counts}
							unfilteredCounts={unfilteredCounts}
							nextUp={nextUp}
							selectedId={selectedId}
							now={now}
							onSelect={handleLocationSelect}
							onFilterChange={onFilterChange}
							onClearDistance={onClearDistance}
						/>
					) : (
						<div>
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
										className="mt-4 scroll-mt-[calc(2.75rem+1px)] first:mt-0 focus:outline-none"
									>
										{showHeadings && <GroupHeading group={group} id={headingId} />}
										<div className={ROWS_CLASS}>
											{group.locations.map((location, index) => (
												<div
													key={location.id}
													// A deferred card holds a guessed height until it renders,
													// which moves everything under it. Not on the first screen.
													style={
														cardsBefore[groupIndex] + index < FIRST_SCREEN
															? undefined
															: { contentVisibility: "auto", containIntrinsicSize: "auto 86px" }
													}
												>
													<LocationCardWrapper
														location={location}
														now={now}
														underOpenHeading={showHeadings && group.kind === "open-now"}
														selected={location.id === selectedId}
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
												{t(showUnknown ? "hideMoreLocations" : "showMoreLocations", {
													count: approximateCount(unknown.length),
												})}
											</span>
											<span className="text-xs">{t("hoursNotListed")}</span>
										</span>
									</button>

									{showUnknown && (
										<div className={`${ROWS_CLASS} mt-3`}>
											{unknown.map((location) => (
												<LocationCardWrapper
													key={location.id}
													location={location}
													now={now}
													selected={location.id === selectedId}
													onSelect={handleLocationSelect}
												/>
											))}
										</div>
									)}
								</div>
							)}
						</div>
					)}
				</div>
				{hasPane && (
					<LocationDetailPane
						ref={paneRef}
						className={showHeadings && !isEmpty ? BELOW_HEADING_CLASS : undefined}
						location={openedLocation ?? suggested}
						now={now}
						note={suggested ? t("closestOpen") : undefined}
						titleRef={paneTitleRef}
						onClose={openedLocation ? closeLocation : undefined}
					/>
				)}
			</div>

			<LocationDetailSheet
				location={openedLocation ?? lastShown}
				now={now}
				open={!hasPane && openedLocation !== null}
				onOpenChange={handleSheetOpenChange}
			/>
		</>
	);
}
