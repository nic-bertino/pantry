"use client";

import {
	ArrowRightIcon,
	ChevronRightIcon,
	LoaderCircleIcon,
	NavigationIcon,
	TriangleAlertIcon,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@/components/ui/input-group";
import { useTranslations } from "@/lib/i18n/use-translations";
import { errorToTranslationKey, lookUpZip } from "./location-input";

interface LocationPromptProps {
	permissionState: "prompt" | "granted" | "denied" | "unavailable";
	isLoading: boolean;
	error: string | null;
	onRequestBrowserLocation: () => void;
	onSetZipLocation: (
		zip: string,
		coordinates: { lat: number; lng: number },
	) => void;
}

/**
 * Asks for a location up front, before one is set. Without it the list
 * can't put the closest places first, so this is the first thing to do.
 */
export function LocationPrompt({
	permissionState,
	isLoading,
	error,
	onRequestBrowserLocation,
	onSetZipLocation,
}: LocationPromptProps) {
	const { t } = useTranslations();
	const [zipInput, setZipInput] = useState("");
	const [zipError, setZipError] = useState<string | null>(null);

	const canUseBrowser =
		permissionState !== "denied" && permissionState !== "unavailable";

	const handleSubmit = (event: React.FormEvent) => {
		event.preventDefault();
		const result = lookUpZip(zipInput);
		if ("error" in result) {
			setZipError(t(result.error));
			return;
		}
		onSetZipLocation(result.zip, result.coordinates);
	};

	return (
		<section
			aria-labelledby="location-prompt-title"
			className="container mx-auto max-w-6xl px-4 pt-3 pb-1.5"
		>
			<h2 id="location-prompt-title" className="text-base font-semibold">
				{t("closestFirst")}
			</h2>

			{/* Full-width primary tap target on phones; one baseline on wider screens */}
			<div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
				{canUseBrowser && (
					<Button
						type="button"
						onClick={onRequestBrowserLocation}
						disabled={isLoading}
						className="h-11 w-full text-base sm:h-10 sm:w-auto sm:text-sm"
					>
						{isLoading ? (
							<LoaderCircleIcon
								aria-hidden="true"
								className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none"
							/>
						) : (
							<NavigationIcon aria-hidden="true" className="mr-2 h-4 w-4" />
						)}
						{isLoading ? t("locatingYou") : t("useMyLocation")}
					</Button>
				)}
				<form onSubmit={handleSubmit} className="flex items-center gap-2">
					{/* "or" stays with the ZIP field, so it wraps with it on a phone */}
					{canUseBrowser && (
						<span className="pr-0.5 text-sm text-muted-foreground">
							{t("or")}
						</span>
					)}
					<label
						htmlFor="prompt-zip"
						className="whitespace-nowrap text-sm font-medium"
					>
						{t("zipCode")}
					</label>
					{/* The field and its submit are one control, so neither reads as a day chip */}
					<InputGroup className="h-11 flex-1 bg-card sm:h-10 sm:w-32 sm:flex-none">
						<InputGroupInput
							id="prompt-zip"
							type="text"
							inputMode="numeric"
							pattern="[0-9]*"
							maxLength={5}
							placeholder="92101"
							autoComplete="postal-code"
							value={zipInput}
							onChange={(event) => {
								setZipInput(event.target.value);
								setZipError(null);
							}}
							aria-invalid={!!zipError}
							aria-describedby={zipError ? "prompt-zip-error" : undefined}
							className="text-base sm:text-sm"
						/>
						<InputGroupAddon align="inline-end" className="pr-0.5">
							<InputGroupButton
								type="submit"
								// One filled button at a time: this one, when it is the only way
								variant={canUseBrowser ? "secondary" : "default"}
								size="icon-sm"
								aria-label={t("zipSubmit")}
								className={
									canUseBrowser
										? "size-10 bg-primary/10 text-primary hover:bg-primary/20 sm:size-8"
										: "size-10 sm:size-8"
								}
							>
								<ArrowRightIcon aria-hidden="true" />
							</InputGroupButton>
						</InputGroupAddon>
					</InputGroup>
				</form>
			</div>

			{zipError && (
				<p
					id="prompt-zip-error"
					role="alert"
					className="mt-2 text-sm text-destructive"
				>
					{zipError}
				</p>
			)}
			{error && !zipError && (
				<p role="alert" className="mt-2 text-sm text-destructive">
					{t(errorToTranslationKey(error))}
				</p>
			)}
			{permissionState === "denied" && !error && (
				// The steps open over the page: they are for the few who want them, and
				// a ZIP code is quicker, so they take no room and move nothing
				<Dialog>
					<DialogTrigger className="mt-1 inline-flex items-center gap-1.5 rounded-sm py-2.5 text-sm font-medium text-caution-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
						<TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
						<span className="underline decoration-caution-foreground/40 underline-offset-4 hover:decoration-caution-foreground">
							{t("locationBlocked")}
						</span>
						<ChevronRightIcon aria-hidden="true" className="size-4" />
					</DialogTrigger>
					<DialogContent showCloseButton={false}>
						<DialogHeader>
							<DialogTitle>{t("turnOnLocation")}</DialogTitle>
						</DialogHeader>
						<ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
							<li>{t("locationStepSiteSettings")}</li>
							<li>{t("locationStepAllow")}</li>
							<li>{t("locationStepReload")}</li>
						</ol>
						<DialogFooter>
							<DialogClose
								render={<Button variant="outline" className="h-10" />}
							>
								{t("close")}
							</DialogClose>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			)}
		</section>
	);
}
