"use client";

import { useSearchParams } from "next/navigation";
import {
	Suspense,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import {
	DayJumpBar,
	groupForFilter,
	scrollToGroup,
} from "@/components/finder/day-jump-bar";
import { DistanceSelect } from "@/components/finder/distance-select";
import { Footer } from "@/components/finder/footer";
import { Header } from "@/components/finder/header";
import { LocationInput } from "@/components/finder/location-input";
import { LocationList } from "@/components/finder/location-list";
import { LocationPrompt } from "@/components/finder/location-prompt";
import { hasSavedLocation, useGeolocation } from "@/hooks/use-geolocation";
import { useLocations } from "@/hooks/use-locations";
import { useRegion } from "@/hooks/use-region";
import type { DistanceRing } from "@/lib/geo/distance-ring";
import { useTranslations } from "@/lib/i18n/use-translations";
import type { TimeFilter } from "@/lib/types/location";

const subscribeToNothing = () => () => {};

const TIME_FILTERS: TimeFilter[] = [
	"open-now",
	"today",
	"tomorrow",
	"this-week",
];

function parseFilterParam(value: string | null): TimeFilter | null {
	return TIME_FILTERS.includes(value as TimeFilter)
		? (value as TimeFilter)
		: null;
}

// The list is one timeline for the week; nothing is filtered by time
const WEEK: TimeFilter = "this-week";
const ignoreFilterChange = () => {};

function parseDistParam(value: string | null): DistanceRing {
	if (value === "5") return "within5";
	if (value === "10") return "within10";
	return null;
}

function FinderContent() {
	const { t, locale } = useTranslations();
	const searchParams = useSearchParams();
	// Links from when the list had time filters still land on their day
	const linkedFilter = useRef(
		parseFilterParam(searchParams?.get("filter") ?? null),
	);
	const [distanceFilter, setDistanceFilter] = useState<DistanceRing>(() =>
		parseDistParam(searchParams?.get("dist") ?? null),
	);
	const region = useRegion();

	// Reflect the distance in the URL so refreshes, shared links, and the
	// language switch keep the current view
	useEffect(() => {
		const params = new URLSearchParams(window.location.search);
		params.delete("filter");
		if (distanceFilter === "within5") params.set("dist", "5");
		else if (distanceFilter === "within10") params.set("dist", "10");
		else params.delete("dist");
		const query = params.toString();
		const next = `${window.location.pathname}${query ? `?${query}` : ""}`;
		if (next !== `${window.location.pathname}${window.location.search}`) {
			window.history.replaceState(null, "", next);
		}
	}, [distanceFilter]);

	// Keep <html lang> in sync with current locale
	useEffect(() => {
		document.documentElement.lang = locale;
	}, [locale]);

	const {
		coordinates,
		isLoading: geoLoading,
		error: geoError,
		permissionState,
		permissionChecked,
		autoLocating,
		source: locationSource,
		zipCode,
		requestPermission,
		clearLocation,
		setZipLocation,
	} = useGeolocation();

	const {
		locations,
		allLocations,
		groups,
		unknown,
		nextUp,
		counts,
		unfilteredCounts,
		now,
		isLoading: locationsLoading,
	} = useLocations({
		filter: WEEK,
		userCoordinates: coordinates,
		distanceRing: distanceFilter,
		region: region.id,
	});

	// A saved location is restored after mount, and the browser then says
	// whether location can be asked for. Wait for both, so the prompt
	// doesn't flash and "Use my location" doesn't show and then go.
	const locationReady = coordinates !== null || permissionChecked;
	// Which block that wait holds space for. Storage can't change under a
	// first render, so there is nothing to subscribe to.
	const willRestoreLocation = useSyncExternalStore(
		subscribeToNothing,
		hasSavedLocation,
		() => false,
	);

	// Wait for the location row too: it changes the height above the list
	useEffect(() => {
		if (locationsLoading || !locationReady || !linkedFilter.current) return;
		const group = groupForFilter(linkedFilter.current, groups);
		linkedFilter.current = null;
		if (group) scrollToGroup(group);
	}, [locationsLoading, locationReady, groups]);

	// The prompt and the row replace each other, which would drop keyboard
	// focus. After the visitor's own action, move it to what took their place.
	const whereRef = useRef<HTMLDivElement>(null);
	const moveFocus = useRef(false);
	const hasLocation = coordinates !== null;
	useEffect(() => {
		if (!moveFocus.current) return;
		moveFocus.current = false;
		whereRef.current?.querySelector<HTMLElement>("button, input")?.focus();
	}, [hasLocation]);
	const byVisitor =
		<Args extends unknown[]>(action: (...args: Args) => void) =>
		(...args: Args) => {
			moveFocus.current = true;
			action(...args);
		};

	const isDevRegion = region.id !== "san-diego";

	const locationPrompt = (
		<LocationPrompt
			permissionState={permissionState}
			isLoading={geoLoading}
			error={geoError}
			onRequestBrowserLocation={byVisitor(requestPermission)}
			onSetZipLocation={byVisitor(setZipLocation)}
		/>
	);

	return (
		<div className="min-h-screen bg-background">
			<a
				href="#main-content"
				className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-background focus:px-4 focus:py-2 focus:rounded-md focus:ring-2 focus:ring-primary focus:text-sm"
			>
				{t("skipToContent")}
			</a>
			{isDevRegion && (
				<div className="bg-primary text-primary-foreground text-center text-sm py-1 px-4 font-medium">
					Dev Preview: {region.name} ({locations.length} locations)
				</div>
			)}
			<Header />
			{/* Where: asked up front until set, then one row that scrolls away */}
			<div ref={whereRef}>
				{!locationReady ? (
					// Hold the space of what comes next, so the list doesn't jump
					willRestoreLocation ? (
						<div aria-hidden="true" className="h-13" />
					) : (
						<div className="invisible">{locationPrompt}</div>
					)
				) : coordinates || autoLocating ? (
					// Also while reading a location the browser already allowed: the
					// row shows that it is working, and is the height it will end at
					<div className="container mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-4 pt-2.5">
						<LocationInput
							coordinates={coordinates}
							source={locationSource}
							zipCode={zipCode}
							permissionState={permissionState}
							isLoading={geoLoading}
							error={geoError}
							onRequestBrowserLocation={requestPermission}
							onSetZipLocation={setZipLocation}
							onClearLocation={byVisitor(clearLocation)}
						/>
						{/* Hides itself when there's no distance data */}
						<DistanceSelect
							locations={allLocations}
							distanceFilter={distanceFilter}
							onDistanceChange={setDistanceFilter}
						/>
					</div>
				) : (
					locationPrompt
				)}
			</div>
			{/* When: days to jump to, pinned while browsing */}
			<div className="sticky top-0 z-40 bg-background">
				<DayJumpBar groups={groups} isLoading={locationsLoading} />
			</div>

			<main id="main-content">
				<LocationList
					groups={groups}
					unknown={unknown}
					nextUp={nextUp}
					allLocations={allLocations}
					filter={WEEK}
					distanceFilter={distanceFilter}
					counts={counts}
					unfilteredCounts={unfilteredCounts}
					now={now}
					isLoading={locationsLoading}
					onFilterChange={ignoreFilterChange}
					onClearDistance={() => setDistanceFilter(null)}
				/>
			</main>

			<Footer />
		</div>
	);
}

export default function FinderPage() {
	return (
		<Suspense fallback={<div className="min-h-screen bg-background" />}>
			<FinderContent />
		</Suspense>
	);
}
