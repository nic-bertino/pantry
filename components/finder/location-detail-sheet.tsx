"use client";

import { Fragment, useEffect, useState } from "react";
import { GlobeIcon, InfoIcon, MapPinIcon, PhoneIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";
import { parseHoursText } from "@/lib/format/hours";
import { describeSession, type SessionLabel } from "@/lib/format/session";
import { useTranslations } from "@/lib/i18n/use-translations";
import { getNextSession, getTimeInTimezone } from "@/lib/schedule/calculator";
import type { DisplayLocation } from "@/lib/types/location";
import { cn } from "@/lib/utils";
import { SessionStatus } from "./session-status";

/** Equal-width action, an icon over one short label, so three fit across a phone */
const ACTION_CLASS = "h-14 min-w-0 flex-1 shrink flex-col gap-0.5 px-1";

/** Whole miles are enough to weigh a trip; under a mile, keep one decimal */
function roundedMiles(distance: number): string {
	return distance < 1 ? distance.toFixed(1) : String(Math.round(distance));
}

/** A web address as people say it: no scheme, no www, no trailing slash */
function displayUrl(url: string): string {
	return url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

function useIsMobile(breakpoint = 640) {
	const [isMobile, setIsMobile] = useState(true);

	useEffect(() => {
		const mql = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
		setIsMobile(mql.matches);
		const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
		mql.addEventListener("change", handler);
		return () => mql.removeEventListener("change", handler);
	}, [breakpoint]);

	return isMobile;
}

interface LocationDetailSheetProps {
	location: DisplayLocation | null;
	now: Date;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export function LocationDetailSheet({
	location,
	now,
	open,
	onOpenChange,
}: LocationDetailSheetProps) {
	const { t, tBilingual, locale } = useTranslations();
	const isMobile = useIsMobile();

	if (!location) return null;

	const name = tBilingual(location.name);
	const description = tBilingual(location.description).trim();
	const eligibility = tBilingual(location.eligibility);
	const scheduleText = tBilingual(location.rawScheduleText);
	const hoursRows = parseHoursText(scheduleText, locale);
	const today = getTimeInTimezone(now, location.timezone).dayOfWeek;

	// The real next session, independent of which filter the list was showing
	const session = getNextSession(location.schedule, now, location.timezone, {
		fromDay: 0,
		toDay: 7,
	});
	const statusLabel: SessionLabel = session
		? describeSession(session, now, location.timezone, { t, locale, mode: "full" })
		: {
				tone: "later",
				text:
					location.schedule.type === "unknown"
						? t("callForHours")
						: t("statusClosed"),
			};
	const status = <SessionStatus label={statusLabel} className="text-sm" />;

	const fullAddress = `${location.address}, ${location.city}, ${location.state} ${location.postcode}`;
	const mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(fullAddress)}`;
	const distance =
		location.distance !== undefined
			? t("milesAway", { miles: roundedMiles(location.distance) })
			: null;
	const phoneUrl = location.phone
		? `tel:${location.phone.replace(/[^0-9+]/g, "")}`
		: null;

	const detailBody = (
		<div className="space-y-5">
			{/* One row of actions. The facts behind them are spelled out under Details */}
			<div className="flex gap-2">
				<Button asChild className={ACTION_CLASS}>
					<a
						href={mapsUrl}
						target="_blank"
						rel="noopener noreferrer"
						// The distance stands in for the label, so name the action too
						aria-label={distance ? `${t("directions")}, ${distance}` : undefined}
					>
						<MapPinIcon aria-hidden="true" className="h-4 w-4" />
						<span>{distance ?? t("directions")}</span>
					</a>
				</Button>
				{phoneUrl && (
					<Button variant="outline" asChild className={ACTION_CLASS}>
						<a href={phoneUrl}>
							<PhoneIcon aria-hidden="true" className="h-4 w-4" />
							<span>{t("call")}</span>
						</a>
					</Button>
				)}
				{location.website && (
					<Button variant="outline" asChild className={ACTION_CLASS}>
						<a href={location.website} target="_blank" rel="noopener noreferrer">
							<GlobeIcon aria-hidden="true" className="h-4 w-4" />
							<span>{t("website")}</span>
						</a>
					</Button>
				)}
			</div>

			{/* Eligibility */}
			{eligibility && (
				<section className="flex gap-3 rounded-lg bg-caution/15 p-3 text-caution-foreground">
					<InfoIcon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
					<div>
						<h3 className="font-semibold">{t("beforeYouGo")}</h3>
						<p className="mt-0.5">{eligibility}</p>
					</div>
				</section>
			)}

			{/* Hours */}
			{scheduleText && (
				<section>
					<h3 className="mb-1.5 font-semibold text-foreground">{t("hours")}</h3>
					{hoursRows ? (
						<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-muted-foreground">
							{hoursRows.map((row) => {
								const isToday = row.days.includes(today);
								return (
									<Fragment key={row.label}>
										<dt className={cn(isToday && "font-medium text-foreground")}>
											{row.label}
										</dt>
										<dd className={cn("flex flex-wrap items-baseline gap-x-2", isToday && "font-medium text-foreground")}>
											{row.hours}
											{isToday && (
												<span className="rounded-full bg-primary/10 px-1.5 text-xs font-medium text-brand-green">
													{t("today")}
												</span>
											)}
										</dd>
									</Fragment>
								);
							})}
						</dl>
					) : (
						<p className="text-muted-foreground">{scheduleText}</p>
					)}
				</section>
			)}

			{/* The place's own note. Some give one line per day, so keep the line breaks */}
			{description && (
				<section>
					<h3 className="mb-1.5 font-semibold text-foreground">{t("goodToKnow")}</h3>
					<p className="whitespace-pre-line text-foreground">{description}</p>
				</section>
			)}

			{/* Details: the plain facts, to read, copy or say aloud */}
			<section>
				<h3 className="mb-1.5 font-semibold text-foreground">{t("details")}</h3>
				<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-muted-foreground">
					<dt>{t("address")}</dt>
					<dd className="text-foreground">{fullAddress}</dd>
					{location.phone && (
						<>
							<dt>{t("phone")}</dt>
							<dd className="text-foreground tabular-nums">{location.phone}</dd>
						</>
					)}
					{location.website && (
						<>
							<dt>{t("website")}</dt>
							<dd className="break-words text-foreground [overflow-wrap:anywhere]">
								{displayUrl(location.website)}
							</dd>
						</>
					)}
				</dl>
			</section>
		</div>
	);

	return (
		<>
			{/* Mobile: swipeable drawer */}
			<Drawer open={open && isMobile} onOpenChange={onOpenChange}>
				<DrawerContent>
					<DrawerHeader className="text-left">
						<DrawerTitle className="text-xl font-semibold leading-tight pr-8">
							{name}
						</DrawerTitle>
						<DrawerDescription>{status}</DrawerDescription>
					</DrawerHeader>
					<div className="px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
						{detailBody}
					</div>
				</DrawerContent>
			</Drawer>

			{/* Desktop: centered dialog */}
			<Dialog open={open && !isMobile} onOpenChange={onOpenChange}>
				<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
					<DialogHeader>
						<DialogTitle className="text-xl font-semibold leading-tight pr-8">
							{name}
						</DialogTitle>
						<DialogDescription>{status}</DialogDescription>
					</DialogHeader>
					{detailBody}
				</DialogContent>
			</Dialog>
		</>
	);
}
