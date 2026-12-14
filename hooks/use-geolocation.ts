"use client";

import { useCallback, useEffect, useState } from "react";
import { getCoordinatesForZip } from "@/lib/geo/zip-lookup";

// Dev: set to true to use test coordinates (downtown San Diego)
const USE_TEST_COORDS = false;
const TEST_COORDS = { lat: 32.7157, lng: -117.1611 };

interface Coordinates {
	lat: number;
	lng: number;
}

const ZIP_STORAGE_KEY = "pantry-zip-location";

function loadSavedZipLocation(): {
	zip: string;
	coordinates: Coordinates;
} | null {
	try {
		const raw = window.localStorage.getItem(ZIP_STORAGE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw);
		if (
			typeof parsed?.zip === "string" &&
			typeof parsed?.lat === "number" &&
			typeof parsed?.lng === "number"
		) {
			return {
				zip: parsed.zip,
				coordinates: { lat: parsed.lat, lng: parsed.lng },
			};
		}
	} catch {
		// Storage unavailable or corrupted — fall through to no saved location
	}
	return null;
}

/** Whether an earlier visit saved a ZIP location. Browser only. */
export function hasSavedZipLocation(): boolean {
	return loadSavedZipLocation() !== null;
}

// Set while the browser lets us read the location without asking. It holds
// no location, only that the next visit can expect one.
const BROWSER_STORAGE_KEY = "pantry-browser-location";

function rememberBrowserLocation(allowed: boolean) {
	try {
		if (allowed) window.localStorage.setItem(BROWSER_STORAGE_KEY, "1");
		else window.localStorage.removeItem(BROWSER_STORAGE_KEY);
	} catch {
		// Storage unavailable — the next visit just won't expect a location
	}
}

/**
 * What the browser says about location, or null when it can't be asked
 * (older Safari) or won't say.
 */
function queryLocationPermission(): Promise<PermissionState | null> {
	try {
		if (!navigator.permissions?.query) return Promise.resolve(null);
		return navigator.permissions.query({ name: "geolocation" }).then(
			(result) => result.state,
			() => null,
		);
	} catch {
		return Promise.resolve(null);
	}
}

// A browser that never answers must not keep the location prompt hidden
const PERMISSION_WAIT_MS = 1000;

/**
 * Whether this visit can expect a location without asking for one: a saved
 * ZIP, or a browser that allowed location last time. Browser only.
 */
export function hasSavedLocation(): boolean {
	if (hasSavedZipLocation()) return true;
	try {
		return window.localStorage.getItem(BROWSER_STORAGE_KEY) === "1";
	} catch {
		return false;
	}
}

function saveZipLocation(zip: string, coordinates: Coordinates) {
	try {
		window.localStorage.setItem(
			ZIP_STORAGE_KEY,
			JSON.stringify({ zip, lat: coordinates.lat, lng: coordinates.lng }),
		);
	} catch {
		// Storage unavailable — location just won't persist
	}
}

function clearSavedZipLocation() {
	try {
		window.localStorage.removeItem(ZIP_STORAGE_KEY);
	} catch {
		// Storage unavailable
	}
}

type LocationSource = "browser" | "zip" | null;

interface GeolocationState {
	coordinates: Coordinates | null;
	error: string | null;
	isLoading: boolean;
	permissionState: "prompt" | "granted" | "denied" | "unavailable";
	/** The browser has said whether location can be asked for. */
	permissionChecked: boolean;
	/** Reading a location the browser already allowed, without being asked to. */
	autoLocating: boolean;
	source: LocationSource;
	zipCode: string | null;
}

