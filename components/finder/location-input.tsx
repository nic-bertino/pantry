"use client";

import { useEffect, useRef, useState } from "react";
import {
	CheckIcon,
	ChevronDownIcon,
	LoaderCircleIcon,
	LocateOffIcon,
	MapPinIcon,
	NavigationIcon,
	XIcon,
} from "lucide-react";
import { Popover as PopoverPrimitive } from "@base-ui/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trackClarityEvent } from "@/lib/analytics/clarity";
import { useTranslations } from "@/lib/i18n/use-translations";
import {
	getCoordinatesForZip,
	hasCountyZipPrefix,
	isValidZipFormat,
} from "@/lib/geo/zip-lookup";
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
 * Shared by the popover here and the first-visit prompt.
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

	// Auto-close popover after success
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

	// Reset feedback when popover reopens
	const handleOpenChange = (nextOpen: boolean) => {
		setOpen(nextOpen);
		if (nextOpen) {
			setFeedback("idle");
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
		// Do NOT close popover — stay open to show progress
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

	return (
		<PopoverPrimitive.Root open={open} onOpenChange={handleOpenChange}>
			<PopoverPrimitive.Trigger
				aria-label={isLoading ? t("locatingYou") : undefined}
				// No outline: this says where you are, and the filter beside it has one
				className="-ml-2 inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-sm min-[360px]:text-base font-semibold text-foreground transition-colors hover:bg-muted active:bg-muted"
			>
				{isLoading ? (
					<LoaderCircleIcon
						aria-hidden="true"
						className="h-4 w-4 shrink-0 animate-spin text-brand-green motion-reduce:animate-none"
					/>
				) : (
					<MapPinIcon
						aria-hidden="true"
						// The smallest phones need the room for the distance beside it
						className="h-4 w-4 shrink-0 text-brand-green max-[359px]:hidden"
					/>
				)}
				{getTriggerLabel()}
				<ChevronDownIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
			</PopoverPrimitive.Trigger>

			<PopoverPrimitive.Portal>
				<PopoverPrimitive.Positioner align="start" sideOffset={8} className="z-50">
					<PopoverPrimitive.Popup
						className={cn(
							"z-50 w-72 rounded-2xl bg-popover p-4 shadow-2xl ring-1 ring-foreground/5",
							"data-open:animate-in data-closed:animate-out",
							"data-closed:fade-out-0 data-open:fade-in-0",
							"data-closed:zoom-out-95 data-open:zoom-in-95",
							"data-[side=bottom]:slide-in-from-top-2",
						)}
					>
						{feedback !== "idle" && (
							<div
								key={feedback}
								role="status"
								aria-live="polite"
								className="animate-in fade-in-0 duration-150"
							>
								{feedback === "loading" && (
									<div className="flex flex-col items-center gap-2 py-4">
										<LoaderCircleIcon aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none text-muted-foreground" />
										<p className="text-sm text-muted-foreground">
											{t("locatingYou")}
										</p>
									</div>
								)}

								{feedback === "success" && (
									<div className="flex flex-col items-center gap-2 py-4">
										<CheckIcon aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
										<p className="text-sm text-muted-foreground">
											{t("locationSet")}
										</p>
									</div>
								)}

								{feedback === "error" && (
									<div className="flex flex-col items-center gap-2 py-4">
										<XIcon aria-hidden="true" className="h-5 w-5 text-destructive" />
										<p className="text-sm text-destructive">
											{t(errorToTranslationKey(error ?? ""))}
										</p>
										{canRetry ? (
											<Button
												size="sm"
												variant="outline"
												onClick={handleBrowserLocation}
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
							<div
								key="idle"
								className="animate-in fade-in-0 duration-150"
							>
								{/* Browser location option */}
								{showBrowserOption && (
									<button
										type="button"
										onClick={handleBrowserLocation}
										disabled={isLoading}
										className="w-full flex items-start gap-3 p-2 -m-2 mb-3 rounded-xl hover:bg-muted/50 transition-colors text-left"
									>
										<div className="mt-0.5 p-1.5 rounded-full bg-primary/10" aria-hidden="true">
											<NavigationIcon className="h-4 w-4 text-primary" />
										</div>
										<div>
											<div className="font-medium text-sm">
												{t("useMyLocation")}
											</div>
											<div className="text-xs text-muted-foreground">
												{t("useMyLocationDesc")}
											</div>
										</div>
									</button>
								)}

								{/* Explain why "Use my location" is missing */}
								{!showBrowserOption && (
									<div className="mb-3 flex items-start gap-3">
										<div className="mt-0.5 p-1.5 rounded-full bg-muted" aria-hidden="true">
											<LocateOffIcon className="h-4 w-4 text-muted-foreground" />
										</div>
										<div>
											<div className="font-medium text-sm">
												{t("locationBlocked")}
											</div>
											<div className="text-xs text-muted-foreground">
												{t("locationBlockedDesc")}
											</div>
										</div>
									</div>
								)}

								{/* Divider */}
								<div className="h-px bg-border/50 my-3" aria-hidden="true" />

								{/* ZIP code input */}
								<div className="space-y-2">
									<label
										htmlFor="zip-input"
										className="text-sm font-medium"
									>
										{t("zipCode")}
									</label>
									<div className="flex gap-2">
										<Input
											id="zip-input"
											type="text"
											inputMode="numeric"
											pattern="[0-9]*"
											maxLength={5}
											placeholder="92101"
											value={zipInput}
											onChange={(e) => {
												setZipInput(e.target.value);
												setZipError(null);
											}}
											onKeyDown={handleKeyDown}
											aria-invalid={!!zipError}
											aria-describedby={zipError ? "zip-error" : undefined}
											className="flex-1"
										/>
										<Button
											size="sm"
											onClick={handleZipSubmit}
											className="shrink-0"
										>
											{t("update")}
										</Button>
									</div>
									{zipError && (
										<p id="zip-error" role="alert" className="text-xs text-destructive">{zipError}</p>
									)}
								</div>

								{/* Clear location */}
								{hasLocation && (
									<>
										<div className="h-px bg-border/50 my-3" aria-hidden="true" />
										<button
											type="button"
											onClick={handleClear}
											className="w-full text-center text-sm text-muted-foreground hover:text-foreground transition-colors"
										>
											{t("clearLocation")}
										</button>
									</>
								)}
							</div>
						)}
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
