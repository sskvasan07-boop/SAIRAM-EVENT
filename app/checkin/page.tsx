"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  History,
  UserCheck,
  ArrowLeft,
  Clock,
  WifiOff,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useApp } from "@/components/AppContext";
import { PriorityBadge } from "@/components/PriorityBadge";
import { bookToken, lookupPatientByPhone } from "@/lib/queue-service";
import type { Priority, Visit } from "@/lib/types";

function CheckInForm() {
  const searchParams = useSearchParams();
  const { t, lang, isOnline, setDbError } = useApp();

  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [email, setEmail] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [symptoms, setSymptoms] = useState("");
  const [history, setHistory] = useState<Visit[]>([]);
  const [prefilled, setPrefilled] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [issued, setIssued] = useState<{
    token: string;
    priority: Priority;
    name: string;
    offlineQueued: boolean;
  } | null>(null);

  useEffect(() => {
    const paramPhone = searchParams.get("phone");
    if (paramPhone) {
      setPhone(paramPhone);
    }
  }, [searchParams]);

  // Auto-lookup returning patient when 10 digits entered
  useEffect(() => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      setPrefilled(false);
      setHistory([]);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await lookupPatientByPhone(digits);
        if (cancelled) return;
        if (res.patient) {
          setName(res.patient.name);
          setAge(res.patient.age ? String(res.patient.age) : "");
          setEmail(res.patient.email ?? "");
          setHistory(res.history.filter((v) => v.status === "completed"));
          setPrefilled(true);
        } else {
          setPrefilled(false);
          setHistory([]);
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          setFormError(msg);
          setDbError(msg);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [phone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim() || !name.trim()) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const result = await bookToken({
        phone: phone.trim(),
        name: name.trim(),
        age: age ? Number(age) : null,
        email: email.trim() || null,
        preferred_lang: lang,
        priority,
        symptoms: symptoms.trim(),
      });
      window.localStorage.setItem(
        "medipulse_active_token",
        result.visit.token_number
      );
      setIssued({
        token: result.visit.token_number,
        priority: result.visit.priority,
        name: result.patient.name,
        offlineQueued: result.offlineQueued,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFormError(msg);
      setDbError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (issued) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col items-center px-4 py-10">
        <div className="w-full rounded-3xl border border-teal-200 bg-white p-7 text-center shadow-sm dark:border-teal-800 dark:bg-slate-900">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {t.tokenIssued}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {issued.name}
          </p>

          <div className="my-5 rounded-2xl bg-slate-50 p-5 dark:bg-slate-800">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
              {t.yourToken}
            </p>
            <p className="mt-1 text-5xl font-black tracking-tight text-teal-600 dark:text-teal-400">
              {issued.token}
            </p>
            <div className="mt-3 flex justify-center">
              <PriorityBadge priority={issued.priority} size="md" />
            </div>
            <div className="mt-4 flex justify-center rounded-xl bg-white p-3 dark:bg-slate-950">
              <QRCodeSVG
                value={`${
                  typeof window !== "undefined" ? window.location.origin : ""
                }/?token=${issued.token}`}
                size={120}
              />
            </div>
          </div>

          {issued.offlineQueued && (
            <div className="mb-4 flex items-center justify-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              <WifiOff className="h-4 w-4" />
              {t.savedOffline}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Link
              href="/"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-teal-700"
            >
              <Clock className="h-4 w-4" />
              {t.trackLiveBtn}
            </Link>
            <button
              type="button"
              onClick={() => {
                setIssued(null);
                setSymptoms("");
              }}
              className="w-full rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {t.checkInAnother}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-8">
      <Link
        href="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300"
      >
        <ArrowLeft className="h-4 w-4" />
        {t.backHome}
      </Link>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6">
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {t.checkInTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.checkInSubtitle}
          </p>
        </div>

        {formError && (
          <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-700 dark:bg-red-950/60 dark:text-red-200">
            {formError}
          </div>
        )}

        {!isOnline && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
            <WifiOff className="h-4 w-4 shrink-0" />
            {t.offlineBadge}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              {t.phone} *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 9876543210 (try returning demo)"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-base font-medium text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {prefilled && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="font-bold">{t.returningRecognized}</p>
                <p className="mt-0.5">
                  ({history.length}) — <strong>{t.getToken}</strong>
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              {t.patientName} *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-base text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                {t.age}
              </label>
              <input
                type="number"
                min={0}
                max={130}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="e.g. 42"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-base text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                {t.visitType}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-base text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="normal">● {t.priorityNormal}</option>
                <option value="followup">▲ {t.priorityFollowup}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              {t.email}
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com (optional)"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-base text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              {t.symptoms}
            </label>
            <textarea
              rows={2}
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="Fever, follow-up, prescription refill..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {history.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600 dark:text-slate-300">
                <History className="h-3.5 w-3.5" />
                Recent Visits
              </p>
              <div className="space-y-1.5">
                {history.slice(0, 2).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300"
                  >
                    <span className="truncate pr-2">
                      {h.token_number} — {h.symptoms || "OPD Visit"}
                    </span>
                    <span className="shrink-0 text-slate-400">
                      {new Date(h.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-teal-600 px-6 py-4 text-lg font-extrabold text-white shadow-sm shadow-teal-600/25 transition hover:bg-teal-700 active:scale-[0.99] disabled:opacity-60"
          >
            {submitting ? t.issuingToken : t.getToken}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function CheckInPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading check-in form...
        </div>
      }
    >
      <CheckInForm />
    </Suspense>
  );
}
