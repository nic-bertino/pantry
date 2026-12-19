"use client";

import { type Ref, type RefObject, useEffect } from "react";
import { MapPinIcon } from "lucide-react";
import { useTranslations } from "@/lib/i18n/use-translations";
import type { DisplayLocation } from "@/lib/types/location";
import { cn } from "@/lib/utils";
import { BAR_HEIGHT } from "./day-jump-bar";
import { LocationDetails } from "./location-details";
import { MapBackdrop } from "./map-backdrop";

/** Space kept above the pane, below the pinned day bar, and under it */
const GAP = 16;
const PINNED_TOP = BAR_HEIGHT + GAP;
/** Short of this, the pane runs off the screen instead of closing up */
const MIN_HEIGHT = 180;

/**
 * Ends the pane at the bottom of the screen. It starts lower at the top of the
 * page than once pinned, and a fixed height would put Directions out of view.
 */
function useFitToScreen(ref: RefObject<HTMLElement | null>) {
	useEffect(() => {
		const fit = () => {
			const pane = ref.current;
			if (!pane) return;
			const top = Math.max(pane.getBoundingClientRect().top, PINNED_TOP);
			pane.style.setProperty(
				"--fit",
				`${Math.max(window.innerHeight - top - GAP, MIN_HEIGHT)}px`,
			);
		};

		fit();
		window.addEventListener("scroll", fit, { passive: true });
		window.addEventListener("resize", fit);
		// What sits above the pane changes height when a location is set
		const observer = new ResizeObserver(fit);
		observer.observe(document.body);
		return () => {
			window.removeEventListener("scroll", fit);
			window.removeEventListener("resize", fit);
			observer.disconnect();
		};
	}, [ref]);
}

interface LocationDetailPaneProps {
	ref: RefObject<HTMLElement | null>;
	className?: string;
	/** The place to show; null asks the visitor to choose one */
	location: DisplayLocation | null;
	now: Date;
	/** Why this place is showing, when the visitor didn't choose it */
	note?: string;
	titleRef?: Ref<HTMLHeadingElement>;
	/** Left out when the visitor has chosen nothing, so there is nothing to close */
	onClose?: () => void;
}

/** Details beside the list, which stays in use */
export function LocationDetailPane({
	ref,
	className,
	location,
	now,
	note,
	titleRef,
	onClose,
}: LocationDetailPaneProps) {
	const { t } = useTranslations();
	useFitToScreen(ref);

	return (
		<section
			ref={ref}
			// Clicking its text keeps focus here, so Escape still closes it
			tabIndex={-1}
			aria-labelledby={location ? "location-detail-title" : undefined}
			aria-label={location ? undefined : t("details")}
			style={{ top: PINNED_TOP }}
			className={cn(
				"sticky rounded-xl text-sm outline-none",
				className,
				location
					? "max-h-(--fit) overflow-y-auto overscroll-contain bg-card"
					: // Holds the pane's place without looking like a place: a map, no card
						"isolate flex h-[min(var(--fit,20rem),20rem)] flex-col items-center justify-center gap-3 overflow-hidden bg-muted p-8 text-center",
			)}
		>
			{location ? (
				// A new place starts at its top, not where the last was scrolled to
				<div key={location.id} className="bg-card">
					<LocationDetails
						location={location}
						now={now}
						note={note}
						titleRef={titleRef}
						titleId="location-detail-title"
						onClose={onClose}
					/>
				</div>
			) : (
				<>
					{/* Faded out behind the words, so no road runs through them */}
					<MapBackdrop className="absolute inset-0 -z-10 size-full [mask-image:radial-gradient(ellipse_at_center,rgb(0_0_0/0.15)_30%,black_75%)]" />
					<span className="flex size-10 items-center justify-center rounded-full bg-card text-brand-green shadow-sm">
						<MapPinIcon aria-hidden="true" className="size-5" />
					</span>
					<p className="max-w-64 text-balance text-muted-foreground">{t("choosePlace")}</p>
				</>
			)}
		</section>
	);
}
