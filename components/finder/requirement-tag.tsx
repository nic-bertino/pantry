"use client";

import { requirementLabels } from "@/lib/format/requirements";
import { useTranslations } from "@/lib/i18n/use-translations";
import type { BilingualText } from "@/lib/types/location";

/** Short labels for what a place asks of visitors; the details sheet has the full text */
export function RequirementTags({ eligibility }: { eligibility: BilingualText | null }) {
	const { t } = useTranslations();

	return requirementLabels(eligibility).map((key) => (
		<span
			key={key}
			className="rounded-md bg-caution/15 px-1.5 py-0.5 text-xs font-medium text-caution-foreground"
		>
			{t(key)}
		</span>
	));
}
