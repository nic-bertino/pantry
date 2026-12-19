"use client";

import { ChevronDownIcon } from "lucide-react";
import { type DistanceRing, RING_MILES } from "@/lib/geo/distance-ring";
import { useTranslations } from "@/lib/i18n/use-translations";
import type { DisplayLocation } from "@/lib/types/location";
import { cn } from "@/lib/utils";

const RINGS = Object.keys(RING_MILES) as Exclude<DistanceRing, null>[];

interface DistanceSelectProps {
	locations: DisplayLocation[];
	distanceFilter: DistanceRing;
	onDistanceChange: (ring: DistanceRing) => void;
}

/**
 * How far to look. A native select, so each phone opens its own picker.
 * Filled while it is hiding places, the one control here that does.
 */
export function DistanceSelect({
	locations,
	distanceFilter,
	onDistanceChange,
}: DistanceSelectProps) {
	const { t } = useTranslations();

	if (!locations.some((location) => location.distance !== undefined)) return null;

	const isActive = distanceFilter !== null;

	return (
		<div className="relative shrink-0">
			<select
				aria-label={t("distanceRings")}
				value={distanceFilter ?? ""}
				onChange={(event) =>
					onDistanceChange((event.target.value || null) as DistanceRing)
				}
				// 16px on phones: iOS zooms the page into anything smaller
				className={cn(
					"h-10 cursor-pointer appearance-none rounded-lg border pr-8 pl-3 text-base outline-none transition-colors [field-sizing:content] focus-visible:ring-2 focus-visible:ring-ring sm:text-sm",
					isActive
						? "border-primary bg-primary font-medium text-primary-foreground"
						: "border-border bg-card text-foreground hover:bg-muted",
				)}
			>
				<option value="">{t("anyDistance")}</option>
				{RINGS.map((ring) => (
					<option key={ring} value={ring}>
						{t("withinMiles", { miles: RING_MILES[ring] })}
					</option>
				))}
			</select>
			<ChevronDownIcon
				aria-hidden="true"
				className={cn(
					"pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2",
					isActive ? "text-primary-foreground" : "text-muted-foreground",
				)}
			/>
		</div>
	);
}
