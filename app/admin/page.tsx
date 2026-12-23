"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Printer,
  QrCode,
  ShieldCheck,
  UserPlus,
  XCircle,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useApp } from "@/components/AppContext";
import { PinGate } from "@/components/PinGate";
import { EmergencyBanner } from "@/components/EmergencyBanner";
import { PriorityBadge } from "@/components/PriorityBadge";
import {
  bookToken,
  clearEmergencyBanner,
} from "@/lib/queue-service";
import { calculateWeightedEtas, sortQueueByPriority } from "@/lib/eta";
import type { Priority, Visit } from "@/lib/types";

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || "9999";

function AdminWorkspace() {
  const { visits, clinicState, refreshQueue, t, setDbError } = useApp();
  const [siteOrigin, setSiteOrigin] = useState(
    process.env.NEXT_PUBLIC_SITE_URL || "https://medipulse-queue.vercel.app"
  );
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [symptoms, setSymptoms] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [busy, setBusy] = useState(false);
  const [previewSlip, setPreviewSlip] = useState<Visit | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setSiteOrigin(window.location.origin);
    }
  }, []);

  const checkInUrl = `${siteOrigin}/checkin`;

  const activeQueue = useMemo(() => {
    const serving = visits.filter((v) => v.status === "serving");
    const waiting = sortQueueByPriority(
      visits.filter((v) => v.status === "waiting")
    );
    return [...serving, ...waiting];
  }, [visits]);

  const etaMap = useMemo(() => {
    const res = calculateWeightedEtas(
      visits.map((v) => ({
        token_number: v.token_number,
        priority: v.priority,
        status: v.status,
        created_at: v.created_at,
      })),
      [],
      Number(clinicState.avg_consult_mins) || 6
    );
    return new Map(res.queue_etas.map((e) => [e.token_number, e]));
  }, [visits, clinicState.avg_consult_mins]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  };

  const handleEmergencyJump = async () => {
    setBusy(true);
    try {
      const res = await bookToken({
        phone: `999${String(Date.now()).slice(-7)}`,
        name: name.trim() || "Emergency Triage Patient",
        age: age ? Number(age) : null,
        priority: "emergency",
        symptoms:
          symptoms.trim() || "Acute emergency — inserted at Position 0",
      });
      await refreshQueue();
      setPreviewSlip(res.visit);
      setName("");
      setPhone("");
      setAge("");
      setSymptoms("");
      showToast(
        `Emergency ${res.visit.token_number} inserted at Position 0! All ETAs recalculated.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDbError(msg);
      showToast(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleWalkInBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setBusy(true);
    try {
      const res = await bookToken({
        phone: phone.trim(),
        name: name.trim(),
        age: age ? Number(age) : null,
        priority,
        symptoms: symptoms.trim(),
      });
      await refreshQueue();
      setPreviewSlip(res.visit);
      setName("");
      setPhone("");
      setAge("");
      setSymptoms("");
      showToast(`Booked walk-in token ${res.visit.token_number}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDbError(msg);
      showToast(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleClearEmergency = async () => {
    try {
      await clearEmergencyBanner();
      await refreshQueue();
      showToast("Emergency banner cleared.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDbError(msg);
      showToast(msg);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-teal-600">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {t.adminTitle}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t.adminSubtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {clinicState.emergency_active && (
            <button
              type="button"
              onClick={handleClearEmergency}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <XCircle className="h-4 w-4" />
              {t.clearEmergencyBtn}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={handleEmergencyJump}
            className="inline-flex items-center gap-2 rounded-2xl bg-red-600 px-5 py-3 text-sm font-black uppercase tracking-wide text-white shadow-md shadow-red-600/30 transition hover:bg-red-700 active:scale-[0.98] disabled:opacity-60"
          >
            <AlertTriangle className="h-5 w-5" />
            {t.emergencyJumpBtn}
          </button>
        </div>
      </div>

      <EmergencyBanner />

      {toast && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
          {toast}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Permanent Clinic Check-In QR + Thermal Slip Preview */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <QrCode className="h-5 w-5 text-teal-600" />
              {t.permanentQrTitle}
            </div>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Print and mount at reception. Patients scan to open{" "}
              <code>/checkin</code>.
            </p>
            <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-4">
              <QRCodeSVG value={checkInUrl} size={172} />
            </div>
            <p className="mt-3 break-all rounded-lg bg-slate-50 px-3 py-1.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {checkInUrl}
            </p>
          </div>

          {previewSlip && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t.thermalSlipPreview}
                </h2>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-teal-600"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {t.printBtn}
                </button>
              </div>

              <div
                id="thermal-slip-print"
                className="rounded-xl border border-dashed border-slate-400 bg-white p-4 text-center font-mono text-xs text-black"
              >
                <p className="text-sm font-black">MEDIPULSE QUEUE</p>
                <p className="text-[10px]">
                  {process.env.NEXT_PUBLIC_CLINIC_NAME ||
                    "Government General Hospital"}
                </p>
                <hr className="my-2 border-dashed border-slate-400" />
                <p className="text-[10px] uppercase">Token Number</p>
                <p className="my-1 text-3xl font-black">
                  {previewSlip.token_number}
                </p>
                <p className="font-bold uppercase">{previewSlip.priority}</p>
                <p className="mt-1">{previewSlip.patient?.name}</p>
                <div className="my-3 flex justify-center">
                  <QRCodeSVG
                    value={`${siteOrigin}/?token=${previewSlip.token_number}`}
                    size={96}
                  />
                </div>
                <p className="text-[10px]">Scan QR to track live wait time</p>
                <p className="mt-1 text-[9px] text-slate-600">
                  Built by Team Ctrl + Alt + Defeat
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Walk-in Booking Form + Live Queue Table */}
        <div className="space-y-6 lg:col-span-8">
          <form
            onSubmit={handleWalkInBook}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <UserPlus className="h-5 w-5 text-teal-600" />
              {t.walkInTitle}
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Patient Full Name *"
                className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mobile Number *"
                className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Age"
                className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="normal">● Standard (6m base)</option>
                <option value="followup">▲ Follow-up (3m base)</option>
                <option value="emergency">◆ Emergency (Position 0)</option>
              </select>
            </div>

            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="Symptoms / triage note"
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-teal-700 disabled:opacity-60"
              >
                {t.issueTokenAndSlip}
              </button>
            </div>
          </form>

          {/* Live Queue List */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {t.liveActiveQueue} ({activeQueue.length})
              </h2>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Avg Consult: {clinicState.avg_consult_mins}m
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-3">Token</th>
                    <th className="py-2.5 pr-3">Patient</th>
                    <th className="py-2.5 pr-3">Priority</th>
                    <th className="py-2.5 pr-3">Status / ETA</th>
                    <th className="py-2.5 text-right">Slip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeQueue.map((item) => {
                    const eta = etaMap.get(item.token_number);
                    return (
                      <tr key={item.id}>
                        <td className="py-3 pr-3 font-black text-slate-900 dark:text-white">
                          {item.token_number}
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {item.patient?.name ?? "Patient"}
                          </p>
                          <p className="text-xs text-slate-500">
                            {item.symptoms || "OPD visit"}
                          </p>
                        </td>
                        <td className="py-3 pr-3">
                          <PriorityBadge priority={item.priority} size="sm" />
                        </td>
                        <td className="py-3 pr-3 text-xs font-bold">
                          {item.status === "serving" ? (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                              SERVING NOW
                            </span>
                          ) : (
                            <span className="text-slate-600 dark:text-slate-300">
                              Pos #{eta?.position ?? "-"} • ~
                              {eta?.eta_minutes ?? 0}m
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setPreviewSlip(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Slip
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {activeQueue.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-slate-500"
                      >
                        No active patients in queue.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <PinGate
      title="Admin & Triage Portal"
      subtitle="Enter the admin PIN to access emergency triage & QR controls."
      expectedPin={ADMIN_PIN}
      storageKey="medipulse_admin_unlocked"
      demoHint={`Demo PIN: ${ADMIN_PIN}`}
      accent="slate"
    >
      <AdminWorkspace />
    </PinGate>
  );
}
