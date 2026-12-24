"use client";

import { ChevronRightIcon } from "lucide-react";
import { memo } from "react";
import { locationHref } from "@/hooks/use-location-param";
import { describeSession, type SessionLabel } from "@/lib/format/session";
import { useTranslations } from "@/lib/i18n/use-translations";
import type { DisplayLocation } from "@/lib/types/location";
import { cn } from "@/lib/utils";
import { RequirementTags } from "./requirement-tag";
import { SessionStatus } from "./session-status";

const SERVICE_KEYS = {
	"Walk-up": "walkUp",
	"Drive-through": "driveThrough",
} as const;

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
	"divide-y divide-border overflow-hidden rounded-xl bg-card shadow-xs ring-1 ring-border/50";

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
	const serviceTags = location.tags ?? [];

	// A plain click opens the sheet here. With a modifier key, the browser
	// follows the link itself, into a new tab or window.
	const handleClick = (event: React.MouseEvent) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
			return;
		event.preventDefault();
		onClick?.();
	};

	// The name is the only link; its ::after stretches over the row, so the
	// whole surface opens the place without nesting block content in an <a>.
	// On mobile, a trailing chevron signals disclosure without web-style
	// underlined headings.
	return (
		<article
			className={cn(
				"group relative flex items-center gap-2.5 px-4 py-3.5 transition-colors has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset has-[a:focus-visible]:ring-ring",
				selected ? "bg-accent" : "hover:bg-muted/70 active:bg-muted",
			)}
		>
			<div className="min-w-0 flex-1">
				<div className="flex items-start justify-between gap-3">
					<h3 className="min-w-0 font-medium leading-snug text-foreground">
						<a
							href={locationHref(location.id)}
							onClick={handleClick}
							aria-current={selected ? "true" : undefined}
							className="outline-none after:absolute after:inset-0 md:group-hover:underline md:decoration-foreground/60 md:decoration-1 md:underline-offset-4"
						>
							{name}
						</a>
					</h3>
					{/* Its own column, so distances compare straight down the list */}
					{location.distance !== undefined && (
						<p className="mt-px shrink-0 text-sm font-medium leading-[1.375rem] tabular-nums text-foreground">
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
				{(serviceTags.length > 0 || location.eligibility) && (
					<div className="mt-2 flex flex-wrap gap-1.5">
						{serviceTags.map((tag) => (
							<span
								key={tag}
								className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground"
							>
								{t(SERVICE_KEYS[tag])}
							</span>
						))}
						{location.eligibility && (
							<RequirementTags eligibility={location.eligibility} />
						)}
					</div>
				)}
				{location.session?.change && (
					<p className="mt-1.5 text-xs font-medium text-caution-foreground">
						{t("scheduleChange")}
					</p>
				)}
			</div>
			<ChevronRightIcon
				aria-hidden="true"
				className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-active:translate-x-0.5 md:hidden"
			/>
		</article>
	);
});
