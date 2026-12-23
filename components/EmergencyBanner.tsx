"use client";

import { AlertTriangle, PauseCircle } from "lucide-react";
import { useApp } from "./AppContext";

export function EmergencyBanner({ large = false }: { large?: boolean }) {
  const { clinicState, visits, t } = useApp();

  const activeEmergency = visits.find(
    (v) =>
      v.priority === "emergency" &&
      (v.status === "serving" || v.status === "waiting")
  );

  if (clinicState.emergency_active || activeEmergency) {
    const delay = Math.max(15, clinicState.emergency_delay_mins || 20);
    const token = activeEmergency?.token_number ?? "E-001";

    return (
      <div
        role="alert"
        className={`animate-emergency w-full rounded-xl text-white shadow-lg ${
          large ? "px-6 py-4" : "px-4 py-3"
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <AlertTriangle className={large ? "h-8 w-8 shrink-0" : "h-5 w-5 shrink-0"} />
            <div>
              <p className={`font-black tracking-wide uppercase ${large ? "text-2xl" : "text-sm"}`}>
                {t.emergencyAlert} — Token {token}
              </p>
              <p className={`font-medium text-red-100 ${large ? "text-lg" : "text-xs"}`}>
                +{delay} {t.minutes} ({t.emergencyDelayNote} {token})
              </p>
            </div>
          </div>
          <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider">
            ◆ {t.positionZeroPriority}
          </span>
        </div>
      </div>
    );
  }

  if (clinicState.is_paused) {
    return (
      <div
        role="status"
        className="w-full rounded-xl border border-amber-300 bg-amber-100 px-4 py-3 text-amber-900 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200"
      >
        <div className="mx-auto flex max-w-6xl items-center gap-2.5 text-sm font-bold">
          <PauseCircle className="h-5 w-5 shrink-0" />
          <span>{t.clinicPaused}</span>
        </div>
      </div>
    );
  }

  return null;
}
