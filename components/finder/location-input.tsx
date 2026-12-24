"use client";

import { Popover as PopoverPrimitive } from "@base-ui/react";
import {
	CheckIcon,
	ChevronDownIcon,
	LoaderCircleIcon,
	LocateOffIcon,
	MapPinIcon,
	NavigationIcon,
	XIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Drawer,
	DrawerClose,
	DrawerContent,
	DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useHasPane } from "@/hooks/use-has-pane";
import { trackClarityEvent } from "@/lib/analytics/clarity";
import {
	getCoordinatesForZip,
	hasCountyZipPrefix,
	isValidZipFormat,
} from "@/lib/geo/zip-lookup";
import { useTranslations } from "@/lib/i18n/use-translations";
import { cn } from "@/lib/utils";

interface Coordinates {
	lat: number;
	lng: number;
}

type FeedbackType = "idle" | "loading" | "success" | "error";

interface LocationInputProps {
	coordinates: Coordinates | null;
	source: "browser" | "zip" | null;
	zipCode: string | null;
	permissionState: "prompt" | "granted" | "denied" | "unavailable";
	isLoading: boolean;
	error: string | null;
	onRequestBrowserLocation: () => void;
	onSetZipLocation: (zip: string, coordinates: Coordinates) => void;
	onClearLocation: () => void;
}

/**
 * Check a typed ZIP and find its coordinates, or say which message to show.
 * Shared by the picker here and the first-visit prompt.
 */
export function lookUpZip(
	input: string,
):
	| { zip: string; coordinates: Coordinates }
	| { error: "invalidZip" | "zipNotFound" } {
	const zip = input.trim();
	if (!isValidZipFormat(zip)) return { error: "invalidZip" };

	const coordinates = getCoordinatesForZip(zip);
	if (!coordinates) {
		// Only county-prefix ZIPs can be gaps in our data; don't record
		// exact ZIPs from elsewhere
		trackClarityEvent("zip_not_found", {
			zip_not_found: hasCountyZipPrefix(zip) ? zip : "outside_area",
		});
		return { error: "zipNotFound" };
	}
	return { zip, coordinates };
}

/** Map English error strings from the hook to translation keys */
export function errorToTranslationKey(
	error: string,
): "locationDenied" | "locationUnavailable" | "locationTimedOut" | "geoError" {
	if (error.includes("denied")) return "locationDenied";
	if (error.includes("unavailable")) return "locationUnavailable";
	if (error.includes("timed out")) return "locationTimedOut";
	return "geoError";
}

const TRIGGER_CLASS =
	"-ml-2 inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-sm min-[380px]:text-base font-semibold text-foreground transition-colors hover:bg-muted active:bg-muted";

