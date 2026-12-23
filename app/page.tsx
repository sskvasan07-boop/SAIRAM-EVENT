"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  Clock,
  PlusCircle,
  Search,
  UserCheck,
  Users,
  ArrowRight,
  WifiOff,
  CheckCircle2,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { EmergencyBanner } from "@/components/EmergencyBanner";
import { PriorityBadge } from "@/components/PriorityBadge";
import { getEstimatedMinutesForToken, sortQueueByPriority } from "@/lib/eta";
import { lookupPatientByPhone } from "@/lib/queue-service";

export default function HomePage() {
  const { visits, clinicState, t, isOnline, lastSyncedMsg } = useApp();
  const [trackedToken, setTrackedToken] = useState("");
  const [activeTokenInput, setActiveTokenInput] = useState("");
  const [returningPhone, setReturningPhone] = useState("");
  const [returningLookupMsg, setReturningLookupMsg] = useState<string | null>(
    null
  );
  const [notifyArmed, setNotifyArmed] = useState(false);
  const notifiedRef = useRef(false);

  // Restore last tracked token from localStorage
  useEffect(() => {
    const saved = window.localStorage.getItem("medipulse_active_token");
    if (saved) {
      setTrackedToken(saved);
      setActiveTokenInput(saved);
    }
  }, []);

  const serving = useMemo(
    () => visits.find((v) => v.status === "serving") ?? null,
    [visits]
  );

  const waiting = useMemo(
    () => sortQueueByPriority(visits.filter((v) => v.status === "waiting")),
    [visits]
  );

  const trackedVisit = useMemo(() => {
    if (!trackedToken) return null;
    return (
      visits.find(
        (v) => v.token_number.toUpperCase() === trackedToken.toUpperCase()
      ) ?? null
    );
  }, [visits, trackedToken]);

  const etaInfo = useMemo(() => {
    if (!trackedVisit) return null;
    return getEstimatedMinutesForToken(
      visits,
      trackedVisit.token_number,
      clinicState.emergency_delay_mins,
      Number(clinicState.avg_consult_mins) || 6
    );
  }, [visits, trackedVisit, clinicState]);

  // Fire local browser notification when <= 3 patients away
  useEffect(() => {
    if (!notifyArmed || !etaInfo || !trackedVisit || notifiedRef.current) return;
    if (etaInfo.position >= 0 && etaInfo.position <= 3) {
      notifiedRef.current = true;
      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "granted") {
          new Notification("MediPulse Queue — Almost Your Turn!", {
            body: `Token ${trackedVisit.token_number}: ${
              etaInfo.position === 0
                ? "You are being called NOW!"
                : `Only ${etaInfo.position} patient(s) ahead (~${etaInfo.etaMinutes} mins).`
            }`,
            icon: "/icons/icon-192.svg",
          });
        }
      }
    }
  }, [notifyArmed, etaInfo, trackedVisit]);

  const handleEnableNotify = async () => {
    notifiedRef.current = false;
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        await Notification.requestPermission();
      }
    }
    setNotifyArmed(true);
  };

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = activeTokenInput.trim().toUpperCase();
    if (!cleaned) return;
    setTrackedToken(cleaned);
    window.localStorage.setItem("medipulse_active_token", cleaned);
    notifiedRef.current = false;
  };

  const handleReturningLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setReturningLookupMsg(null);
    const { patient, history } = await lookupPatientByPhone(returningPhone);
    if (!patient) {
      setReturningLookupMsg(
        "No existing record found. Please use Book New Token."
      );
      return;
    }
    const active = history.find(
      (v) => v.status === "waiting" || v.status === "serving"
    );
    if (active) {
      setTrackedToken(active.token_number);
      setActiveTokenInput(active.token_number);
      window.localStorage.setItem("medipulse_active_token", active.token_number);
      setReturningLookupMsg(
        `Welcome back, ${patient.name}! Tracking active token ${active.token_number}.`
      );
    } else {
      setReturningLookupMsg(
        `Welcome back, ${patient.name}! Redirecting to fast check-in...`
      );
      window.location.href = `/checkin?phone=${encodeURIComponent(
        patient.phone
      )}`;
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:py-8">
      {!isOnline && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0" />
          {t.offlineBadge}
        </div>
      )}

      {lastSyncedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {lastSyncedMsg}
        </div>
      )}

      <EmergencyBanner />

      {/* Hero Action Section */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Real-Time Outpatient Queue
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              {t.appName}
            </h1>
            <p className="mt-2 max-w-xl text-base text-slate-600 dark:text-slate-400">
              Skip crowded hospital corridors. Book your token, track your live
              position across 16 Indian languages, and receive instant turn
              alerts even offline.
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/checkin"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-teal-600 px-6 py-4 text-base font-bold text-white shadow-sm shadow-teal-600/20 transition hover:bg-teal-700 active:scale-[0.99]"
            >
              <PlusCircle className="h-5 w-5" />
              {t.bookNewToken}
            </Link>
            <Link
              href="/tv"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-6 py-4 text-base font-bold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              Corridor TV
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Returning Patient Quick Lookup */}
          <form
            onSubmit={handleReturningLookup}
            className="mt-6 rounded-2xl border border-slate-200/80 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50"
          >
            <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              <UserCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              {t.returningPatient}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="tel"
                value={returningPhone}
                onChange={(e) => setReturningPhone(e.target.value)}
                placeholder={t.enterPhone}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-700"
              >
                Lookup
              </button>
            </div>
            {returningLookupMsg && (
              <p className="mt-2 text-xs font-medium text-teal-700 dark:text-teal-300">
                {returningLookupMsg}
              </p>
            )}
          </form>
        </div>

        {/* Live Now Serving Card */}
        <div className="flex flex-col justify-between rounded-3xl border border-teal-200 bg-gradient-to-br from-teal-600 to-emerald-700 p-6 text-white shadow-md sm:p-8 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-widest text-teal-100">
              {t.nowServing}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <Users className="h-3.5 w-3.5" />
              {waiting.length} {t.waiting}
            </span>
          </div>

          <div className="my-6 text-center">
            <div className="text-6xl font-black tracking-tight sm:text-7xl">
              {serving ? serving.token_number : "—"}
            </div>
            {serving && (
              <div className="mt-3 flex flex-col items-center gap-2">
                <PriorityBadge priority={serving.priority} size="md" />
                <p className="text-sm font-medium text-teal-50">
                  {serving.patient?.name ?? "Patient in Consultation"}
                </p>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-black/15 p-4 backdrop-blur-sm">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-teal-100">
              {t.nextUp}
            </p>
            <div className="flex flex-wrap gap-2">
              {waiting.slice(0, 4).length > 0 ? (
                waiting.slice(0, 4).map((w) => (
                  <span
                    key={w.id}
                    className={`rounded-lg px-3 py-1.5 text-sm font-bold ${
                      w.priority === "emergency"
                        ? "bg-red-500 text-white"
                        : "bg-white/20 text-white"
                    }`}
                  >
                    {w.priority === "emergency"
                      ? "◆ "
                      : w.priority === "followup"
                      ? "▲ "
                      : "● "}
                    {w.token_number}
                  </span>
                ))
              ) : (
                <span className="text-xs text-teal-100">Queue is clear</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Personal Live Token Tracker */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Live Token Tracker
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Enter your token number to view real-time position & wait time.
            </p>
          </div>

          <form onSubmit={handleTrackSubmit} className="flex gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={activeTokenInput}
                onChange={(e) => setActiveTokenInput(e.target.value)}
                placeholder={t.searchToken}
                className="w-48 rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-3 text-sm font-semibold uppercase text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 sm:w-56 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-teal-700"
            >
              {t.trackToken}
            </button>
          </form>
        </div>

        {trackedVisit && etaInfo ? (
          <div className="mt-6 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-700 dark:bg-slate-800/60">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                {t.yourToken}
              </p>
              <p className="mt-1 text-3xl font-black text-slate-900 dark:text-white">
                {trackedVisit.token_number}
              </p>
              <div className="mt-2">
                <PriorityBadge priority={trackedVisit.priority} size="sm" />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                {t.queuePosition}
              </p>
              <p className="mt-1 text-3xl font-black text-teal-600 dark:text-teal-400">
                {trackedVisit.status === "serving"
                  ? "NOW"
                  : trackedVisit.status === "completed"
                  ? "DONE"
                  : trackedVisit.status === "skipped"
                  ? "SKIP"
                  : `#${etaInfo.position}`}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {trackedVisit.status === "waiting"
                  ? `${Math.max(0, etaInfo.position - 1)} ${t.patientsAhead}`
                  : t[trackedVisit.status]}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                {t.estimatedWait}
              </p>
              <p className="mt-1 flex items-baseline gap-1 text-3xl font-black text-slate-900 dark:text-white">
                <Clock className="mr-1 h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                {trackedVisit.status === "waiting" ? etaInfo.etaMinutes : 0}
                <span className="text-base font-semibold text-slate-500">
                  {t.minutes}
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Avg consult: {clinicState.avg_consult_mins} {t.minutes}
              </p>
            </div>

            <div className="flex flex-col justify-center">
              <button
                type="button"
                onClick={handleEnableNotify}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
                  notifyArmed
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                    : "bg-slate-900 text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-700"
                }`}
              >
                {notifyArmed ? (
                  <>
                    <BellRing className="h-4 w-4" />
                    {t.notificationsEnabled}
                  </>
                ) : (
                  <>
                    <Bell className="h-4 w-4" />
                    {t.notifyMe3Away}
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-5 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800/30 dark:text-slate-400">
            <span>
              Tip: Try tracking{" "}
              <button
                type="button"
                onClick={() => {
                  const sample = waiting[0]?.token_number || "T-002";
                  setActiveTokenInput(sample);
                  setTrackedToken(sample);
                }}
                className="font-bold text-teal-600 underline hover:text-teal-700 dark:text-teal-400"
              >
                {waiting[0]?.token_number || "T-002"}
              </button>{" "}
              to see live updates & accessibility badges.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <PriorityBadge priority="normal" size="sm" />
              <PriorityBadge priority="followup" size="sm" />
              <PriorityBadge priority="emergency" size="sm" />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
