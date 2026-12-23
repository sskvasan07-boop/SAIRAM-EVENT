import { getSupabaseClient, isSupabaseConfigured } from "./supabase";
import { computeRollingAvgConsultMins, sortQueueByPriority } from "./eta";
import {
  enqueueOfflineBooking,
  generateOfflineTokenNumber,
  getPendingOfflineBookings,
  removeOfflineBooking,
} from "./offline-queue";
import type {
  BookTokenPayload,
  ClinicState,
  Patient,
  Priority,
  Visit,
  VisitStatus,
} from "./types";

const LS_PATIENTS = "medipulse_patients_v1";
const LS_VISITS = "medipulse_visits_v1";
const LS_CLINIC = "medipulse_clinic_state_v1";
const BROADCAST_CHANNEL = "medipulse_realtime_sync";

function uid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `mp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getDefaultClinicState(): ClinicState {
  return {
    id: 1,
    is_paused: false,
    emergency_active: false,
    emergency_delay_mins: 0,
    avg_consult_mins: 6,
    updated_at: new Date().toISOString(),
  };
}

function seedLocalDemoData() {
  if (typeof window === "undefined") return;
  if (window.localStorage.getItem(LS_VISITS)) return;

  const now = Date.now();
  const min = 60_000;
  const day = 86_400_000;

  const patients: Patient[] = [
    {
      id: "pat-lakshmi",
      phone: "9876543210",
      name: "Lakshmi Narayanan",
      age: 64,
      email: "lakshmi.n@example.com",
      preferred_lang: "ta",
      created_at: new Date(now - 30 * day).toISOString(),
    },
    {
      id: "pat-arjun",
      phone: "9876543211",
      name: "Arjun Verma",
      age: 32,
      email: "arjun.verma@example.com",
      preferred_lang: "hi",
      created_at: new Date(now - 14 * day).toISOString(),
    },
    {
      id: "pat-priya",
      phone: "9876543212",
      name: "Priya Nair",
      age: 28,
      email: "priya.nair@example.com",
      preferred_lang: "ml",
      created_at: new Date(now - 5 * day).toISOString(),
    },
    {
      id: "pat-ramesh",
      phone: "9876543213",
      name: "Ramesh Kulkarni",
      age: 51,
      email: "ramesh.k@example.com",
      preferred_lang: "mr",
      created_at: new Date(now - 2 * day).toISOString(),
    },
    {
      id: "pat-meera",
      phone: "9876543214",
      name: "Meera Devi",
      age: 45,
      email: "meera.d@example.com",
      preferred_lang: "te",
      created_at: new Date(now - 1 * day).toISOString(),
    },
  ];

  const visits: Visit[] = [
    {
      id: "vis-history-1",
      patient_id: "pat-lakshmi",
      token_number: "T-000",
      priority: "followup",
      status: "completed",
      symptoms: "Routine blood pressure check & mild dizziness",
      doctor_notes:
        "BP 142/88 mmHg. Advised low-sodium diet and 20-min morning walk.",
      prescription:
        "Tab. Amlodipine 5mg OD (30 days)\nTab. Paracetamol 500mg SOS",
      wait_minutes: 8,
      created_at: new Date(now - 7 * day).toISOString(),
      called_at: new Date(now - 7 * day + 8 * min).toISOString(),
      completed_at: new Date(now - 7 * day + 14 * min).toISOString(),
    },
    {
      id: "vis-history-2",
      patient_id: "pat-lakshmi",
      token_number: "T-019",
      priority: "normal",
      status: "completed",
      symptoms: "Follow-up lab review for HbA1c",
      doctor_notes: "HbA1c 6.7%. Stable glycemic control. Continue medication.",
      prescription: "Tab. Metformin 500mg BD after meals (30 days)",
      wait_minutes: 6,
      created_at: new Date(now - 3 * day).toISOString(),
      called_at: new Date(now - 3 * day + 6 * min).toISOString(),
      completed_at: new Date(now - 3 * day + 11 * min).toISOString(),
    },
    {
      id: "vis-1",
      patient_id: "pat-lakshmi",
      token_number: "T-001",
      priority: "normal",
      status: "serving",
      symptoms: "BP follow-up and mild knee pain",
      doctor_notes: null,
      prescription: null,
      wait_minutes: 4,
      created_at: new Date(now - 14 * min).toISOString(),
      called_at: new Date(now - 3 * min).toISOString(),
      completed_at: null,
    },
    {
      id: "vis-2",
      patient_id: "pat-arjun",
      token_number: "T-002",
      priority: "normal",
      status: "waiting",
      symptoms: "Fever and sore throat for 2 days",
      doctor_notes: null,
      prescription: null,
      wait_minutes: 0,
      created_at: new Date(now - 11 * min).toISOString(),
      called_at: null,
      completed_at: null,
    },
    {
      id: "vis-3",
      patient_id: "pat-priya",
      token_number: "T-003",
      priority: "followup",
      status: "waiting",
      symptoms: "Prescription refill (thyroid)",
      doctor_notes: null,
      prescription: null,
      wait_minutes: 0,
      created_at: new Date(now - 8 * min).toISOString(),
      called_at: null,
      completed_at: null,
    },
    {
      id: "vis-4",
      patient_id: "pat-ramesh",
      token_number: "T-004",
      priority: "normal",
      status: "waiting",
      symptoms: "Persistent cough & fatigue",
      doctor_notes: null,
      prescription: null,
      wait_minutes: 0,
      created_at: new Date(now - 5 * min).toISOString(),
      called_at: null,
      completed_at: null,
    },
    {
      id: "vis-5",
      patient_id: "pat-meera",
      token_number: "T-005",
      priority: "normal",
      status: "waiting",
      symptoms: "Annual diabetic screening",
      doctor_notes: null,
      prescription: null,
      wait_minutes: 0,
      created_at: new Date(now - 2 * min).toISOString(),
      called_at: null,
      completed_at: null,
    },
  ];

  window.localStorage.setItem(LS_PATIENTS, JSON.stringify(patients));
  window.localStorage.setItem(LS_VISITS, JSON.stringify(visits));
  window.localStorage.setItem(
    LS_CLINIC,
    JSON.stringify(getDefaultClinicState())
  );
}

function readLocalPatients(): Patient[] {
  if (typeof window === "undefined") return [];
  seedLocalDemoData();
  try {
    return JSON.parse(window.localStorage.getItem(LS_PATIENTS) ?? "[]");
  } catch {
    return [];
  }
}

function writeLocalPatients(patients: Patient[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LS_PATIENTS, JSON.stringify(patients));
}

function readLocalVisits(): Visit[] {
  if (typeof window === "undefined") return [];
  seedLocalDemoData();
  try {
    const visits: Visit[] = JSON.parse(
      window.localStorage.getItem(LS_VISITS) ?? "[]"
    );
    const patients = readLocalPatients();
    const map = new Map(patients.map((p) => [p.id, p]));
    return visits.map((v) => ({ ...v, patient: map.get(v.patient_id) }));
  } catch {
    return [];
  }
}

function writeLocalVisits(visits: Visit[]) {
  if (typeof window === "undefined") return;
  const stripped = visits.map((v) => {
    const copy = { ...v };
    delete copy.patient;
    return copy;
  });
  window.localStorage.setItem(LS_VISITS, JSON.stringify(stripped));
}

function readLocalClinicState(): ClinicState {
  if (typeof window === "undefined") return getDefaultClinicState();
  seedLocalDemoData();
  try {
    return JSON.parse(
      window.localStorage.getItem(LS_CLINIC) ??
        JSON.stringify(getDefaultClinicState())
    );
  } catch {
    return getDefaultClinicState();
  }
}

function writeLocalClinicState(state: ClinicState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LS_CLINIC, JSON.stringify(state));
}

function broadcastLocalChange(type: string) {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent("medipulse-sync", { detail: { type } }));
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(BROADCAST_CHANNEL);
      ch.postMessage({ type, ts: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore broadcast errors on restricted browsers
  }
}

function computeNextToken(existing: Visit[], priority: Priority): string {
  const prefix = priority === "emergency" ? "E" : "T";
  let maxNum = 0;
  for (const v of existing) {
    if (v.token_number.startsWith(`${prefix}-`)) {
      const num = parseInt(v.token_number.slice(2), 10);
      if (Number.isFinite(num) && num > maxNum) maxNum = num;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, "0")}`;
}

