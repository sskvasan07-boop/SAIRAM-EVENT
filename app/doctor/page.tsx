"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  SkipForward,
  PauseCircle,
  PlayCircle,
  PhoneCall,
  History,
  FileText,
  Mail,
  Users,
  Stethoscope,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { PinGate } from "@/components/PinGate";
import { EmergencyBanner } from "@/components/EmergencyBanner";
import { PriorityBadge } from "@/components/PriorityBadge";
import {
  callNextPatient,
  completeVisitAndCallNext,
  fetchPatientHistory,
  skipVisitAndCallNext,
  toggleClinicPause,
} from "@/lib/queue-service";
import { sortQueueByPriority } from "@/lib/eta";
import type { Visit } from "@/lib/types";

const DOCTOR_PIN = process.env.NEXT_PUBLIC_DOCTOR_PIN || "1234";

function DoctorWorkspace() {
  const { visits, clinicState, refreshQueue, t, setDbError } = useApp();
  const [doctorNotes, setDoctorNotes] = useState("");
  const [prescription, setPrescription] = useState("");
  const [nextVisitSummary, setNextVisitSummary] = useState(
    "Return in 7 days or earlier if symptoms worsen."
  );
  const [history, setHistory] = useState<Visit[]>([]);
  const [busy, setBusy] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  const serving = useMemo(
    () => visits.find((v) => v.status === "serving") ?? null,
    [visits]
  );

  const waiting = useMemo(
    () => sortQueueByPriority(visits.filter((v) => v.status === "waiting")),
    [visits]
  );

  // Load past visit history whenever the current patient changes
  useEffect(() => {
    if (!serving?.patient_id) {
      setHistory([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const h = await fetchPatientHistory(serving.patient_id, serving.id);
      if (!cancelled) setHistory(h);
    })();
    return () => {
      cancelled = true;
    };
  }, [serving?.id, serving?.patient_id]);

  const handleCallNext = async () => {
    setBusy(true);
    setStatusBanner(null);
    try {
      const next = await callNextPatient();
      await refreshQueue();
      setStatusBanner({
        kind: "ok",
        text: next
          ? `Now calling Token ${next.token_number} (${next.patient?.name ?? "Patient"}).`
          : t.queueClear,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDbError(msg);
      setStatusBanner({ kind: "error", text: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteAndSendPdf = async () => {
    if (!serving) {
      await handleCallNext();
      return;
    }
    setBusy(true);
    setStatusBanner(null);
    try {
      const { completedVisit, nextVisit } = await completeVisitAndCallNext({
        visitId: serving.id,
        doctorNotes: doctorNotes.trim() || "Consultation completed.",
        prescription: prescription.trim() || "No medications prescribed.",
      });

      let pdfMsg = "";
      let pdfFailed = false;
      if (completedVisit) {
        const patientEmail =
          completedVisit.patient?.email || serving.patient?.email || "";
        const patientName =
          completedVisit.patient?.name || serving.patient?.name || "Patient";
        try {
          const res = await fetch("/api/send-visit-pdf", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              patientName,
              patientEmail,
              patientPhone:
                completedVisit.patient?.phone || serving.patient?.phone || "",
              patientAge:
                completedVisit.patient?.age ?? serving.patient?.age ?? null,
              tokenNumber: completedVisit.token_number,
              priority: completedVisit.priority,
              symptoms: completedVisit.symptoms ?? "",
              arrivalTime: new Date(completedVisit.created_at).toLocaleString(),
              consultationTime: new Date().toLocaleString(),
              waitMinutes: completedVisit.wait_minutes ?? 0,
              doctorNotes: doctorNotes.trim() || "Consultation completed.",
              prescription:
                prescription.trim() || "No medications prescribed.",
              nextVisitSummary,
            }),
          });
          const data = (await res.json()) as {
            success?: boolean;
            message?: string;
            error?: string;
            mode?: string;
          };
          if (!res.ok || data.success === false) {
            pdfFailed = true;
            pdfMsg = data.message || data.error || "SMTP delivery failed.";
          } else {
            pdfMsg = data.message || "PDF generated.";
          }
        } catch (emailErr) {
          pdfFailed = true;
          pdfMsg =
            emailErr instanceof Error
              ? emailErr.message
              : "PDF endpoint unavailable.";
        }
      }

      setDoctorNotes("");
      setPrescription("");
      await refreshQueue();
      setStatusBanner({
        kind: pdfFailed ? "error" : "ok",
        text: `Completed ${serving.token_number}. ${pdfMsg} ${
          nextVisit ? `Now serving ${nextVisit.token_number}.` : t.queueClear
        }`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDbError(msg);
      setStatusBanner({ kind: "error", text: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleSkip = async () => {
    if (!serving) return;
    setBusy(true);
    setStatusBanner(null);
    try {
      const next = await skipVisitAndCallNext(serving.id);
      await refreshQueue();
      setDoctorNotes("");
      setPrescription("");
      setStatusBanner({
        kind: "ok",
        text: `Skipped ${serving.token_number}. ${
          next ? `Now serving ${next.token_number}.` : t.queueClear
        }`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDbError(msg);
      setStatusBanner({ kind: "error", text: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePause = async () => {
    try {
      await toggleClinicPause(!clinicState.is_paused);
      await refreshQueue();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDbError(msg);
      setStatusBanner({ kind: "error", text: msg });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Stethoscope className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {t.doctorTitle}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t.doctorSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Users className="h-4 w-4 text-teal-600" />
            {waiting.length} {t.waiting}
          </span>
          <button
            type="button"
            onClick={handleTogglePause}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              clinicState.is_paused
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
            }`}
          >
            {clinicState.is_paused ? (
              <>
                <PlayCircle className="h-4 w-4" />
                {t.resumeClinic}
              </>
            ) : (
              <>
                <PauseCircle className="h-4 w-4" />
                {t.pauseClinic}
              </>
            )}
          </button>
        </div>
      </div>

      <EmergencyBanner />

      {statusBanner && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            statusBanner.kind === "error"
              ? "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
              : "border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
          }`}
        >
          <Mail className="h-4 w-4 shrink-0" />
          <span className="break-words">{statusBanner.text}</span>
        </div>
      )}

      {/* Giant Primary Action Bar */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <button
          type="button"
          disabled={busy || waiting.length === 0}
          onClick={handleCallNext}
          className="flex items-center justify-center gap-2.5 rounded-2xl bg-slate-900 px-6 py-5 text-lg font-extrabold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600"
        >
          <PhoneCall className="h-6 w-6" />
          {t.callNext}
        </button>

        <button
          type="button"
          disabled={busy || (!serving && waiting.length === 0)}
          onClick={handleCompleteAndSendPdf}
          className="flex items-center justify-center gap-2.5 rounded-2xl bg-teal-600 px-6 py-5 text-lg font-extrabold text-white shadow-md shadow-teal-600/25 transition hover:bg-teal-700 active:scale-[0.99] disabled:opacity-50 lg:col-span-2"
        >
          <CheckCircle2 className="h-6 w-6" />
          {t.completeAndSendPdf}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Current Patient + Consultation Notes */}
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-teal-600 dark:text-teal-400">
                  {t.activeConsultation}
                </p>
                <div className="mt-1 flex items-center gap-3">
                  <span className="text-4xl font-black text-slate-900 dark:text-white">
                    {serving ? serving.token_number : "None"}
                  </span>
                  {serving && <PriorityBadge priority={serving.priority} />}
                </div>
              </div>

              {serving && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSkip}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
                >
                  <SkipForward className="h-4 w-4" />
                  {t.skipNoShow}
                </button>
              )}
            </div>

            {serving ? (
              <div className="mt-4 space-y-4">
                <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-2 dark:bg-slate-800/60">
                  <div>
                    <span className="text-xs text-slate-500">Patient Name</span>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {serving.patient?.name ?? "Unknown"}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Age / Phone</span>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {serving.patient?.age ?? "—"} yrs •{" "}
                      {serving.patient?.phone ?? "—"}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">
                      Email (for PDF summary)
                    </span>
                    <p className="truncate font-semibold text-slate-700 dark:text-slate-200">
                      {serving.patient?.email || "Not provided"}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Symptoms</span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      {serving.symptoms || "None recorded"}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600 dark:text-slate-300">
                    <FileText className="h-4 w-4 text-teal-600" />
                    Clinical Notes &amp; Diagnosis
                  </label>
                  <textarea
                    rows={3}
                    value={doctorNotes}
                    onChange={(e) => setDoctorNotes(e.target.value)}
                    placeholder="Enter vitals, observations, diagnosis..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600 dark:text-slate-300">
                    Prescription (Rx)
                  </label>
                  <textarea
                    rows={3}
                    value={prescription}
                    onChange={(e) => setPrescription(e.target.value)}
                    placeholder="e.g. Tab. Paracetamol 500mg TDS x 3 days"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600 dark:text-slate-300">
                    Next Visit Summary
                  </label>
                  <input
                    type="text"
                    value={nextVisitSummary}
                    onChange={(e) => setNextVisitSummary(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                No patient currently in room. Tap{" "}
                <strong>CALL NEXT</strong> to bring in the next token.
              </div>
            )}
          </div>
        </div>

        {/* Full Past Visit History + Up Next */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <History className="h-5 w-5 text-teal-600" />
              {t.pastVisitHistory}
            </h2>

            {history.length > 0 ? (
              <div className="space-y-3">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-teal-700 dark:text-teal-300">
                        {h.token_number} ({h.status})
                      </span>
                      <span className="text-xs text-slate-500">
                        {new Date(h.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    {h.symptoms && (
                      <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-200">
                        <strong>Symptoms:</strong> {h.symptoms}
                      </p>
                    )}
                    {h.doctor_notes && (
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        <strong>Notes:</strong> {h.doctor_notes}
                      </p>
                    )}
                    {h.prescription && (
                      <p className="mt-1 whitespace-pre-line rounded-lg bg-white p-2 font-mono text-xs text-teal-800 dark:bg-slate-900 dark:text-teal-300">
                        {h.prescription}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No previous visits found for this patient.
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">
              {t.upNextInQueue} ({waiting.length})
            </h2>
            <div className="space-y-2">
              {waiting.slice(0, 5).map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm dark:bg-slate-800/60"
                >
                  <div>
                    <span className="font-black text-slate-900 dark:text-white">
                      {w.token_number}
                    </span>
                    <span className="ml-2 text-slate-600 dark:text-slate-300">
                      {w.patient?.name ?? "Patient"}
                    </span>
                  </div>
                  <PriorityBadge priority={w.priority} size="sm" />
                </div>
              ))}
              {waiting.length === 0 && (
                <p className="text-xs text-slate-500">Queue is empty.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DoctorPage() {
  return (
    <PinGate
      title="Doctor Portal"
      subtitle="Enter your clinic PIN to access consultation controls."
      expectedPin={DOCTOR_PIN}
      storageKey="medipulse_doctor_unlocked"
      demoHint={`Demo PIN: ${DOCTOR_PIN}`}
      accent="teal"
    >
      <DoctorWorkspace />
    </PinGate>
  );
}
