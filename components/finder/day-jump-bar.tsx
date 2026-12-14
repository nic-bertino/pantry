"use client";

import { useEffect, useRef, useState } from "react";
import type { LocationGroup } from "@/hooks/use-locations";
import { approximateCount } from "@/lib/format/count";
import { formatDateInZone } from "@/lib/format/session";
import { useTranslations } from "@/lib/i18n/use-translations";
import type { TimeFilter } from "@/lib/types/location";
import { cn } from "@/lib/utils";

/** Shared pill style for every chip in the bars above the list */
export function chipClassName(isActive: boolean): string {
	return cn(
		"h-10 shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors",
		isActive
			? "border-primary bg-primary font-medium text-primary-foreground"
			: "border-border text-muted-foreground hover:text-foreground hover:bg-muted/50 active:bg-muted",
	);
}

/** Id of the list section a group renders into, the target of a jump */
export const sectionId = (group: LocationGroup) => `section-${group.key}`;

/**
 * The group an old `?filter=` link should land on, now that the list is one
 * timeline. Null means the top of the list, which is already where it opens.
 */
export function groupForFilter(
	filter: TimeFilter,
	groups: LocationGroup[],
): LocationGroup | null {
	// Today starts at the top: what is open now, then what opens later
	if (filter === "tomorrow") {
		return groups.find((group) => group.kind === "day" && group.dayOffset === 1) ?? null;
	}
	return null;
}

export function scrollToGroup(group: LocationGroup, { focus = false } = {}) {
	const section = document.getElementById(sectionId(group));
	if (!section) return;
	const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	section.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
	// Take the keyboard and a screen reader to the day as well, not only the view
	if (focus) section.focus({ preventScroll: true });
}

/** Width of the fade that hints more chips are scrolled out of view */
const FADE = "1.5rem";

/**
 * Pinned row of days. The list below is one timeline for the week; a chip
 * scrolls to its day and hides nothing.
 */
export function DayJumpBar({
	groups,
	isLoading = false,
}: {
	groups: LocationGroup[];
	isLoading?: boolean;
}) {
	const { t, locale } = useTranslations();
	const scrollerRef = useRef<HTMLDivElement>(null);
	const [overflow, setOverflow] = useState({ start: false, end: false });

	const label = (group: LocationGroup) => {
		if (group.kind === "open-now") return t("groupOpenNow");
		if (group.kind === "later-today") return t("groupLaterToday");
		if (group.dayOffset === 1) return t("groupTomorrow");
		const weekday = formatDateInZone(group.date, group.timezone, locale, {
			weekday: "short",
		});
		return weekday.charAt(0).toLocaleUpperCase(locale) + weekday.slice(1);
	};

	// Track whether chips are hidden off either edge
	// biome-ignore lint/correctness/useExhaustiveDependencies: groups change chip widths
	useEffect(() => {
		const el = scrollerRef.current;
		if (!el) return;

		// Return the previous object when nothing changed so scrolling doesn't re-render
		const update = () => {
			const start = el.scrollLeft > 1;
			const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
			setOverflow((prev) =>
				prev.start === start && prev.end === end ? prev : { start, end },
			);
		};

		update();
		el.addEventListener("scroll", update, { passive: true });
		const observer = new ResizeObserver(update);
		observer.observe(el);
		return () => {
			el.removeEventListener("scroll", update);
			observer.disconnect();
		};
	}, [groups, locale]);

	if (groups.length === 0) {
		// Hold the bar's space while the places load, so the list doesn't jump
		return isLoading ? (
			<div aria-hidden="true" className="border-b border-border">
				<div className="container mx-auto max-w-3xl px-4 py-2">
					<div className="h-10" />
				</div>
			</div>
		) : null;
	}

	const maskImage = `linear-gradient(to right, ${overflow.start ? "transparent" : "black"}, black ${FADE}, black calc(100% - ${FADE}), ${overflow.end ? "transparent" : "black"})`;

	return (
		<nav
			aria-label={locale === "es" ? "Ir a un día" : "Jump to a day"}
			className="border-b border-border"
		>
			<div className="container mx-auto flex max-w-3xl items-center px-4 py-2">
				<div
					ref={scrollerRef}
					className="scrollbar-hide relative flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
					style={{ maskImage, WebkitMaskImage: maskImage }}
				>
					{groups.map((group) => (
						<button
							key={group.key}
							type="button"
							onClick={() => scrollToGroup(group, { focus: true })}
							className={chipClassName(false)}
						>
							{label(group)}
							<span className="tabular-nums">
								{approximateCount(group.locations.length)}
							</span>
						</button>
					))}
				</div>
			</div>
		</nav>
	);
}
