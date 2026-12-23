"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Volume2,
  VolumeX,
  ArrowLeft,
  Clock,
  Globe,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { EmergencyBanner } from "@/components/EmergencyBanner";
import { PriorityBadge } from "@/components/PriorityBadge";
import { getLanguageMeta, LANGUAGES } from "@/lib/i18n";
import { sortQueueByPriority } from "@/lib/eta";
import type { LanguageCode } from "@/lib/types";

export default function TvDisplayPage() {
  const { visits, clinicState, t, lang, setLang } = useApp();
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [nowClock, setNowClock] = useState("");
  const lastSpokenRef = useRef<string>("");

  const serving = useMemo(
    () => visits.find((v) => v.status === "serving") ?? null,
    [visits]
  );

  const nextFour = useMemo(
    () =>
      sortQueueByPriority(visits.filter((v) => v.status === "waiting")).slice(
        0,
        4
      ),
    [visits]
  );

  const activeEmergency = useMemo(
    () =>
      visits.find(
        (v) =>
          v.priority === "emergency" &&
          (v.status === "serving" || v.status === "waiting")
      ) ?? null,
    [visits]
  );

  // Live wall clock
  useEffect(() => {
    const update = () => {
      setNowClock(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!voiceEnabled || typeof window === "undefined") return;
      if (!("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = getLanguageMeta(lang).speechLang;
        utter.rate = 0.92;
        utter.pitch = 1;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech synthesis errors on restricted TVs
      }
    },
    [voiceEnabled, lang]
  );

  // Announce whenever Now Serving changes or an emergency jumps the queue
  useEffect(() => {
    if (!serving) return;
    const key = `${serving.token_number}-${serving.status}-${
      activeEmergency?.token_number ?? ""
    }`;
    if (lastSpokenRef.current === key) return;
    lastSpokenRef.current = key;

    if (serving.priority === "emergency") {
      speak(
        t.emergencyAnnouncement(
          serving.token_number,
          Math.max(15, clinicState.emergency_delay_mins || 20)
        )
      );
    } else {
      speak(t.speechAnnouncement(serving.token_number));
    }
  }, [serving, activeEmergency, clinicState.emergency_delay_mins, speak, t]);

  return (
    <div className="flex min-h-[calc(100vh-52px)] flex-col bg-slate-950 text-white">
      {/* TV Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white">
            <Activity className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight">{t.appName}</h1>
            <p className="text-xs font-medium uppercase tracking-widest text-teal-400">
              Corridor Live Display
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 font-mono text-xl font-bold text-emerald-400 sm:flex">
            <Clock className="h-5 w-5" />
            {nowClock}
          </div>

          <div className="relative flex items-center">
            <Globe className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-400" />
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as LanguageCode)}
              aria-label="Select announcement language"
              className="rounded-xl border border-slate-700 bg-slate-800 py-2 pl-8 pr-3 text-sm font-semibold text-white outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (next && serving) {
                speak(t.speechAnnouncement(serving.token_number));
              }
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              voiceEnabled
                ? "bg-teal-600 text-white hover:bg-teal-700"
                : "bg-slate-800 text-slate-400 hover:bg-slate-700"
            }`}
          >
            {voiceEnabled ? (
              <Volume2 className="h-5 w-5" />
            ) : (
              <VolumeX className="h-5 w-5" />
            )}
            Voice {voiceEnabled ? "ON" : "OFF"}
          </button>

          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Exit
          </Link>
        </div>
      </div>

      {/* Flashing Red Emergency Banner */}
      <div className="px-6 pt-5">
        <EmergencyBanner large />
      </div>

      {/* Main High-Contrast Board */}
      <div className="grid flex-1 gap-6 p-6 lg:grid-cols-12">
        {/* Now Serving Spotlight */}
        <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-teal-500/50 bg-gradient-to-br from-slate-900 to-teal-950/60 p-8 text-center lg:col-span-7">
          <span className="rounded-full bg-teal-500/20 px-5 py-2 text-lg font-bold uppercase tracking-[0.2em] text-teal-300">
            {t.nowServing}
          </span>
          <div className="my-6 text-[7rem] font-black leading-none tracking-tight text-white sm:text-[9rem] xl:text-[11rem]">
            {serving ? serving.token_number : "—"}
          </div>
          {serving ? (
            <div className="flex flex-col items-center gap-3">
              <PriorityBadge priority={serving.priority} size="lg" />
              <p className="text-2xl font-semibold text-slate-200">
                {serving.patient?.name ?? "Proceed to Consultation Room 1"}
              </p>
            </div>
          ) : (
            <p className="text-xl text-slate-400">
              Waiting for Doctor to call next patient
            </p>
          )}
        </div>

        {/* Next 4 Tokens */}
        <div className="flex flex-col rounded-3xl border border-slate-800 bg-slate-900 p-6 lg:col-span-5">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-2xl font-black uppercase tracking-wide text-slate-100">
              {t.nextUp}
            </h2>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-bold uppercase text-teal-300">
              Next 4
            </span>
          </div>

          <div className="flex flex-1 flex-col gap-4">
            {nextFour.length > 0 ? (
              nextFour.map((item, idx) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between rounded-2xl border p-5 ${
                    item.priority === "emergency"
                      ? "border-red-500 bg-red-950/60"
                      : "border-slate-800 bg-slate-800/70"
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-lg font-black text-teal-400">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="text-4xl font-black tracking-tight text-white">
                        {item.token_number}
                      </p>
                      <p className="text-sm text-slate-400">
                        {item.patient?.name ?? "Waiting Patient"}
                      </p>
                    </div>
                  </div>
                  <PriorityBadge priority={item.priority} size="md" />
                </div>
              ))
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-700 text-lg text-slate-500">
                No more patients waiting
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
