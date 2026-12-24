"use client";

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
 * How far to look. One-tap segmented pills so mobile visitors don't have to
 * open an OS picker wheel for three choices.
 */
export function DistanceSelect({
	locations,
	distanceFilter,
	onDistanceChange,
}: DistanceSelectProps) {
	const { t } = useTranslations();

	if (!locations.some((location) => location.distance !== undefined))
		return null;

	const options: {
		value: DistanceRing;
		label: string;
		ariaLabel: string;
	}[] = [
		{
			value: null,
			label: t("distanceAnyShort"),
			ariaLabel: t("anyDistance"),
		},
		...RINGS.map((ring) => ({
			value: ring,
			label: t("distanceMilesShort", { miles: RING_MILES[ring] }),
			ariaLabel: t("withinMiles", { miles: RING_MILES[ring] }),
		})),
	];

	return (
		<fieldset
			aria-label={t("distanceRings")}
			className="inline-flex shrink-0 items-center rounded-xl border-0 bg-muted p-0.5 ring-1 ring-border/70"
		>
			{options.map((option) => {
				const selected = distanceFilter === option.value;
				return (
					<button
						key={option.value ?? "any"}
						type="button"
						aria-pressed={selected}
						aria-label={option.ariaLabel}
						onClick={() => onDistanceChange(option.value)}
						className={cn(
							"inline-flex min-h-10 items-center justify-center rounded-[10px] px-2.5 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 sm:px-3 sm:text-sm",
							selected
								? "bg-primary text-primary-foreground shadow-xs"
								: "text-muted-foreground hover:text-foreground active:bg-background/60",
						)}
					>
						{option.label}
					</button>
				);
			})}
		</fieldset>
	);
}
