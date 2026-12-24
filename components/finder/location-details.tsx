"use client";

import {
	CalendarClockIcon,
	CheckIcon,
	ClipboardCheckIcon,
	MapPinIcon,
	PhoneIcon,
	Share2Icon,
	XIcon,
} from "lucide-react";
import {
	type ElementType,
	Fragment,
	type Ref,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { Button } from "@/components/ui/button";
import { locationHref } from "@/hooks/use-location-param";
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

const ACTION_CLASS = "h-11 min-w-0 shrink text-base";

/**
 * A fact that can be acted on. Sized to a 44px touch target so it is easy
 * to tap on phones without hitting neighboring rows.
 */
const FACT_LINK_CLASS =
	"inline-flex min-h-11 items-center py-2 underline underline-offset-2 transition-colors hover:text-brand-green";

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

const subscribeToNothing = () => () => {};

/** Whether the current device runs iOS / iPadOS */
export function isAppleMobile(): boolean {
	if (typeof navigator === "undefined") return false;
	const ua = navigator.userAgent;
	return (
		/iPhone|iPad|iPod/i.test(ua) ||
		(/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
	);
}

/**
 * Direct turn-by-turn directions URL: Apple Maps on iOS, Google Maps universal
 * directions link on Android and desktop.
 */
export function buildDirectionsUrl(
	fullAddress: string,
	appleMaps: boolean,
): string {
	const encoded = encodeURIComponent(fullAddress);
	return appleMaps
		? `https://maps.apple.com/?daddr=${encoded}`
		: `https://www.google.com/maps/dir/?api=1&destination=${encoded}`;
}

const SERVICE_KEYS = {
	"Walk-up": "walkUp",
	"Drive-through": "driveThrough",
} as const;

interface LocationDetailsProps {
	location: DisplayLocation;
	now: Date;
	/** Why this place is showing, when the visitor didn't choose it */
	note?: string;
	/** Focused when the details open, so a screen reader starts at the name */
	titleRef?: Ref<HTMLHeadingElement>;
	titleId?: string;
	/** What the name and status render as: a sheet names itself with its own parts */
	Title?: ElementType;
	Description?: ElementType;
	/** Optional primitive close wrapper (e.g. DrawerClose) when rendered in a sheet */
	Close?: ElementType;
	/** Left out when there is nothing to close */
	onClose?: () => void;
}

/**
 * One place in full, the same in the phone's sheet and the pane beside the
 * list. Fills a scrolling box: the name stays at its top and the actions at
 * its bottom, so Directions is in reach however long the rest is.
 */
export function LocationDetails({
	location,
	now,
	note,
	titleRef,
	titleId,
	Title = "h2",
	Description = "div",
	Close,
	onClose,
}: LocationDetailsProps) {
	const { t, tBilingual, locale } = useTranslations();
	const appleMaps = useSyncExternalStore(
		subscribeToNothing,
		isAppleMobile,
		() => false,
	);
	const [copied, setCopied] = useState(false);
	const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
		};
	}, []);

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
		? describeSession(session, now, location.timezone, {
				t,
				locale,
				mode: "full",
			})
		: {
				tone: "later",
				text:
					location.schedule.type === "unknown"
						? t("callForHours")
						: t("statusClosed"),
			};
	const services = location.tags.map((tag) => t(SERVICE_KEYS[tag])).join(", ");

	const fullAddress = `${location.address}, ${location.city}, ${location.state} ${location.postcode}`;
	const mapsUrl = buildDirectionsUrl(fullAddress, appleMaps);
	const phoneUrl = location.phone ? telUrl(location.phone) : null;

	const handleShare = async () => {
		const shareUrl = `${window.location.origin}${window.location.pathname}${locationHref(location.id)}`;
		if (typeof navigator.share === "function") {
			try {
				await navigator.share({
					title: name,
					text: `${name} — ${fullAddress}`,
					url: shareUrl,
				});
				return;
			} catch (err) {
				if (err instanceof Error && err.name === "AbortError") return;
			}
		}
		try {
			await navigator.clipboard?.writeText(shareUrl);
			setCopied(true);
			if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
			copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
		} catch {
			// Clipboard unavailable
		}
	};

	const closeButton = onClose ? (
		Close ? (
			<Close
				render={
					<Button
						variant="ghost"
						aria-label={t("close")}
						className="-mt-2 size-11 p-0"
					/>
				}
			>
				<XIcon aria-hidden="true" className="size-5" />
			</Close>
		) : (
			<Button
				variant="ghost"
				onClick={onClose}
				aria-label={t("close")}
				className="-mt-2 size-11 p-0"
			>
				<XIcon aria-hidden="true" className="size-5" />
			</Button>
		)
	) : null;

	return (
		<>
			{/* On a short screen, such as a phone on its side, only the actions stay */}
			<header className="sticky top-0 z-10 flex items-start gap-1 bg-inherit pt-4 pr-3 pb-3 pl-5 [@media(max-height:500px)]:static">
				<div className="min-w-0 flex-1 pr-1">
					<Title
						ref={titleRef}
						id={titleId}
						tabIndex={-1}
						className="text-balance text-xl font-semibold leading-tight text-foreground outline-none"
					>
						{name}
					</Title>
					<Description className="mt-1 text-sm text-muted-foreground">
						<SessionStatus label={statusLabel} />
					</Description>
					{/* How visitors are served, on a line of its own under when */}
					{services && (
						<p className="mt-0.5 text-sm text-muted-foreground">{services}</p>
					)}
					{note && <p className="mt-1 text-sm text-muted-foreground">{note}</p>}
				</div>
				<div className="flex shrink-0 items-center">
					<Button
						variant="ghost"
						onClick={handleShare}
						aria-label={copied ? t("linkCopied") : t("share")}
						className="-mt-2 size-11 p-0"
					>
						{copied ? (
							<CheckIcon
								aria-hidden="true"
								className="size-5 text-brand-green"
							/>
						) : (
							<Share2Icon aria-hidden="true" className="size-5" />
						)}
					</Button>
					{closeButton}
				</div>
				<span className="sr-only" role="status" aria-live="polite">
					{copied ? t("linkCopied") : ""}
				</span>
			</header>

			<div className="space-y-5 px-5 pb-5">
				{/* What the place asks of visitors. First and marked, because it can rule
				    someone out whatever the day; the list marks it in the same color. */}
				{eligibility && (
					<section>
						<h3 className="mb-1.5 flex items-center gap-1.5 font-semibold text-caution-foreground">
							<ClipboardCheckIcon
								aria-hidden="true"
								className="size-4 shrink-0"
							/>
							{t("beforeYouGo")}
						</h3>
						<p className="text-foreground">{eligibility}</p>
					</section>
				)}

				{/* Hours */}
				{(scheduleText || closures) && (
					<section>
						<h3 className="mb-1.5 font-semibold text-foreground">
							{t("hours")}
						</h3>
						{/* Dates that break the usual hours, mostly holidays. They belong with
						    the hours they change, and come before them. */}
						{closures && (
							// The words start at the left edge, like the rows under them
							<div className="mb-2 text-caution-foreground">
								<p className="flex items-center gap-1.5 font-semibold">
									<CalendarClockIcon
										aria-hidden="true"
										className="size-4 shrink-0"
									/>
									{t("scheduleChange")}
								</p>
								<p>{closures}</p>
							</div>
						)}
						{hoursRows ? (
							<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-muted-foreground">
								{hoursRows.map((row) => {
									const isToday = today !== null && row.days.includes(today);
									return (
										<Fragment key={row.label}>
											<dt
												className={cn(isToday && "font-medium text-foreground")}
											>
												{row.label}
											</dt>
											<dd
												className={cn(
													"flex flex-wrap items-baseline gap-x-2",
													isToday && "font-medium text-foreground",
												)}
											>
												{row.hours}
												{isToday && (
													<span className="text-xs font-normal text-muted-foreground">
														{t("today")}
													</span>
												)}
											</dd>
										</Fragment>
									);
								})}
							</dl>
						) : (
							scheduleText && (
								<p className="text-muted-foreground">{scheduleText}</p>
							)
						)}
					</section>
				)}

				{/* The place's own note. Some give one line per day, so keep the line breaks */}
				{description && (
					<section>
						<h3 className="mb-1.5 font-semibold text-foreground">
							{t("goodToKnow")}
						</h3>
						<p className="whitespace-pre-line text-foreground">{description}</p>
					</section>
				)}

				{/* The facts in full. People reach for these, so each one is a link too */}
				{/* No heading: each row already says what it is */}
				<section aria-label={t("details")}>
					<dl className="grid grid-cols-[auto_1fr] gap-x-4 text-muted-foreground">
						<dt className="flex min-h-11 items-center">{t("address")}</dt>
						<dd className="text-foreground">
							<a
								href={mapsUrl}
								target="_blank"
								rel="noopener noreferrer"
								className={FACT_LINK_CLASS}
							>
								{fullAddress}
							</a>
							{location.distance !== undefined && (
								<p className="-mt-1.5 pb-2 text-muted-foreground">
									{t("aboutMilesAway", { miles: location.distance.toFixed(1) })}
								</p>
							)}
						</dd>
						{phoneUrl && (
							<>
								<dt className="flex min-h-11 items-center">{t("phone")}</dt>
								<dd className="text-foreground tabular-nums">
									<a href={phoneUrl} className={FACT_LINK_CLASS}>
										{location.phone}
									</a>
								</dd>
							</>
						)}
						{location.website && (
							<>
								<dt className="flex min-h-11 items-center">{t("website")}</dt>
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

			{/* Going there is the main thing to do, so it is the wider of the two */}
			<div className="sticky bottom-0 z-10 flex gap-2 border-t border-border bg-inherit px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
				<Button asChild className={cn(ACTION_CLASS, "flex-2")}>
					<a href={mapsUrl} target="_blank" rel="noopener noreferrer">
						<MapPinIcon aria-hidden="true" />
						<span>{t("directions")}</span>
					</a>
				</Button>
				{phoneUrl && (
					<Button
						variant="outline"
						asChild
						className={cn(ACTION_CLASS, "flex-1")}
					>
						<a href={phoneUrl}>
							<PhoneIcon aria-hidden="true" />
							<span>{t("call")}</span>
						</a>
					</Button>
				)}
			</div>
		</>
	);
}
