import { NextRequest, NextResponse } from "next/server";
import { calculateWeightedEtas, type EtaInputItem } from "@/lib/eta";

interface EtaRequestBody {
  queue?: EtaInputItem[];
  last_consult_durations?: number[];
  fallback_avg_mins?: number;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as EtaRequestBody;
    const queue = Array.isArray(body.queue) ? body.queue : [];
    const lastDurations = Array.isArray(body.last_consult_durations)
      ? body.last_consult_durations
      : [];
    const fallbackAvg =
      typeof body.fallback_avg_mins === "number" ? body.fallback_avg_mins : 6;

    const result = calculateWeightedEtas(queue, lastDurations, fallbackAvg);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload for ETA calculation." },
      { status: 400 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    service: "MediPulse Dynamic ETA Engine (TypeScript fallback)",
    weights: {
      emergency_mins: 20,
      standard_mins: 6,
      followup_mins: 3,
      rolling_window: 3,
    },
    rust_handler: "/api/eta.rs",
  });
}
