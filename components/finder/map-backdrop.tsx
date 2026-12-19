/**
 * A street map of nowhere in particular, in the pane's own tones: land, roads,
 * a park and a bay. Decoration only, so it says "places" without naming one.
 */
export function MapBackdrop({ className }: { className?: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 400 340"
			preserveAspectRatio="xMidYMid slice"
			fill="none"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
		>
			<rect width="400" height="340" className="fill-muted" />

			{/* The bay, and the creek that runs into it */}
			<path d="M400 208c-34 6-58 30-66 62-6 26-2 50 8 70h58Z" className="fill-border" />
			<path
				d="M-10 46c44 14 70 2 104 18s52 54 96 62 78-10 112 14 42 52 46 72"
				className="stroke-border"
				strokeWidth="7"
			/>

			{/* Parks */}
			<path d="M36 196h78a8 8 0 0 1 8 8v58a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8v-58a8 8 0 0 1 8-8Z" className="fill-accent" />
			<path d="M262 30h62a8 8 0 0 1 8 8v34a8 8 0 0 1-8 8h-62a8 8 0 0 1-8-8V38a8 8 0 0 1 8-8Z" className="fill-accent" />

			{/* Side streets */}
			<g className="stroke-card" strokeWidth="3.5">
				<path d="M-10 96h420M-10 284h330M-10 12h420" />
				<path d="M28-10v360M196-10v360M346-10v230" />
				<path d="M122 148v202M254 148v202M74-10v158M300 96v52" />
				<path d="M122 196h132M196 240h120" />
			</g>

			{/* Main roads, and the avenue that cuts across the grid */}
			<g className="stroke-card" strokeWidth="9">
				<path d="M-10 148h420" />
				<path d="M122-10v158" />
				<path d="M254-10v158" />
				<path d="M-10 330C70 318 126 290 170 240s64-74 96-92" />
				<path d="M254 148c44 10 78 34 100 66" />
			</g>
		</svg>
	);
}
