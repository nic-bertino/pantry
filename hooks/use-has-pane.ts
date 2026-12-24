"use client";

import { useSyncExternalStore } from "react";

/**
 * Where details fit beside the list. Matches Tailwind's `md`, which lays out
 * the two columns, so the pane and its column always appear together.
 */
const PANE_QUERY = "(min-width: 48rem)";

function subscribe(onChange: () => void) {
	if (typeof window === "undefined" || !window.matchMedia) return () => {};
	const query = window.matchMedia(PANE_QUERY);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}

/** Whether details open in a pane beside the list, or else in a sheet over it */
export function useHasPane(): boolean {
	return useSyncExternalStore(
		subscribe,
		() => window.matchMedia?.(PANE_QUERY).matches ?? false,
		() => false,
	);
}