export function getBackendMode(): "supabase" | "local-demo" {
  return isSupabaseConfigured ? "supabase" : "local-demo";
}

export async function fetchClinicSnapshot(): Promise<{
  visits: Visit[];
  clinicState: ClinicState;
}> {
  const supabase = getSupabaseClient();
  if (supabase && (typeof navigator === "undefined" || navigator.onLine)) {
    try {
      const [visitsRes, stateRes] = await Promise.all([
        supabase
          .from("visits")
          .select("*, patient:patients(*)")
          .order("created_at", { ascending: true }),
        supabase.from("clinic_state").select("*").eq("id", 1).maybeSingle(),
      ]);

      if (!visitsRes.error && visitsRes.data) {
        const visits = visitsRes.data as Visit[];
        const clinicState =
          (stateRes.data as ClinicState | null) ?? getDefaultClinicState();
        return { visits, clinicState };
      }
    } catch {
      // Fall through to local offline cache
    }
  }

  return {
    visits: readLocalVisits(),
    clinicState: readLocalClinicState(),
  };
}

export async function lookupPatientByPhone(
  rawPhone: string
): Promise<{ patient: Patient | null; history: Visit[] }> {
  const phone = rawPhone.replace(/\D/g, "").slice(-10);
  if (phone.length < 6) return { patient: null, history: [] };

  const supabase = getSupabaseClient();
  if (supabase && (typeof navigator === "undefined" || navigator.onLine)) {
    try {
      const { data: patient } = await supabase
        .from("patients")
        .select("*")
        .eq("phone", phone)
        .maybeSingle();

      if (patient) {
        const { data: history } = await supabase
          .from("visits")
          .select("*")
          .eq("patient_id", patient.id)
          .order("created_at", { ascending: false });
        return {
          patient: patient as Patient,
          history: (history as Visit[]) ?? [],
        };
      }
    } catch {
      // Fallback to local
    }
  }

  const patients = readLocalPatients();
  const patient =
    patients.find((p) => p.phone.replace(/\D/g, "").endsWith(phone)) ?? null;
  if (!patient) return { patient: null, history: [] };
  const history = readLocalVisits()
    .filter((v) => v.patient_id === patient.id)
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  return { patient, history };
}