export function useGeolocation() {
	const [state, setState] = useState<GeolocationState>({
		coordinates: USE_TEST_COORDS ? TEST_COORDS : null,
		error: null,
		isLoading: false,
		permissionState: USE_TEST_COORDS ? "granted" : "prompt",
		permissionChecked: USE_TEST_COORDS,
		autoLocating: false,
		source: USE_TEST_COORDS ? "browser" : null,
		zipCode: null,
	});

	const requestPosition = useCallback(() => {
		if (typeof window === "undefined" || !navigator.geolocation) {
			setState((prev) => ({
				...prev,
				error: "Geolocation is not supported",
				permissionState: "unavailable",
			}));
			return;
		}

		setState((prev) => ({ ...prev, isLoading: true, error: null }));

		navigator.geolocation.getCurrentPosition(
			(position) => {
				console.log(
					"[Geo] Success:",
					position.coords.latitude,
					position.coords.longitude,
				);
				// Some browsers allow once and ask again next time, so expect a
				// location on the next visit only if the browser says it will give one
				queryLocationPermission().then((permission) =>
					rememberBrowserLocation(permission === "granted"),
				);
				setState({
					coordinates: {
						lat: position.coords.latitude,
						lng: position.coords.longitude,
					},
					error: null,
					isLoading: false,
					permissionState: "granted",
					permissionChecked: true,
					autoLocating: false,
					source: "browser",
					zipCode: null,
				});
			},
			(error) => {
				console.log("[Geo] Error:", error.code, error.message);
				let errorMessage = "Could not get your location";
				let permissionState: GeolocationState["permissionState"] = "prompt";

				switch (error.code) {
					case 1: // PERMISSION_DENIED
						errorMessage = "Location permission denied";
						permissionState = "denied";
						rememberBrowserLocation(false);
						break;
					case 2: // POSITION_UNAVAILABLE
						errorMessage = "Location unavailable - try again";
						permissionState = "prompt"; // Allow retry
						break;
					case 3: // TIMEOUT
						errorMessage = "Location request timed out";
						permissionState = "prompt"; // Allow retry
						break;
				}

				setState((prev) => ({
					...prev,
					// A read nobody asked for fails quietly: the prompt just shows
					error: prev.autoLocating ? null : errorMessage,
					isLoading: false,
					autoLocating: false,
					permissionState,
				}));
			},
			{
				enableHighAccuracy: true, // Try GPS first
				timeout: 15000,
				maximumAge: 300000, // 5 minutes
			},
		);
	}, []);

	// Restore a previously saved ZIP location so returning visitors don't
	// have to re-enter it. Browser geolocation (if granted) overrides it.
	useEffect(() => {
		const saved = loadSavedZipLocation();
		if (!saved) return;
		// Look the ZIP up again so corrected centroids reach returning visitors
		const coordinates = getCoordinatesForZip(saved.zip) ?? saved.coordinates;
		setState((prev) => {
			if (prev.coordinates) return prev;
			return {
				...prev,
				coordinates,
				source: "zip",
				zipCode: saved.zip,
			};
		});
	}, []);

	// Check if permission was previously granted on mount
	useEffect(() => {
		if (typeof window === "undefined" || !navigator.geolocation) {
			rememberBrowserLocation(false);
			setState((prev) => ({
				...prev,
				permissionState: "unavailable",
				permissionChecked: true,
			}));
			return;
		}

		// Only use Permissions API if available (not Safari)
		if (!navigator.permissions?.query) {
			rememberBrowserLocation(false);
			setState((prev) => ({ ...prev, permissionChecked: true }));
			return;
		}

		const giveUp = setTimeout(() => {
			setState((prev) => ({ ...prev, permissionChecked: true }));
		}, PERMISSION_WAIT_MS);

		queryLocationPermission().then((permission) => {
			clearTimeout(giveUp);
			console.log("[Geo] Initial permission:", permission);
			const granted = permission === "granted";
			rememberBrowserLocation(granted);
			setState((prev) => ({
				...prev,
				permissionState:
					permission === "denied" ? "denied" : prev.permissionState,
				permissionChecked: true,
				autoLocating: granted,
			}));
			// Auto-fetch if already granted
			if (granted) requestPosition();
		});

		return () => clearTimeout(giveUp);
	}, [requestPosition]);

	const clearLocation = useCallback(() => {
		clearSavedZipLocation();
		setState((prev) => ({
			...prev,
			coordinates: null,
			source: null,
			zipCode: null,
		}));
	}, []);

	const setZipLocation = useCallback(
		(zip: string, coordinates: Coordinates) => {
			saveZipLocation(zip, coordinates);
			setState((prev) => ({
				...prev,
				coordinates,
				error: null,
				source: "zip",
				zipCode: zip,
			}));
		},
		[],
	);

	return {
		...state,
		requestPermission: requestPosition,
		clearLocation,
		setZipLocation,
	};
}
