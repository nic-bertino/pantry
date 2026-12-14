"use client";

import { useState } from "react";
import { ArrowRightIcon, LoaderCircleIcon, NavigationIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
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
			className="container mx-auto max-w-3xl px-4 pt-4 pb-2"
		>
			<h2 id="location-prompt-title" className="text-base font-semibold">
				{t("closestFirst")}
			</h2>

			{/* One row on one baseline: the one-tap way, or a ZIP code */}
			<div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-3">
				{canUseBrowser && (
					<Button
						type="button"
						onClick={onRequestBrowserLocation}
						disabled={isLoading}
						className="h-10"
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
						<span className="pr-1 text-sm text-muted-foreground">{t("or")}</span>
					)}
					<label
						htmlFor="prompt-zip"
						className="whitespace-nowrap text-sm font-medium"
					>
						{t("zipCode")}
					</label>
					{/* The field and its submit are one control, so neither reads as a day chip */}
					<InputGroup className="h-10 w-28">
						<InputGroupInput
							id="prompt-zip"
							type="text"
							inputMode="numeric"
							pattern="[0-9]*"
							maxLength={5}
							autoComplete="postal-code"
							value={zipInput}
							onChange={(event) => {
								setZipInput(event.target.value);
								setZipError(null);
							}}
							aria-invalid={!!zipError}
							aria-describedby={zipError ? "prompt-zip-error" : undefined}
						/>
						<InputGroupAddon align="inline-end">
							<InputGroupButton
								type="submit"
								// One filled button at a time: this one, when it is the only way
								variant={canUseBrowser ? "secondary" : "default"}
								size="icon-sm"
								aria-label={t("zipSubmit")}
								className={
									canUseBrowser
										? "bg-primary/10 text-primary hover:bg-primary/20"
										: undefined
								}
							>
								<ArrowRightIcon aria-hidden="true" />
							</InputGroupButton>
						</InputGroupAddon>
					</InputGroup>
				</form>
			</div>

			{zipError && (
				<p id="prompt-zip-error" role="alert" className="mt-2 text-sm text-destructive">
					{zipError}
				</p>
			)}
			{error && !zipError && (
				<p role="alert" className="mt-2 text-sm text-destructive">
					{t(errorToTranslationKey(error))}
				</p>
			)}
			{permissionState === "denied" && !error && (
				<p className="mt-2 text-sm text-muted-foreground">
					{t("turnOnLocationAccess")}
				</p>
			)}
		</section>
	);
}
