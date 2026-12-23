"use client";

import type { Priority } from "@/lib/types";
import { useApp } from "./AppContext";

export function PriorityBadge({
  priority,
  size = "md",
}: {
  priority: Priority;
  size?: "sm" | "md" | "lg";
}) {
  const { t } = useApp();

  const sizing =
    size === "lg"
      ? "px-3.5 py-1.5 text-sm gap-2"
      : size === "sm"
      ? "px-2 py-0.5 text-[11px] gap-1"
      : "px-2.5 py-1 text-xs gap-1.5";

  if (priority === "emergency") {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-red-300 bg-red-100 font-bold text-red-800 dark:border-red-700 dark:bg-red-950/80 dark:text-red-200 ${sizing}`}
      >
        <span aria-hidden="true" className="text-[1.05em] leading-none">
          ◆
        </span>
        {t.priorityEmergency}
      </span>
    );
  }

  if (priority === "followup") {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-amber-300 bg-amber-100 font-bold text-amber-800 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200 ${sizing}`}
      >
        <span aria-hidden="true" className="text-[0.95em] leading-none">
          ▲
        </span>
        {t.priorityFollowup}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border border-teal-300 bg-teal-50 font-bold text-teal-800 dark:border-teal-700 dark:bg-teal-950/70 dark:text-teal-200 ${sizing}`}
    >
      <span aria-hidden="true" className="text-[1.05em] leading-none">
        ●
      </span>
      {t.priorityNormal}
    </span>
  );
}
