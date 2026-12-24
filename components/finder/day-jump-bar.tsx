"use client";

import { useEffect, useRef, useState } from "react";
import type { LocationGroup } from "@/hooks/use-locations";
import { approximateCount } from "@/lib/format/count";
import { formatDateInZone } from "@/lib/format/session";
import { useTranslations } from "@/lib/i18n/use-translations";
import type { TimeFilter } from "@/lib/types/location";
import { cn } from "@/lib/utils";

/** Height of the pinned bar (h-11 + 1px border at 17px root); the list's headings stick this far down */
export const BAR_HEIGHT = 48;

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
		return (
			groups.find((group) => group.kind === "day" && group.dayOffset === 1) ??
			null
		);
	}
	return null;
}

export function scrollToGroup(group: LocationGroup, { focus = false } = {}) {
	const section = document.getElementById(sectionId(group));
	if (!section) return;
	const reduceMotion = window.matchMedia(
		"(prefers-reduced-motion: reduce)",
	).matches;
	section.scrollIntoView({
		behavior: reduceMotion ? "auto" : "smooth",
		block: "start",
	});
	// Take the keyboard and a screen reader to the day as well, not only the view
	if (focus) section.focus({ preventScroll: true });
}

/** Width of the fade that hints more chips are scrolled out of view */
const FADE = "1.5rem";

/**
 * The day being read: the last one whose section has reached the bar.
 * A press holds its own day until the visitor scrolls, because the last days
 * can be too short to ever reach the bar.
 */
function useCurrentDay(
	groups: LocationGroup[],
	barRef: React.RefObject<HTMLElement | null>,
) {
	const [current, setCurrent] = useState<string | null>(null);
	const held = useRef(false);

	useEffect(() => {
		const update = () => {
			if (held.current) return;
			const barHeight = barRef.current?.offsetHeight || BAR_HEIGHT;
			const atEnd =
				window.scrollY > 0 &&
				window.innerHeight + window.scrollY >=
					document.documentElement.scrollHeight - 1;
			const reached = groups.filter((group) => {
				const top = document
					.getElementById(sectionId(group))
					?.getBoundingClientRect().top;
				return top !== undefined && top <= barHeight + 1;
			});
			setCurrent((atEnd ? groups.at(-1) : reached.at(-1))?.key ?? null);
		};
		const release = () => {
			held.current = false;
		};

		update();
		window.addEventListener("scroll", update, { passive: true });
		const byVisitor = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
		for (const type of byVisitor)
			window.addEventListener(type, release, { passive: true });
		return () => {
			window.removeEventListener("scroll", update);
			for (const type of byVisitor) window.removeEventListener(type, release);
		};
	}, [groups, barRef]);

	const hold = (key: string) => {
		held.current = true;
		setCurrent(key);
	};

	// Above the first section, the first day is still the one on screen
	const known = groups.some((group) => group.key === current);
	return { current: known ? current : (groups[0]?.key ?? null), hold };
}

/**
 * Pinned row of days. The list below is one timeline for the week; a day
 * scrolls to its section and hides nothing, and the underline follows along.
 */
export function DayJumpBar({
	groups,
	isLoading = false,
}: {
	groups: LocationGroup[];
	isLoading?: boolean;
}) {
	const { t, locale } = useTranslations();
	const barRef = useRef<HTMLElement>(null);
	const scrollerRef = useRef<HTMLDivElement>(null);
	const [overflow, setOverflow] = useState({ start: false, end: false });
	const { current, hold } = useCurrentDay(groups, barRef);

	// Keep the current day in view as the page scrolls. Only this row moves:
	// scrollIntoView would move the page as well.
	useEffect(() => {
		const el = scrollerRef.current;
		const day = el?.querySelector<HTMLElement>("[aria-current]");
		if (!el || !day) return;
		const targetLeft = day.offsetLeft - (el.clientWidth - day.offsetWidth) / 2;
		const reduceMotion = window.matchMedia?.(
			"(prefers-reduced-motion: reduce)",
		).matches;
		if (typeof el.scrollTo === "function") {
			el.scrollTo({
				left: targetLeft,
				behavior: reduceMotion ? "auto" : "smooth",
			});
		} else {
			el.scrollLeft = targetLeft;
		}
	}, [current]);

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
				<div className="h-11" />
			</div>
		) : null;
	}

	const maskImage = `linear-gradient(to right, ${overflow.start ? "transparent" : "black"}, black ${FADE}, black calc(100% - ${FADE}), ${overflow.end ? "transparent" : "black"})`;

	return (
		<nav
			ref={barRef}
			aria-label={locale === "es" ? "Ir a un día" : "Jump to a day"}
			className="border-b border-border"
		>
			<div className="container mx-auto flex max-w-6xl items-center px-2">
				<div
					ref={scrollerRef}
					className="scrollbar-hide relative flex min-w-0 flex-1 snap-x snap-proximity items-center overflow-x-auto"
					style={{ maskImage, WebkitMaskImage: maskImage }}
				>
					{groups.map((group) => {
						const isCurrent = group.key === current;
						return (
							<button
								key={group.key}
								type="button"
								aria-current={isCurrent ? "true" : undefined}
								onClick={() => {
									hold(group.key);
									scrollToGroup(group, { focus: true });
								}}
								className={cn(
									"relative inline-flex h-11 shrink-0 snap-center items-center gap-1.5 rounded-md px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
									isCurrent
										? "font-semibold text-brand-green after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-brand-green"
										: "font-medium text-muted-foreground hover:text-foreground",
								)}
							>
								{label(group)}
								<span className="text-xs font-normal tabular-nums">
									{approximateCount(group.locations.length)}
								</span>
							</button>
						);
					})}
				</div>
			</div>
		</nav>
	);
}
