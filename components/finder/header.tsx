"use client";

import { LanguagesIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "@/lib/i18n/use-translations";
import type { Locale } from "@/lib/types/location";

export function Header() {
	const { t, locale } = useTranslations();
	const router = useRouter();
	const pathname = usePathname();
	const otherLocale: Locale = locale === "en" ? "es" : "en";

	const toggleLocale = () => {
		// Keep filter/region params so switching language doesn't reset the view
		router.push(
			`${pathname.replace(`/${locale}`, `/${otherLocale}`)}${window.location.search}`,
		);
	};

	return (
		<header className="bg-primary pt-[env(safe-area-inset-top)] text-primary-foreground dark:border-b dark:border-border dark:bg-card dark:text-foreground">
			<div className="container mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-0.5">
				<h1 className="min-w-0 text-sm font-medium">
					<Link
						href={`/${locale}`}
						className="inline-flex min-h-11 items-center gap-1.5 rounded-md transition-opacity hover:opacity-80 active:opacity-70"
					>
						<Image
							src="/pantry-app.svg"
							alt=""
							width={20}
							height={20}
							className="h-5 w-5 shrink-0 brightness-0 invert"
							priority
						/>
						{t("appTitle")}
					</Link>
				</h1>
				<button
					type="button"
					onClick={toggleLocale}
					lang={otherLocale}
					className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm text-primary-foreground transition-colors hover:bg-primary-foreground/10 active:bg-primary-foreground/15 dark:text-foreground dark:hover:bg-muted dark:active:bg-muted"
				>
					<LanguagesIcon className="h-4 w-4" aria-hidden="true" />
					{otherLocale === "es" ? "Español" : "English"}
				</button>
			</div>
		</header>
	);
}