export function LocationInput({
	coordinates,
	source,
	zipCode,
	permissionState,
	isLoading,
	error,
	onRequestBrowserLocation,
	onSetZipLocation,
	onClearLocation,
}: LocationInputProps) {
	const { t } = useTranslations();
	const hasPane = useHasPane();
	const [open, setOpen] = useState(false);
	const [zipInput, setZipInput] = useState(zipCode ?? "");
	const [zipError, setZipError] = useState<string | null>(null);
	const [feedback, setFeedback] = useState<FeedbackType>("idle");
	const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	// Track loading → success/error transitions for browser geolocation
	useEffect(() => {
		if (feedback !== "loading") return;

		if (!isLoading && coordinates) {
			setFeedback("success");
		} else if (!isLoading && error) {
			setFeedback("error");
		}
	}, [feedback, isLoading, coordinates, error]);

	// Auto-close after success
	useEffect(() => {
		if (feedback !== "success") return;

		successTimerRef.current = setTimeout(() => {
			setOpen(false);
		}, 1500);

		return () => {
			if (successTimerRef.current) {
				clearTimeout(successTimerRef.current);
			}
		};
	}, [feedback]);

	// Reset feedback when picker reopens
	const handleOpenChange = (nextOpen: boolean) => {
		setOpen(nextOpen);
		if (nextOpen) {
			setFeedback("idle");
			setZipError(null);
			setZipInput(zipCode ?? "");
		}
	};

	// Determine trigger label
	const getTriggerLabel = () => {
		if (isLoading) return "...";
		if (coordinates) {
			if (source === "browser") return t("nearYou");
			if (source === "zip" && zipCode) return t("nearZip", { zip: zipCode });
		}
		return t("setLocation");
	};

	const handleBrowserLocation = () => {
		setFeedback("loading");
		onRequestBrowserLocation();
		// Do NOT close picker — stay open to show progress
	};

	const handleZipSubmit = () => {
		const result = lookUpZip(zipInput);
		if ("error" in result) {
			setZipError(t(result.error));
			return;
		}

		setZipError(null);
		onSetZipLocation(result.zip, result.coordinates);
		setFeedback("success");
	};

	const handleKeyDown = (e: React.KeyboardEvent) => {
		if (e.key === "Enter") {
			e.preventDefault();
			handleZipSubmit();
		}
	};

	const handleClear = () => {
		onClearLocation();
		setOpen(false);
	};

	const showBrowserOption = permissionState !== "denied";
	const hasLocation = !!coordinates;
	const canRetry = error && !error.includes("denied");

	const triggerContent = (
		<>
			{isLoading ? (
				<LoaderCircleIcon
					aria-hidden="true"
					className="h-4 w-4 shrink-0 animate-spin text-brand-green motion-reduce:animate-none"
				/>
			) : (
				<MapPinIcon
					aria-hidden="true"
					className="h-4 w-4 shrink-0 text-brand-green"
				/>
			)}
			<span>{getTriggerLabel()}</span>
			<ChevronDownIcon
				aria-hidden="true"
				className="h-4 w-4 shrink-0 text-muted-foreground"
			/>
		</>
	);

	const pickerBody = (
		<>
			{feedback !== "idle" && (
				<div
					key={feedback}
					role="status"
					aria-live="polite"
					className="animate-in fade-in-0 duration-150"
				>
					{feedback === "loading" && (
						<div className="flex flex-col items-center gap-2 py-5">
							<LoaderCircleIcon
								aria-hidden="true"
								className="h-5 w-5 animate-spin text-muted-foreground motion-reduce:animate-none"
							/>
							<p className="text-sm text-muted-foreground">
								{t("locatingYou")}
							</p>
						</div>
					)}

					{feedback === "success" && (
						<div className="flex flex-col items-center gap-2 py-5">
							<CheckIcon
								aria-hidden="true"
								className="h-5 w-5 text-brand-green"
							/>
							<p className="text-sm text-muted-foreground">
								{t("locationSet")}
							</p>
						</div>
					)}

					{feedback === "error" && (
						<div className="flex flex-col items-center gap-2.5 py-4 text-center">
							<XIcon aria-hidden="true" className="h-5 w-5 text-destructive" />
							<p className="text-sm text-destructive">
								{t(errorToTranslationKey(error ?? ""))}
							</p>
							{canRetry ? (
								<Button
									variant="outline"
									onClick={handleBrowserLocation}
									className="h-11 px-4 sm:h-9"
								>
									{t("retry")}
								</Button>
							) : (
								<p className="text-xs text-muted-foreground">
									{t("enableInSettings")}
								</p>
							)}
						</div>
					)}
				</div>
			)}

			{feedback === "idle" && (
				<div key="idle" className="animate-in fade-in-0 duration-150">
					{/* Browser location option */}
					{showBrowserOption && (
						<button
							type="button"
							onClick={handleBrowserLocation}
							disabled={isLoading}
							className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left outline-none transition-colors hover:bg-muted/60 active:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
						>
							<div
								className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10"
								aria-hidden="true"
							>
								<NavigationIcon className="h-4 w-4 text-primary" />
							</div>
							<div className="min-w-0">
								<div className="text-sm font-medium">{t("useMyLocation")}</div>
								<div className="text-xs text-muted-foreground">
									{t("useMyLocationDesc")}
								</div>
							</div>
						</button>
					)}

					{/* Explain why "Use my location" is missing */}
					{!showBrowserOption && (
						<div className="flex items-start gap-3 px-1 py-1">
							<div
								className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-muted"
								aria-hidden="true"
							>
								<LocateOffIcon className="h-4 w-4 text-muted-foreground" />
							</div>
							<div>
								<div className="text-sm font-medium">
									{t("locationBlocked")}
								</div>
								<div className="text-xs text-muted-foreground">
									{t("locationBlockedDesc")}
								</div>
							</div>
						</div>
					)}

					{/* Divider */}
					<div className="my-3 h-px bg-border/60" aria-hidden="true" />

					{/* ZIP code input */}
					<div className="space-y-2">
						<label htmlFor="zip-input" className="text-sm font-medium">
							{t("zipCode")}
						</label>
						<div className="flex gap-2">
							<Input
								id="zip-input"
								type="text"
								inputMode="numeric"
								pattern="[0-9]*"
								maxLength={5}
								autoComplete="postal-code"
								placeholder="92101"
								value={zipInput}
								onChange={(e) => {
									setZipInput(e.target.value);
									setZipError(null);
								}}
								onKeyDown={handleKeyDown}
								aria-invalid={!!zipError}
								aria-describedby={zipError ? "zip-error" : undefined}
								className="h-11 flex-1 text-base sm:h-10 sm:text-sm"
							/>
							<Button
								onClick={handleZipSubmit}
								className="h-11 shrink-0 px-4 sm:h-10"
							>
								{t("update")}
							</Button>
						</div>
						{zipError && (
							<p
								id="zip-error"
								role="alert"
								className="text-xs text-destructive"
							>
								{zipError}
							</p>
						)}
					</div>

					{/* Clear location */}
					{hasLocation && (
						<>
							<div className="my-3 h-px bg-border/60" aria-hidden="true" />
							<button
								type="button"
								onClick={handleClear}
								className="flex min-h-11 w-full items-center justify-center rounded-lg text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-muted/60 hover:text-foreground active:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
							>
								{t("clearLocation")}
							</button>
						</>
					)}
				</div>
			)}
		</>
	);

	// Desktop / tablet: anchored popover beside the trigger
	if (hasPane) {
		return (
			<PopoverPrimitive.Root open={open} onOpenChange={handleOpenChange}>
				<PopoverPrimitive.Trigger
					aria-label={isLoading ? t("locatingYou") : undefined}
					className={TRIGGER_CLASS}
				>
					{triggerContent}
				</PopoverPrimitive.Trigger>

				<PopoverPrimitive.Portal>
					<PopoverPrimitive.Positioner
						align="start"
						sideOffset={8}
						className="z-50"
					>
						<PopoverPrimitive.Popup
							className={cn(
								"z-50 w-76 rounded-2xl bg-popover p-4 shadow-2xl ring-1 ring-foreground/10",
								"data-open:animate-in data-closed:animate-out",
								"data-closed:fade-out-0 data-open:fade-in-0",
								"data-closed:zoom-out-95 data-open:zoom-in-95",
								"data-[side=bottom]:slide-in-from-top-2",
							)}
						>
							{pickerBody}
						</PopoverPrimitive.Popup>
					</PopoverPrimitive.Positioner>
				</PopoverPrimitive.Portal>
			</PopoverPrimitive.Root>
		);
	}

	// Mobile: native-feeling bottom sheet in the thumb zone
	return (
		<>
			<button
				type="button"
				onClick={() => handleOpenChange(true)}
				aria-label={isLoading ? t("locatingYou") : undefined}
				aria-expanded={open}
				aria-haspopup="dialog"
				className={TRIGGER_CLASS}
			>
				{triggerContent}
			</button>

			<Drawer open={open} onOpenChange={handleOpenChange}>
				<DrawerContent className="mx-auto max-w-xl">
					<div className="px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
						<div className="mb-3 flex items-center justify-between gap-2">
							<DrawerTitle className="text-base font-semibold">
								{t("changeLocation")}
							</DrawerTitle>
							<DrawerClose
								render={
									<Button
										variant="ghost"
										aria-label={t("close")}
										className="-mr-2 size-11 p-0"
									/>
								}
							>
								<XIcon aria-hidden="true" className="size-5" />
							</DrawerClose>
						</div>
						{pickerBody}
					</div>
				</DrawerContent>
			</Drawer>
		</>
	);
}
