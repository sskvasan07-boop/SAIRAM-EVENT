import type { Priority, Visit, VisitEtaResult } from "./types";

/**
 * Pure TypeScript fallback ETA engine matching the Rust `/api/eta.rs` algorithm:
 * - Emergency = 20 minutes base
 * - Standard (normal) = 6 minutes base
 * - Follow-up = 3 minutes base
 * - Blended with the rolling average of the last 3 completed consultations.
 */
export const PRIORITY_BASE_MINUTES: Record<Priority, number> = {
  emergency: 20,
  normal: 6,
  followup: 3,
};

export interface EtaInputItem {
  token_number: string;
  priority: Priority;
  status: "waiting" | "serving" | "completed" | "skipped";
  created_at: string;
}

export interface EtaEngineResponse {
  rolling_avg_consult_mins: number;
  emergency_delay_mins: number;
  queue_etas: VisitEtaResult[];
  computed_by: "typescript" | "rust";
}

export function sortQueueByPriority<
  T extends Pick<Visit, "priority" | "created_at">
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aEmg = a.priority === "emergency" ? 0 : 1;
    const bEmg = b.priority === "emergency" ? 0 : 1;
    if (aEmg !== bEmg) return aEmg - bEmg;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });
}

export function computeRollingAvgConsultMins(
  lastCompletedDurations: number[],
  fallbackAvg = 6
): number {
  const valid = lastCompletedDurations
    .filter((m) => Number.isFinite(m) && m > 0 && m <= 60)
    .slice(-3);

  if (valid.length === 0) return fallbackAvg;
  const sum = valid.reduce((acc, n) => acc + n, 0);
  return Math.round((sum / valid.length) * 10) / 10;
}

export function calculateWeightedEtas(
  items: EtaInputItem[],
  lastConsultDurations: number[] = [],
  baseFallbackAvg = 6
): EtaEngineResponse {
  const rollingAvg = computeRollingAvgConsultMins(
    lastConsultDurations,
    baseFallbackAvg
  );

  const waiting = sortQueueByPriority(
    items.filter((i) => i.status === "waiting")
  );
  const serving = items.find((i) => i.status === "serving");

  let cumulativeMinutes = 0;
  if (serving) {
    const servingWeight =
      serving.priority === "emergency"
        ? Math.max(8, Math.round(PRIORITY_BASE_MINUTES.emergency * 0.5))
        : Math.max(2, Math.round(rollingAvg * 0.5));
    cumulativeMinutes += servingWeight;
  }

  let emergencyDelayMins = 0;
  const queueEtas: VisitEtaResult[] = waiting.map((item, idx) => {
    const base = PRIORITY_BASE_MINUTES[item.priority] ?? 6;
    // Blend priority base duration with rolling average of the last 3 consultations
    const weighted =
      item.priority === "emergency"
        ? base
        : Math.max(2, Math.round(base * 0.6 + rollingAvg * 0.4));

    if (item.priority === "emergency") {
      emergencyDelayMins += PRIORITY_BASE_MINUTES.emergency;
    }

    const etaMinutes = Math.max(0, Math.round(cumulativeMinutes));
    cumulativeMinutes += weighted;

    return {
      token_number: item.token_number,
      position: idx + 1,
      eta_minutes: etaMinutes,
      priority: item.priority,
      base_minutes: weighted,
    };
  });

  if (serving?.priority === "emergency") {
    emergencyDelayMins = Math.max(
      emergencyDelayMins,
      PRIORITY_BASE_MINUTES.emergency
    );
  }

  return {
    rolling_avg_consult_mins: rollingAvg,
    emergency_delay_mins: emergencyDelayMins,
    queue_etas: queueEtas,
    computed_by: "typescript",
  };
}

export function getEstimatedMinutesForToken(
  visits: Visit[],
  tokenNumber: string,
  clinicEmergencyDelay = 0,
  avgConsultMins = 6
): { position: number; etaMinutes: number } {
  const result = calculateWeightedEtas(
    visits.map((v) => ({
      token_number: v.token_number,
      priority: v.priority,
      status: v.status,
      created_at: v.created_at,
    })),
    [],
    avgConsultMins
  );

  const match = result.queue_etas.find(
    (e) => e.token_number.toUpperCase() === tokenNumber.toUpperCase()
  );

  if (!match) {
    const isServing = visits.some(
      (v) =>
        v.status === "serving" &&
        v.token_number.toUpperCase() === tokenNumber.toUpperCase()
    );
    return { position: isServing ? 0 : -1, etaMinutes: 0 };
  }

  const extra =
    match.priority === "emergency" ? 0 : Math.max(0, clinicEmergencyDelay);
  return {
    position: match.position,
    etaMinutes:
      match.eta_minutes + (result.emergency_delay_mins === 0 ? extra : 0),
  };
}
