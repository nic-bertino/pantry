import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCoordinatesForZip } from "@/lib/geo/zip-lookup";
import {
	hasSavedLocation,
	hasSavedZipLocation,
	useGeolocation,
} from "./use-geolocation";

describe("useGeolocation", () => {
	let mockGetCurrentPosition: ReturnType<typeof vi.fn>;
	let mockPermissionsQuery: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		mockGetCurrentPosition = vi.fn();
		mockPermissionsQuery = vi.fn().mockRejectedValue(new Error("not supported"));

		Object.defineProperty(globalThis, "navigator", {
			value: {
				geolocation: {
					getCurrentPosition: mockGetCurrentPosition,
				},
				permissions: {
					query: mockPermissionsQuery,
				},
			},
			writable: true,
			configurable: true,
		});
	});

	it("has correct initial state", () => {
		const { result } = renderHook(() => useGeolocation());
		expect(result.current.coordinates).toBeNull();
		expect(result.current.error).toBeNull();
		expect(result.current.isLoading).toBe(false);
		expect(result.current.source).toBeNull();
		expect(result.current.zipCode).toBeNull();
	});

	it("sets coordinates on successful geolocation", async () => {
		mockGetCurrentPosition.mockImplementation((success: PositionCallback) => {
			success({
				coords: { latitude: 32.72, longitude: -117.16 },
			} as GeolocationPosition);
		});

		const { result } = renderHook(() => useGeolocation());

		await act(async () => {
			result.current.requestPermission();
		});

		expect(result.current.coordinates).toEqual({
			lat: 32.72,
			lng: -117.16,
		});
		expect(result.current.permissionState).toBe("granted");
		expect(result.current.source).toBe("browser");
		expect(result.current.isLoading).toBe(false);
	});

	it("handles permission denied error", async () => {
		mockGetCurrentPosition.mockImplementation(
			(_success: PositionCallback, error: PositionErrorCallback) => {
				error({
					code: 1,
					message: "User denied",
					PERMISSION_DENIED: 1,
					POSITION_UNAVAILABLE: 2,
					TIMEOUT: 3,
				} as GeolocationPositionError);
			},
		);

		const { result } = renderHook(() => useGeolocation());

		await act(async () => {
			result.current.requestPermission();
		});

		expect(result.current.error).toBe("Location permission denied");
		expect(result.current.permissionState).toBe("denied");
	});

	it("handles position unavailable error", async () => {
		mockGetCurrentPosition.mockImplementation(
			(_success: PositionCallback, error: PositionErrorCallback) => {
				error({
					code: 2,
					message: "Position unavailable",
					PERMISSION_DENIED: 1,
					POSITION_UNAVAILABLE: 2,
					TIMEOUT: 3,
				} as GeolocationPositionError);
			},
		);

		const { result } = renderHook(() => useGeolocation());

		await act(async () => {
			result.current.requestPermission();
		});

		expect(result.current.error).toBe("Location unavailable - try again");
		expect(result.current.permissionState).toBe("prompt");
	});

	it("handles timeout error", async () => {
		mockGetCurrentPosition.mockImplementation(
			(_success: PositionCallback, error: PositionErrorCallback) => {
				error({
					code: 3,
					message: "Timeout",
					PERMISSION_DENIED: 1,
					POSITION_UNAVAILABLE: 2,
					TIMEOUT: 3,
				} as GeolocationPositionError);
			},
		);

		const { result } = renderHook(() => useGeolocation());

		await act(async () => {
			result.current.requestPermission();
		});

		expect(result.current.error).toBe("Location request timed out");
		expect(result.current.permissionState).toBe("prompt");
	});

	it("handles missing geolocation API", () => {
		Object.defineProperty(globalThis, "navigator", {
			value: {},
			writable: true,
			configurable: true,
		});

		const { result } = renderHook(() => useGeolocation());

		act(() => {
			result.current.requestPermission();
		});

		expect(result.current.error).toBe("Geolocation is not supported");
		expect(result.current.permissionState).toBe("unavailable");
	});

	it("sets zip location", () => {
		const { result } = renderHook(() => useGeolocation());

		act(() => {
			result.current.setZipLocation("92101", {
				lat: 32.7195,
				lng: -117.1628,
			});
		});

		expect(result.current.coordinates).toEqual({
			lat: 32.7195,
			lng: -117.1628,
		});
		expect(result.current.source).toBe("zip");
		expect(result.current.zipCode).toBe("92101");
	});

	describe("saved ZIP location", () => {
		afterEach(() => {
			window.localStorage.clear();
		});

		it("restores a saved ZIP with current coordinates, not stale ones", () => {
			// Saved under the old table, which put Vista in San Marcos
			window.localStorage.setItem(
				"pantry-zip-location",
				JSON.stringify({ zip: "92083", lat: 33.1386, lng: -117.166 }),
			);

			const { result } = renderHook(() => useGeolocation());

			expect(result.current.zipCode).toBe("92083");
			expect(result.current.source).toBe("zip");
			expect(result.current.coordinates).toEqual(
				getCoordinatesForZip("92083"),
			);
		});

		it("says whether an earlier visit saved a location", () => {
			expect(hasSavedZipLocation()).toBe(false);
			window.localStorage.setItem("pantry-zip-location", "not json");
			expect(hasSavedZipLocation()).toBe(false);
			window.localStorage.setItem(
				"pantry-zip-location",
				JSON.stringify({ zip: "92101", lat: 32.72, lng: -117.16 }),
			);
			expect(hasSavedZipLocation()).toBe(true);
		});

		it("keeps saved coordinates when the ZIP is no longer in the table", () => {
			window.localStorage.setItem(
				"pantry-zip-location",
				JSON.stringify({ zip: "00000", lat: 32.7, lng: -117.1 }),
			);

			const { result } = renderHook(() => useGeolocation());

			expect(result.current.coordinates).toEqual({ lat: 32.7, lng: -117.1 });
		});
	});

	it("clears location", async () => {
		mockGetCurrentPosition.mockImplementation((success: PositionCallback) => {
			success({
				coords: { latitude: 32.72, longitude: -117.16 },
			} as GeolocationPosition);
		});

		const { result } = renderHook(() => useGeolocation());

		await act(async () => {
			result.current.requestPermission();
		});

		expect(result.current.coordinates).not.toBeNull();

		act(() => {
			result.current.clearLocation();
		});

		expect(result.current.coordinates).toBeNull();
		expect(result.current.source).toBeNull();
		expect(result.current.zipCode).toBeNull();
	});

	it("auto-fetches when permission already granted on mount", async () => {
		mockPermissionsQuery.mockResolvedValue({ state: "granted" });
		mockGetCurrentPosition.mockImplementation((success: PositionCallback) => {
			success({
				coords: { latitude: 32.72, longitude: -117.16 },
			} as GeolocationPosition);
		});

		let hookResult: ReturnType<typeof useGeolocation>;
		await act(async () => {
			const { result } = renderHook(() => useGeolocation());
			hookResult = result.current;
		});

		// Re-render to get updated state after the effect runs
		const { result } = renderHook(() => useGeolocation());
		// The mock has been called which means auto-fetch triggered
		expect(mockGetCurrentPosition).toHaveBeenCalled();
	});

	it("sets denied state when permission is denied on mount", async () => {
		mockPermissionsQuery.mockResolvedValue({ state: "denied" });

		const { result } = renderHook(() => useGeolocation());

		// Wait for the permissions query promise to resolve
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0));
		});

		expect(result.current.permissionState).toBe("denied");
	});

	describe("permission check", () => {
		const settle = () =>
			act(async () => {
				await new Promise((resolve) => setTimeout(resolve, 0));
			});

		it("is not done until the browser answers", async () => {
			mockPermissionsQuery.mockResolvedValue({ state: "prompt" });

			const { result } = renderHook(() => useGeolocation());
			expect(result.current.permissionChecked).toBe(false);

			await settle();

			expect(result.current.permissionChecked).toBe(true);
			expect(result.current.permissionState).toBe("prompt");
		});

		it("never reports a blocked location as one that can be asked for", async () => {
			mockPermissionsQuery.mockResolvedValue({ state: "denied" });
			const seen: string[] = [];

			renderHook(() => {
				const geo = useGeolocation();
				if (geo.permissionChecked) seen.push(geo.permissionState);
				return geo;
			});
			await settle();

			expect(seen.length).toBeGreaterThan(0);
			expect(seen.every((state) => state === "denied")).toBe(true);
		});

		it("is done when the browser can't be asked about permission", async () => {
			const { result } = renderHook(() => useGeolocation());

			await settle();

			expect(mockPermissionsQuery).toHaveBeenCalled();
			expect(result.current.permissionChecked).toBe(true);
			expect(result.current.permissionState).toBe("prompt");
		});

		it("stops waiting for a browser that never answers", () => {
			vi.useFakeTimers();
			try {
				mockPermissionsQuery.mockReturnValue(new Promise(() => {}));

				const { result } = renderHook(() => useGeolocation());
				expect(result.current.permissionChecked).toBe(false);

				act(() => {
					vi.advanceTimersByTime(1000);
				});

				expect(result.current.permissionChecked).toBe(true);
				expect(result.current.permissionState).toBe("prompt");
			} finally {
				vi.useRealTimers();
			}
		});

		it("is done when asking the browser throws", async () => {
			mockPermissionsQuery.mockImplementation(() => {
				throw new TypeError("not supported");
			});

			const { result } = renderHook(() => useGeolocation());
			await settle();

			expect(result.current.permissionChecked).toBe(true);
			expect(result.current.permissionState).toBe("prompt");
		});

		it("is done at once in a browser with no permission query", () => {
			Object.defineProperty(globalThis, "navigator", {
				value: { geolocation: { getCurrentPosition: mockGetCurrentPosition } },
				writable: true,
				configurable: true,
			});

			const { result } = renderHook(() => useGeolocation());

			expect(result.current.permissionChecked).toBe(true);
			expect(result.current.permissionState).toBe("prompt");
		});

		it("is done at once when the browser has no location at all", () => {
			Object.defineProperty(globalThis, "navigator", {
				value: {},
				writable: true,
				configurable: true,
			});

			const { result } = renderHook(() => useGeolocation());

			expect(result.current.permissionChecked).toBe(true);
			expect(result.current.permissionState).toBe("unavailable");
		});
	});

	describe("location the browser already allowed", () => {
		const position = {
			coords: { latitude: 32.72, longitude: -117.16 },
		} as GeolocationPosition;
		const settle = () =>
			act(async () => {
				await new Promise((resolve) => setTimeout(resolve, 0));
			});

		afterEach(() => {
			window.localStorage.clear();
		});

		it("reads it without being asked, and says so until it arrives", async () => {
			mockPermissionsQuery.mockResolvedValue({ state: "granted" });
			let arrive: PositionCallback = () => {};
			mockGetCurrentPosition.mockImplementation((success: PositionCallback) => {
				arrive = success;
			});

			const { result } = renderHook(() => useGeolocation());
			expect(result.current.autoLocating).toBe(false);

			await settle();
			expect(result.current.autoLocating).toBe(true);
			expect(result.current.isLoading).toBe(true);
			expect(result.current.coordinates).toBeNull();

			act(() => arrive(position));
			expect(result.current.autoLocating).toBe(false);
			expect(result.current.coordinates).toEqual({ lat: 32.72, lng: -117.16 });
		});

		it("is never checked and idle before the read starts", async () => {
			mockPermissionsQuery.mockResolvedValue({ state: "granted" });
			mockGetCurrentPosition.mockImplementation(() => {});
			const idleAfterCheck: boolean[] = [];

			renderHook(() => {
				const geo = useGeolocation();
				if (geo.permissionChecked) idleAfterCheck.push(!geo.autoLocating);
				return geo;
			});
			await settle();

			expect(idleAfterCheck.length).toBeGreaterThan(0);
			expect(idleAfterCheck).not.toContain(true);
		});

		it("fails quietly when a read nobody asked for fails", async () => {
			mockPermissionsQuery.mockResolvedValue({ state: "granted" });
			mockGetCurrentPosition.mockImplementation(
				(_success: PositionCallback, error: PositionErrorCallback) => {
					error({ code: 3, message: "Timeout" } as GeolocationPositionError);
				},
			);

			const { result } = renderHook(() => useGeolocation());
			await settle();

			expect(result.current.autoLocating).toBe(false);
			expect(result.current.isLoading).toBe(false);
			expect(result.current.error).toBeNull();

			// Asking for it after that still says what went wrong
			act(() => {
				result.current.requestPermission();
			});
			expect(result.current.error).toBe("Location request timed out");
		});

		it("does not say so when the visitor asks for it", () => {
			mockGetCurrentPosition.mockImplementation(() => {});
			const { result } = renderHook(() => useGeolocation());

			act(() => {
				result.current.requestPermission();
			});

			expect(result.current.isLoading).toBe(true);
			expect(result.current.autoLocating).toBe(false);
		});

		it("lets the next visit expect a location, without keeping one", async () => {
			// Asked on arrival, then allowed for good by the visitor
			mockPermissionsQuery
				.mockResolvedValueOnce({ state: "prompt" })
				.mockResolvedValue({ state: "granted" });
			mockGetCurrentPosition.mockImplementation((success: PositionCallback) => {
				success(position);
			});
			const { result } = renderHook(() => useGeolocation());
			await settle();
			expect(hasSavedLocation()).toBe(false);

			act(() => {
				result.current.requestPermission();
			});
			await settle();

			expect(hasSavedLocation()).toBe(true);
			expect(hasSavedZipLocation()).toBe(false);
			const stored = Array.from({ length: window.localStorage.length }, (_, i) =>
				window.localStorage.getItem(window.localStorage.key(i) ?? ""),
			);
			expect(stored).toEqual(["1"]);
		});

		it("does not expect one from a browser that allows only this once", async () => {
			mockPermissionsQuery.mockResolvedValue({ state: "prompt" });
			mockGetCurrentPosition.mockImplementation((success: PositionCallback) => {
				success(position);
			});
			const { result } = renderHook(() => useGeolocation());
			await settle();

			act(() => {
				result.current.requestPermission();
			});
			await settle();

			expect(result.current.coordinates).not.toBeNull();
			expect(hasSavedLocation()).toBe(false);
		});

		it("expects a location from a saved ZIP too", () => {
			window.localStorage.setItem(
				"pantry-zip-location",
				JSON.stringify({ zip: "92101", lat: 32.72, lng: -117.16 }),
			);
			expect(hasSavedLocation()).toBe(true);
		});

		it("keeps expecting one after the visitor clears it, as the browser still allows it", async () => {
			mockPermissionsQuery.mockResolvedValue({ state: "granted" });
			mockGetCurrentPosition.mockImplementation((success: PositionCallback) => {
				success(position);
			});
			const { result } = renderHook(() => useGeolocation());
			await settle();

			act(() => {
				result.current.clearLocation();
			});

			expect(result.current.coordinates).toBeNull();
			expect(hasSavedLocation()).toBe(true);
		});

		it.each(["prompt", "denied"])(
			"stops expecting one when the browser now answers %s",
			async (state) => {
				window.localStorage.setItem("pantry-browser-location", "1");
				mockPermissionsQuery.mockResolvedValue({ state });

				renderHook(() => useGeolocation());
				expect(hasSavedLocation()).toBe(true);
				await settle();

				expect(hasSavedLocation()).toBe(false);
			},
		);

		it("stops expecting one when the visitor blocks location", () => {
			window.localStorage.setItem("pantry-browser-location", "1");
			mockPermissionsQuery.mockReturnValue(new Promise(() => {}));
			mockGetCurrentPosition.mockImplementation(
				(_success: PositionCallback, error: PositionErrorCallback) => {
					error({ code: 1, message: "Denied" } as GeolocationPositionError);
				},
			);
			const { result } = renderHook(() => useGeolocation());

			act(() => {
				result.current.requestPermission();
			});

			expect(hasSavedLocation()).toBe(false);
		});
	});
});