export async function bookToken(
  payload: BookTokenPayload
): Promise<{ visit: Visit; patient: Patient; offlineQueued: boolean }> {
  const cleanPhone = payload.phone.replace(/\D/g, "").slice(-10) || payload.phone.trim();
  const isOffline =
    typeof navigator !== "undefined" && !navigator.onLine;

  const supabase = getSupabaseClient();
  if (supabase && !isOffline) {
    try {
      // Upsert patient by phone
      const { data: existingPatient } = await supabase
        .from("patients")
        .select("*")
        .eq("phone", cleanPhone)
        .maybeSingle();

      let patient: Patient;
      if (existingPatient) {
        const { data: updated, error: updErr } = await supabase
          .from("patients")
          .update({
            name: payload.name || existingPatient.name,
            age: payload.age ?? existingPatient.age,
            email: payload.email || existingPatient.email,
            preferred_lang:
              payload.preferred_lang || existingPatient.preferred_lang,
          })
          .eq("id", existingPatient.id)
          .select("*")
          .single();
        if (updErr) throw updErr;
        patient = updated as Patient;
      } else {
        const { data: inserted, error: insErr } = await supabase
          .from("patients")
          .insert({
            phone: cleanPhone,
            name: payload.name,
            age: payload.age ?? null,
            email: payload.email ?? null,
            preferred_lang: payload.preferred_lang ?? "en",
          })
          .select("*")
          .single();
        if (insErr) throw insErr;
        patient = inserted as Patient;
      }

      const { data: allVisits } = await supabase
        .from("visits")
        .select("token_number, priority, status, created_at");

      const tokenNumber = computeNextToken(
        (allVisits as Visit[]) ?? [],
        payload.priority
      );

      const { data: visit, error: visitErr } = await supabase
        .from("visits")
        .insert({
          patient_id: patient.id,
          token_number: tokenNumber,
          priority: payload.priority,
          status: "waiting",
          symptoms: payload.symptoms ?? null,
          wait_minutes: 0,
        })
        .select("*, patient:patients(*)")
        .single();

      if (visitErr) throw visitErr;

      if (payload.priority === "emergency") {
        await triggerEmergencyClinicFlag(20);
      }

      broadcastLocalChange("visit_created");
      return { visit: visit as Visit, patient, offlineQueued: false };
    } catch {
      // Fall back to offline queue / local store gracefully
    }
  }

  // Local demo or offline fallback
  const patients = readLocalPatients();
  let patient = patients.find((p) => p.phone === cleanPhone);
  if (patient) {
    patient = {
      ...patient,
      name: payload.name || patient.name,
      age: payload.age ?? patient.age,
      email: payload.email ?? patient.email,
      preferred_lang: payload.preferred_lang ?? patient.preferred_lang,
    };
    writeLocalPatients(
      patients.map((p) => (p.id === patient!.id ? patient! : p))
    );
  } else {
    patient = {
      id: uid(),
      phone: cleanPhone,
      name: payload.name,
      age: payload.age ?? null,
      email: payload.email ?? null,
      preferred_lang: payload.preferred_lang ?? "en",
      created_at: new Date().toISOString(),
    };
    patients.push(patient);
    writeLocalPatients(patients);
  }

  const visits = readLocalVisits();
  const tokenNumber = isOffline
    ? generateOfflineTokenNumber(payload.priority)
    : computeNextToken(visits, payload.priority);

  const newVisit: Visit = {
    id: uid(),
    patient_id: patient.id,
    token_number: tokenNumber,
    priority: payload.priority,
    status: "waiting",
    symptoms: payload.symptoms ?? null,
    doctor_notes: null,
    prescription: null,
    wait_minutes: 0,
    created_at: new Date().toISOString(),
    called_at: null,
    completed_at: null,
    patient,
  };

  visits.push(newVisit);
  writeLocalVisits(visits);

  if (payload.priority === "emergency") {
    const clinic = readLocalClinicState();
    writeLocalClinicState({
      ...clinic,
      emergency_active: true,
      emergency_delay_mins: Math.max(15, clinic.emergency_delay_mins + 20),
      updated_at: new Date().toISOString(),
    });
  }

  if (isOffline) {
    await enqueueOfflineBooking({
      localId: newVisit.id,
      tokenNumber,
      payload,
      createdAt: newVisit.created_at,
      synced: false,
    });
  }

  broadcastLocalChange("visit_created");
  return { visit: newVisit, patient, offlineQueued: isOffline };
}

