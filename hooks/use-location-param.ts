"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const PARAM = "loc";

/** Link to one place's details, from any page of the finder */
export const locationHref = (id: string) =>
	`?${new URLSearchParams({ [PARAM]: id })}`;

const readParam = () =>
	typeof window === "undefined"
		? null
		: new URLSearchParams(window.location.search).get(PARAM);

function urlWith(id: string | null): string {
	const url = new URL(window.location.href);
	if (id === null) url.searchParams.delete(PARAM);
	else url.searchParams.set(PARAM, id);
	return `${url.pathname}${url.search}${url.hash}`;
}

// Marks a history entry this hook added, so Forward onto one is known too
const OURS = "pantryLocation";
const isOurEntry = () => window.history.state?.[OURS] === true;

/**
 * Which location's details are open, kept in the URL as `?loc=<id>`.
 *
 * Opening adds one history entry, however many places are looked at before
 * closing, so the phone's Back button closes the details instead of leaving
 * the app. The URL can be shared as a link to one place.
 */
export function useLocationParam() {
	const [id, setId] = useState<string | null>(readParam);
	// True while the entry on top of the history stack is one this hook added
	const pushed = useRef(false);

	useEffect(() => {
		const sync = () => {
			pushed.current = isOurEntry();
			setId(readParam());
		};
		window.addEventListener("popstate", sync);
		return () => window.removeEventListener("popstate", sync);
	}, []);

	const open = useCallback((next: string) => {
		if (readParam() === null) {
			window.history.pushState({ [OURS]: true }, "", urlWith(next));
			pushed.current = true;
		} else {
			// Going from one place to another stays on the same entry, so closing
			// or Back returns to the list, not through every place looked at
			window.history.replaceState(
				pushed.current ? { [OURS]: true } : null,
				"",
				urlWith(next),
			);
		}
		setId(next);
	}, []);

	const close = useCallback(() => {
		setId(null);
		if (pushed.current) {
			// Undo our own entry so Back doesn't reopen what was just closed
			pushed.current = false;
			window.history.back();
		} else {
			// Arrived by link: there's no entry of ours to go back to
			window.history.replaceState(null, "", urlWith(null));
		}
	}, []);

	return { id, open, close };
}
