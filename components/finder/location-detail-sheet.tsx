"use client";

import { Fragment, useEffect, useState } from "react";
import { CalendarClockIcon, GlobeIcon, InfoIcon, MapPinIcon, PhoneIcon } from "lucide-react";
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
import {
	changeToday,
	getNextSession,
	getTimeInTimezone,
	isNoteCurrent,
} from "@/lib/schedule/calculator";
import type { DisplayLocation } from "@/lib/types/location";
import { cn } from "@/lib/utils";
import { SessionStatus } from "./session-status";

/** Equal-width action, an icon over one short label, so three fit across a phone */
const ACTION_CLASS = "h-14 min-w-0 flex-1 shrink flex-col gap-0.5 px-1";

/** A fact that can be acted on: reads as text, with room around it for a thumb */
const FACT_LINK_CLASS =
	"py-1 underline underline-offset-2 transition-colors hover:text-brand-green";

/** Whole miles are enough to weigh a trip; under a mile, keep one decimal */
function roundedMiles(distance: number): string {
	return distance < 1 ? distance.toFixed(1) : String(Math.round(distance));
}

/** A web address as people say it: no scheme, no www, no trailing slash */
function displayUrl(url: string): string {
	return url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

/**
 * A number to dial. Some places list an extension after the number
 * ("619-226-7625 2"); a comma makes the phone pause, then dial it.
 */
function telUrl(phone: string): string {
	const digits = (text: string) => text.replace(/[^0-9+]/g, "");
	const extension = phone.match(/^(.*\d{3}\D?\d{4})\s+(\d+)$/);
	return extension
		? `tel:${digits(extension[1])},${extension[2]}`
		: `tel:${digits(phone)}`;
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
	const closures = isNoteCurrent(location.schedule, now, location.timezone)
		? tBilingual(location.closures)
		: "";
	// The usual hours don't apply on a day the closure note changes, so don't point at them
	const today = changeToday(location.schedule, now, location.timezone)
		? null
		: getTimeInTimezone(now, location.timezone).dayOfWeek;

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
	const phoneUrl = location.phone ? telUrl(location.phone) : null;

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

			{/* Dates that break the usual hours. First, because it can save the trip */}
			{closures && (
				<section className="flex gap-3 rounded-lg bg-caution/15 p-3 text-caution-foreground">
					<CalendarClockIcon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
					<div>
						<h3 className="font-semibold">{t("scheduleChange")}</h3>
						<p className="mt-0.5">{closures}</p>
					</div>
				</section>
			)}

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
								const isToday = today !== null && row.days.includes(today);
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

			{/* Details: the facts in full. People reach for these, so each one is a link too */}
			<section>
				<h3 className="mb-1.5 font-semibold text-foreground">{t("details")}</h3>
				<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-muted-foreground">
					<dt>{t("address")}</dt>
					<dd className="text-foreground">
						<a
							href={mapsUrl}
							target="_blank"
							rel="noopener noreferrer"
							className={FACT_LINK_CLASS}
						>
							{fullAddress}
						</a>
					</dd>
					{phoneUrl && (
						<>
							<dt>{t("phone")}</dt>
							<dd className="text-foreground tabular-nums">
								<a href={phoneUrl} className={FACT_LINK_CLASS}>
									{location.phone}
								</a>
							</dd>
						</>
					)}
					{location.website && (
						<>
							<dt>{t("website")}</dt>
							<dd className="break-words text-foreground [overflow-wrap:anywhere]">
								<a
									href={location.website}
									target="_blank"
									rel="noopener noreferrer"
									className={FACT_LINK_CLASS}
								>
									{displayUrl(location.website)}
								</a>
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