export async function syncPendingOfflineBookings(): Promise<number> {
  if (!isSupabaseConfigured) return 0;
  if (typeof navigator !== "undefined" && !navigator.onLine) return 0;

  const pending = await getPendingOfflineBookings();
  if (pending.length === 0) return 0;

  let syncedCount = 0;
  for (const item of pending) {
    try {
      await bookToken(item.payload);
      await removeOfflineBooking(item.localId);
      syncedCount += 1;
    } catch {
      break;
    }
  }
  return syncedCount;
}

export async function triggerEmergencyClinicFlag(
  addDelayMins = 20
): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase && (typeof navigator === "undefined" || navigator.onLine)) {
    const { data: state } = await supabase
      .from("clinic_state")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    const currentDelay = Number(state?.emergency_delay_mins ?? 0);
    await supabase
      .from("clinic_state")
      .update({
        emergency_active: true,
        emergency_delay_mins: currentDelay === 0 ? addDelayMins : currentDelay + addDelayMins,
      })
      .eq("id", 1);
    broadcastLocalChange("emergency");
    return;
  }

  const local = readLocalClinicState();
  writeLocalClinicState({
    ...local,
    emergency_active: true,
    emergency_delay_mins:
      local.emergency_delay_mins === 0
        ? addDelayMins
        : local.emergency_delay_mins + addDelayMins,
    updated_at: new Date().toISOString(),
  });
  broadcastLocalChange("emergency");
}

export async function clearEmergencyBanner(): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase && (typeof navigator === "undefined" || navigator.onLine)) {
    await supabase
      .from("clinic_state")
      .update({ emergency_active: false, emergency_delay_mins: 0 })
      .eq("id", 1);
    broadcastLocalChange("clinic_state");
    return;
  }

  const local = readLocalClinicState();
  writeLocalClinicState({
    ...local,
    emergency_active: false,
    emergency_delay_mins: 0,
    updated_at: new Date().toISOString(),
  });
  broadcastLocalChange("clinic_state");
}

