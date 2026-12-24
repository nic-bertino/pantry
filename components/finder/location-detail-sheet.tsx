"use client";

import { useRef } from "react";
import {
	Drawer,
	DrawerClose,
	DrawerContent,
	DrawerDescription,
	DrawerTitle,
} from "@/components/ui/drawer";
import type { DisplayLocation } from "@/lib/types/location";
import { LocationDetails } from "./location-details";

interface LocationDetailSheetProps {
	location: DisplayLocation | null;
	now: Date;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

/**
 * Details over the list, where there is no room beside it. One height, fitted
 * to the content: with no map behind it, a half-open sheet would show nothing.
 */
export function LocationDetailSheet({
	location,
	now,
	open,
	onOpenChange,
}: LocationDetailSheetProps) {
	const titleRef = useRef<HTMLHeadingElement>(null);

	if (!location) return null;

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent
				initialFocus={titleRef}
				className="mx-auto max-h-[85dvh] max-w-xl overflow-hidden"
			>
				<div className="bg-background">
					<LocationDetails
						location={location}
						now={now}
						titleRef={titleRef}
						Title={DrawerTitle}
						Description={DrawerDescription}
						Close={DrawerClose}
						onClose={() => onOpenChange(false)}
					/>
				</div>
			</DrawerContent>
		</Drawer>
	);
}
