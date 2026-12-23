"use client";

import { HeartPulse } from "lucide-react";
import { useApp } from "./AppContext";

export function Footer({ compact = false }: { compact?: boolean }) {
  const { t } = useApp();

  return (
    <footer
      className={`border-t border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900/80 ${
        compact ? "py-2.5 px-4" : "mt-auto py-5 px-4"
      }`}
    >
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <HeartPulse className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {t.appName}
          </span>
          <span className="hidden sm:inline">— {t.tagline}</span>
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/80 px-4 py-1 text-xs font-bold tracking-wide text-teal-900 shadow-xs dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {t.builtBy}
        </div>
      </div>
    </footer>
  );
}