export async function toggleClinicPause(paused: boolean): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase && (typeof navigator === "undefined" || navigator.onLine)) {
    await supabase
      .from("clinic_state")
      .update({ is_paused: paused })
      .eq("id", 1);
    broadcastLocalChange("clinic_state");
    return;
  }

  const local = readLocalClinicState();
  writeLocalClinicState({
    ...local,
    is_paused: paused,
    updated_at: new Date().toISOString(),
  });
  broadcastLocalChange("clinic_state");
}

export async function callNextPatient(): Promise<Visit | null> {
  const { visits } = await fetchClinicSnapshot();
  const waiting = sortQueueByPriority(
    visits.filter((v) => v.status === "waiting")
  );
  if (waiting.length === 0) return null;

  const next = waiting[0];
  const nowIso = new Date().toISOString();
  const waitMins = Math.max(
    0,
    Math.round((Date.now() - new Date(next.created_at).getTime()) / 60_000)
  );

  const supabase = getSupabaseClient();
  if (supabase && (typeof navigator === "undefined" || navigator.onLine)) {
    // Move any currently serving back to completed? Leave caller to decide, or update next directly
    const { data, error } = await supabase
      .from("visits")
      .update({
        status: "serving" as VisitStatus,
        called_at: nowIso,
        wait_minutes: waitMins,
      })
      .eq("id", next.id)
      .select("*, patient:patients(*)")
      .single();

    if (!error && data) {
      broadcastLocalChange("call_next");
      return data as Visit;
    }
  }

  const localVisits = readLocalVisits().map((v) =>
    v.id === next.id
      ? {
          ...v,
          status: "serving" as VisitStatus,
          called_at: nowIso,
          wait_minutes: waitMins,
        }
      : v
  );
  writeLocalVisits(localVisits);
  broadcastLocalChange("call_next");
  return localVisits.find((v) => v.id === next.id) ?? null;
}

export async function completeVisitAndCallNext(params: {
  visitId: string;
  doctorNotes: string;
  prescription: string;
}): Promise<{ completedVisit: Visit | null; nextVisit: Visit | null }> {
  const { visits, clinicState } = await fetchClinicSnapshot();
  const current = visits.find((v) => v.id === params.visitId) ?? null;
  const nowIso = new Date().toISOString();

  const recentDurations = visits
    .filter((v) => v.status === "completed" && v.called_at && v.completed_at)
    .slice(-3)
    .map((v) =>
      Math.max(
        1,
        Math.round(
          (new Date(v.completed_at!).getTime() -
            new Date(v.called_at!).getTime()) /
            60_000
        )
      )
    );

  if (current?.called_at) {
    recentDurations.push(
      Math.max(
        1,
        Math.round((Date.now() - new Date(current.called_at).getTime()) / 60_000)
      )
    );
  }

  const newAvg = computeRollingAvgConsultMins(
    recentDurations,
    Number(clinicState.avg_consult_mins) || 6
  );

  const supabase = getSupabaseClient();
  if (supabase && (typeof navigator === "undefined" || navigator.onLine)) {
    let completedVisit: Visit | null = null;
    if (current) {
      const { data } = await supabase
        .from("visits")
        .update({
          status: "completed" as VisitStatus,
          doctor_notes: params.doctorNotes,
          prescription: params.prescription,
          completed_at: nowIso,
        })
        .eq("id", current.id)
        .select("*, patient:patients(*)")
        .single();
      completedVisit = (data as Visit) ?? null;
    }

    const remainingWaiting = sortQueueByPriority(
      visits.filter((v) => v.status === "waiting" && v.id !== current?.id)
    );
    const hasEmergencyRemaining = remainingWaiting.some(
      (v) => v.priority === "emergency"
    );

    await supabase
      .from("clinic_state")
      .update({
        avg_consult_mins: newAvg,
        emergency_active: hasEmergencyRemaining,
        emergency_delay_mins: hasEmergencyRemaining
          ? clinicState.emergency_delay_mins
          : 0,
      })
      .eq("id", 1);

    const nextVisit = await callNextPatient();
    broadcastLocalChange("complete_and_next");
    return { completedVisit, nextVisit };
  }

  // Local mode
  let localVisits = readLocalVisits().map((v) =>
    v.id === params.visitId
      ? {
          ...v,
          status: "completed" as VisitStatus,
          doctor_notes: params.doctorNotes,
          prescription: params.prescription,
          completed_at: nowIso,
        }
      : v
  );

  const completedVisit =
    localVisits.find((v) => v.id === params.visitId) ?? null;
  const remainingWaiting = sortQueueByPriority(
    localVisits.filter((v) => v.status === "waiting")
  );
  let nextVisit: Visit | null = null;

  if (remainingWaiting.length > 0) {
    const next = remainingWaiting[0];
    const waitMins = Math.max(
      0,
      Math.round((Date.now() - new Date(next.created_at).getTime()) / 60_000)
    );
    localVisits = localVisits.map((v) =>
      v.id === next.id
        ? {
            ...v,
            status: "serving" as VisitStatus,
            called_at: nowIso,
            wait_minutes: waitMins,
          }
        : v
    );
    nextVisit = localVisits.find((v) => v.id === next.id) ?? null;
  }

  writeLocalVisits(localVisits);

  const hasEmergency =
    nextVisit?.priority === "emergency" ||
    remainingWaiting.some((v) => v.priority === "emergency");
  writeLocalClinicState({
    ...clinicState,
    avg_consult_mins: newAvg,
    emergency_active: hasEmergency,
    emergency_delay_mins: hasEmergency ? clinicState.emergency_delay_mins : 0,
    updated_at: nowIso,
  });

  broadcastLocalChange("complete_and_next");
  return { completedVisit, nextVisit };
}

