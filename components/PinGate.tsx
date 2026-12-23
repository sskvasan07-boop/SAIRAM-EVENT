"use client";

import { useEffect, useState } from "react";
import { Lock, Delete, ShieldCheck } from "lucide-react";

interface PinGateProps {
  title: string;
  subtitle: string;
  expectedPin: string;
  storageKey: string;
  demoHint: string;
  accent?: "teal" | "slate";
  children: React.ReactNode;
}

export function PinGate({
  title,
  subtitle,
  expectedPin,
  storageKey,
  demoHint,
  accent = "teal",
  children,
}: PinGateProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const ok = window.sessionStorage.getItem(storageKey) === "1";
    setUnlocked(ok);
    setChecked(true);
  }, [storageKey]);

  const submitPin = (value: string) => {
    if (value === expectedPin) {
      window.sessionStorage.setItem(storageKey, "1");
      setUnlocked(true);
      setError(null);
    } else {
      setError("Incorrect PIN. Please try again.");
      setPin("");
    }
  };

  const handleDigit = (d: string) => {
    if (pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    setError(null);
    if (next.length === expectedPin.length) {
      setTimeout(() => submitPin(next), 120);
    }
  };

  if (!checked) return null;

  if (unlocked) {
    return <>{children}</>;
  }

  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-12">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex flex-col items-center text-center">
          <div
            className={`mb-3 flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-sm ${
              accent === "teal" ? "bg-teal-600" : "bg-slate-800 dark:bg-teal-600"
            }`}
          >
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {title}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPin(pin);
          }}
          className="space-y-4"
        >
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, "").slice(0, 6));
              setError(null);
            }}
            placeholder="Enter PIN"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-center text-2xl font-bold tracking-[0.5em] text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />

          {error && (
            <p className="text-center text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="grid grid-cols-3 gap-2">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="h-12 rounded-xl border border-slate-200 bg-slate-50 text-lg font-semibold text-slate-900 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPin("")}
              className="h-12 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => handleDigit("0")}
              className="h-12 rounded-xl border border-slate-200 bg-slate-50 text-lg font-semibold text-slate-900 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setPin((p) => p.slice(0, -1))}
              className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              aria-label="Backspace"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 active:scale-[0.99]"
          >
            <ShieldCheck className="h-4 w-4" />
            Unlock Portal
          </button>
        </form>

        <p className="mt-4 rounded-lg bg-slate-100 px-3 py-2 text-center text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {demoHint}
        </p>
      </div>
    </div>
  );
}
