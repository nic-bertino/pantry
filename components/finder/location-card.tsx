"use client";

import { memo } from "react";
import { locationHref } from "@/hooks/use-location-param";
import { describeSession, type SessionLabel } from "@/lib/format/session";
import { useTranslations } from "@/lib/i18n/use-translations";
import type { DisplayLocation } from "@/lib/types/location";
import { cn } from "@/lib/utils";
import { RequirementTags } from "./requirement-tag";
import { SessionStatus } from "./session-status";

interface LocationCardProps {
	location: DisplayLocation;
	now: Date;
	/**
	 * `compact` omits the day because the card sits under a day heading;
	 * `full` names it, for cards shown outside a grouped list.
	 */
	statusMode?: "compact" | "full";
	/** Card sits under an "Open now" heading, so the status can drop "Open" */
	underOpenHeading?: boolean;
	/** Its details are showing in the pane beside the list */
	selected?: boolean;
	onClick?: () => void;
}

/** Rows share one surface with a line between them, so the eye runs straight down */
export const ROWS_CLASS =
	"divide-y divide-border overflow-hidden rounded-xl bg-card";

export const LocationCard = memo(function LocationCard({
	location,
	now,
	statusMode = "compact",
	underOpenHeading = false,
	selected = false,
	onClick,
}: LocationCardProps) {
	const { t, tBilingual, locale } = useTranslations();

	const name = tBilingual(location.name);
	const label: SessionLabel = location.session
		? describeSession(location.session, now, location.timezone, {
				t,
				locale,
				mode: statusMode,
				underOpenHeading,
			})
		: { tone: "later", text: t("callForHours") };

	// A plain click opens the sheet here. With a modifier key, the browser
	// follows the link itself, into a new tab or window.
	const handleClick = (event: React.MouseEvent) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onClick?.();
	};

	// A phone has no hover and no pane, so there the underline is what says a
	// row opens. Beside the pane it shows on hover only: the pane, the selected
	// row and the pointer already say it.
	// The name is the only link; its ::after stretches over the row, so the
	// whole surface opens the place without nesting block content in an <a>.
	return (
		<article
			className={cn(
				"group relative px-4 py-3 transition-colors has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset has-[a:focus-visible]:ring-ring",
				selected ? "bg-accent" : "hover:bg-muted active:bg-muted",
			)}
		>
			<div className="flex items-start justify-between gap-3">
				<h3 className="min-w-0 font-medium leading-snug">
					<a
						href={locationHref(location.id)}
						onClick={handleClick}
						aria-current={selected ? "true" : undefined}
						className="underline decoration-foreground/30 decoration-1 underline-offset-4 outline-none transition-colors after:absolute after:inset-0 group-hover:decoration-foreground group-active:decoration-foreground md:decoration-transparent md:group-hover:decoration-foreground md:group-active:decoration-foreground"
					>
						{name}
					</a>
				</h3>
				{/* Its own column, so distances compare straight down the list */}
				{location.distance !== undefined && (
					<p className="mt-px shrink-0 text-sm leading-[1.375rem] tabular-nums">
						{t("milesAway", { miles: location.distance.toFixed(1) })}
					</p>
				)}
			</div>
			{/* When on the left, where on the right, in every row */}
			<div className="mt-0.5 flex items-start justify-between gap-3 text-sm">
				<p className="min-w-0">
					<SessionStatus label={label} />
				</p>
				<p className="shrink-0 text-muted-foreground">{location.city}</p>
			</div>
			{location.eligibility && (
				<p className="mt-1.5 flex flex-wrap gap-1">
					<RequirementTags eligibility={location.eligibility} />
				</p>
			)}
			{location.session?.change && (
				<p className="mt-1.5 text-xs font-medium text-caution-foreground">{t("scheduleChange")}</p>
			)}
		</article>
	);
});