export async function skipVisitAndCallNext(
  visitId: string
): Promise<Visit | null> {
  const supabase = getSupabaseClient();
  if (supabase && (typeof navigator === "undefined" || navigator.onLine)) {
    await supabase
      .from("visits")
      .update({
        status: "skipped" as VisitStatus,
        completed_at: new Date().toISOString(),
      })
      .eq("id", visitId);
    const next = await callNextPatient();
    broadcastLocalChange("skip");
    return next;
  }

  const localVisits = readLocalVisits().map((v) =>
    v.id === visitId
      ? {
          ...v,
          status: "skipped" as VisitStatus,
          completed_at: new Date().toISOString(),
        }
      : v
  );
  writeLocalVisits(localVisits);
  const next = await callNextPatient();
  broadcastLocalChange("skip");
  return next;
}

export async function fetchPatientHistory(
  patientId: string,
  excludeVisitId?: string
): Promise<Visit[]> {
  const supabase = getSupabaseClient();
  if (supabase && (typeof navigator === "undefined" || navigator.onLine)) {
    const { data } = await supabase
      .from("visits")
      .select("*")
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false });
    return ((data as Visit[]) ?? []).filter((v) => v.id !== excludeVisitId);
  }

  return readLocalVisits()
    .filter((v) => v.patient_id === patientId && v.id !== excludeVisitId)
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
}

export function subscribeToQueueChanges(onChange: () => void): () => void {
  const supabase = getSupabaseClient();
  let channelCleanup = () => {};

  if (supabase) {
    const channel = supabase
      .channel("medipulse-live-queue")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "visits" },
        () => onChange()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "clinic_state" },
        () => onChange()
      )
      .subscribe();

    channelCleanup = () => {
      supabase.removeChannel(channel);
    };
  }

  const handleCustom = () => onChange();
  const handleStorage = (e: StorageEvent) => {
    if (
      e.key === LS_VISITS ||
      e.key === LS_CLINIC ||
      e.key === LS_PATIENTS
    ) {
      onChange();
    }
  };

  let bc: BroadcastChannel | null = null;
  if (typeof window !== "undefined") {
    window.addEventListener("medipulse-sync", handleCustom);
    window.addEventListener("storage", handleStorage);
    if ("BroadcastChannel" in window) {
      bc = new BroadcastChannel(BROADCAST_CHANNEL);
      bc.onmessage = () => onChange();
    }
  }

  return () => {
    channelCleanup();
    if (typeof window !== "undefined") {
      window.removeEventListener("medipulse-sync", handleCustom);
      window.removeEventListener("storage", handleStorage);
    }
    if (bc) bc.close();
  };
}
