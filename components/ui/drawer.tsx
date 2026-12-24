"use client";

import { Drawer as DrawerPrimitive } from "@base-ui/react";
import { XIcon } from "lucide-react";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function Drawer({ ...props }: DrawerPrimitive.Root.Props) {
	return <DrawerPrimitive.Root {...props} />;
}

function DrawerTrigger({ ...props }: DrawerPrimitive.Trigger.Props) {
	return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />;
}

function DrawerClose({ ...props }: DrawerPrimitive.Close.Props) {
	return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

function DrawerPortal({ ...props }: DrawerPrimitive.Portal.Props) {
	return <DrawerPrimitive.Portal {...props} />;
}

function DrawerBackdrop({
	className,
	...props
}: DrawerPrimitive.Backdrop.Props) {
	return (
		<DrawerPrimitive.Backdrop
			data-slot="drawer-backdrop"
			className={cn(
				"bg-black/70 supports-backdrop-filter:backdrop-blur-xs fixed inset-0 z-50 [opacity:calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-200 data-[swiping]:transition-none data-starting-style:opacity-0 data-ending-style:opacity-0",
				className,
			)}
			{...props}
		/>
	);
}

function DrawerContent({
	className,
	children,
	showCloseButton = false,
	...props
}: DrawerPrimitive.Popup.Props & {
	showCloseButton?: boolean;
}) {
	return (
		<DrawerPortal>
			<DrawerBackdrop />
			<DrawerPrimitive.Viewport className="fixed inset-0 z-50 flex items-end">
				<DrawerPrimitive.Popup
					data-slot="drawer-content"
					className={cn(
						"bg-background w-full rounded-t-2xl shadow-lg flex flex-col text-sm max-h-[85dvh] outline-none [transform:translateY(var(--drawer-swipe-movement-y))] transition-[transform] duration-[calc(350ms*var(--drawer-swipe-strength,1))] ease-[cubic-bezier(0.32,0.72,0,1)] data-[swiping]:select-none data-[swiping]:transition-none data-starting-style:[transform:translateY(100%)] data-ending-style:[transform:translateY(100%)]",
						className,
					)}
					{...props}
				>
					{/* Drag handle indicator */}
					<div
						aria-hidden="true"
						className="mx-auto mt-3 mb-1 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30"
					/>
					<DrawerPrimitive.Content className="overflow-y-auto overscroll-y-contain flex-1">
						{children}
					</DrawerPrimitive.Content>
					{showCloseButton && (
						<DrawerPrimitive.Close
							data-slot="drawer-close"
							render={
								<Button
									variant="ghost"
									className="absolute top-4 right-4"
									size="icon-sm"
								/>
							}
						>
							<XIcon />
							<span className="sr-only">Close</span>
						</DrawerPrimitive.Close>
					)}
				</DrawerPrimitive.Popup>
			</DrawerPrimitive.Viewport>
		</DrawerPortal>
	);
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="drawer-header"
			className={cn("gap-1.5 px-6 pt-4 pb-2 flex flex-col", className)}
			{...props}
		/>
	);
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="drawer-footer"
			className={cn("gap-2 p-6 mt-auto flex flex-col", className)}
			{...props}
		/>
	);
}

function DrawerTitle({ className, ...props }: DrawerPrimitive.Title.Props) {
	return (
		<DrawerPrimitive.Title
			data-slot="drawer-title"
			className={cn("text-foreground text-base font-medium", className)}
			{...props}
		/>
	);
}

function DrawerDescription({
	className,
	...props
}: DrawerPrimitive.Description.Props) {
	return (
		<DrawerPrimitive.Description
			data-slot="drawer-description"
			className={cn("text-muted-foreground text-sm", className)}
			{...props}
		/>
	);
}

export {
	Drawer,
	DrawerClose,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
};
