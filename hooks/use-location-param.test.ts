import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useLocationParam } from "./use-location-param";

const search = () => window.location.search;

describe("useLocationParam", () => {
	beforeEach(() => {
		window.history.replaceState(null, "", "/en?filter=today");
	});

	it("starts closed when the URL names no location", () => {
		const { result } = renderHook(() => useLocationParam());
		expect(result.current.id).toBeNull();
	});

	it("opens a location as a new history entry and keeps the other params", () => {
		const { result } = renderHook(() => useLocationParam());
		const before = window.history.length;
		act(() => result.current.open("abc"));
		expect(result.current.id).toBe("abc");
		expect(search()).toBe("?filter=today&loc=abc");
		expect(window.history.length).toBe(before + 1);
	});

	it("closes when the person presses Back", async () => {
		const { result } = renderHook(() => useLocationParam());
		act(() => result.current.open("abc"));
		act(() => window.history.back());
		await waitFor(() => expect(result.current.id).toBeNull());
		expect(search()).toBe("?filter=today");
	});

	it("closing after opening goes back, so Back does not reopen it", async () => {
		const { result } = renderHook(() => useLocationParam());
		act(() => result.current.open("abc"));
		act(() => result.current.close());
		expect(result.current.id).toBeNull();
		await waitFor(() => expect(search()).toBe("?filter=today"));
	});

	it("closing takes the entry off the top, so Forward is what reopens it", async () => {
		const { result } = renderHook(() => useLocationParam());
		act(() => result.current.open("abc"));
		act(() => result.current.close());
		await waitFor(() => expect(search()).toBe("?filter=today"));

		act(() => window.history.forward());

		await waitFor(() => expect(result.current.id).toBe("abc"));
	});

	it("closing after Back and Forward goes back too, leaving no second entry", async () => {
		const { result } = renderHook(() => useLocationParam());
		const before = window.history.length;
		act(() => result.current.open("abc"));
		act(() => window.history.back());
		await waitFor(() => expect(result.current.id).toBeNull());
		act(() => window.history.forward());
		await waitFor(() => expect(result.current.id).toBe("abc"));

		act(() => result.current.close());
		await waitFor(() => expect(search()).toBe("?filter=today"));

		// Our entry is still ahead, not replaced by a copy of this one
		expect(window.history.length).toBe(before + 1);
		act(() => window.history.forward());
		await waitFor(() => expect(search()).toBe("?filter=today&loc=abc"));
	});

	it("goes from one place to another on one entry, so closing doesn't reopen the first", async () => {
		const { result } = renderHook(() => useLocationParam());
		const before = window.history.length;
		act(() => result.current.open("abc"));
		act(() => result.current.open("def"));
		expect(result.current.id).toBe("def");
		expect(search()).toBe("?filter=today&loc=def");
		expect(window.history.length).toBe(before + 1);

		act(() => result.current.close());
		await waitFor(() => expect(search()).toBe("?filter=today"));
		expect(result.current.id).toBeNull();
	});

	it("goes to another place from a shared link, and closing still stays in the app", () => {
		window.history.replaceState(null, "", "/en?loc=abc");
		const before = window.history.length;
		const { result } = renderHook(() => useLocationParam());
		act(() => result.current.open("def"));
		act(() => result.current.close());
		expect(result.current.id).toBeNull();
		expect(search()).toBe("");
		expect(window.history.length).toBe(before);
	});

	it("keeps the rest of the address, a #fragment included", () => {
		window.history.replaceState(null, "", "/en?dist=5#main-content");
		const { result } = renderHook(() => useLocationParam());

		act(() => result.current.open("abc"));

		expect(`${search()}${window.location.hash}`).toBe("?dist=5&loc=abc#main-content");
	});

	it("opens from a shared link, and closing it stays in the app", () => {
		window.history.replaceState(null, "", "/en?loc=abc&dist=5");
		const before = window.history.length;
		const { result } = renderHook(() => useLocationParam());
		expect(result.current.id).toBe("abc");
		act(() => result.current.close());
		expect(result.current.id).toBeNull();
		expect(search()).toBe("?dist=5");
		expect(window.history.length).toBe(before);
	});
});
