"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AlertTriangle, X } from "lucide-react";
import {
  getLanguageMeta,
  getTranslation,
  type TranslationDict,
} from "@/lib/i18n";
import {
  fetchClinicSnapshot,
  getBackendMode,
  subscribeToQueueChanges,
  syncPendingOfflineBookings,
} from "@/lib/queue-service";
import type { ClinicState, LanguageCode, Visit } from "@/lib/types";

interface AppContextValue {
  lang: LanguageCode;
  setLang: (code: LanguageCode) => void;
  t: TranslationDict;
  darkMode: boolean;
  toggleDarkMode: () => void;
  isOnline: boolean;
  backendMode: "supabase" | "local-demo";
  realtimeStatus: string;
  dbError: string | null;
  setDbError: (err: string | null) => void;
  visits: Visit[];
  clinicState: ClinicState;
  refreshQueue: () => Promise<void>;
  lastSyncedMsg: string | null;
}

const DEFAULT_CLINIC_STATE: ClinicState = {
  id: 1,
  is_paused: false,
  emergency_active: false,
  emergency_delay_mins: 0,
  avg_consult_mins: 6,
  updated_at: new Date().toISOString(),
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LanguageCode>("en");
  const [darkMode, setDarkMode] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [clinicState, setClinicState] =
    useState<ClinicState>(DEFAULT_CLINIC_STATE);
  const [lastSyncedMsg, setLastSyncedMsg] = useState<string | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<string>("IDLE");

  const backendMode = useMemo(() => getBackendMode(), []);

  // Load persisted preferences + register Service Worker
  useEffect(() => {
    const savedLang = window.localStorage.getItem(
      "medipulse_lang"
    ) as LanguageCode | null;
    if (savedLang) {
      setLangState(savedLang);
    }

    const savedDark = window.localStorage.getItem("medipulse_dark");
    const isDark = savedDark === "true";
    setDarkMode(isDark);
    document.documentElement.classList.toggle("dark", isDark);

    setIsOnline(navigator.onLine);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore SW errors in unsupported dev contexts
      });
    }
  }, []);

  // Apply dir/lang attributes for Urdu RTL and accessibility
  useEffect(() => {
    const meta = getLanguageMeta(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = meta.dir === "rtl" ? "rtl" : "ltr";
  }, [lang]);

  const setLang = useCallback((code: LanguageCode) => {
    setLangState(code);
    window.localStorage.setItem("medipulse_lang", code);
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      window.localStorage.setItem("medipulse_dark", String(next));
      document.documentElement.classList.toggle("dark", next);
      return next;
    });
  }, []);

  const refreshQueue = useCallback(async () => {
    const snap = await fetchClinicSnapshot();
    setVisits(snap.visits);
    setClinicState(snap.clinicState);
    if (snap.error) {
      setDbError(snap.error);
    } else if (backendMode === "supabase") {
      setDbError(null);
    }
  }, [backendMode]);

  // Initial load + realtime subscription
  useEffect(() => {
    if (backendMode !== "supabase") {
      setDbError(
        "Supabase environment variables are missing (set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel/env). Local demo data is only shown until configured."
      );
    }
    void refreshQueue();
    const unsub = subscribeToQueueChanges(
      () => {
        void refreshQueue();
      },
      (status) => {
        setRealtimeStatus(status);
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setDbError(
            `Supabase Realtime connection issue (${status}). Verify Realtime is enabled on visits, clinic_state, and patients.`
          );
        }
      }
    );
    return () => unsub();
  }, [backendMode, refreshQueue]);

  // Online/offline listeners + auto-sync pending IndexedDB bookings
  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      const count = await syncPendingOfflineBookings();
      if (count > 0) {
        setLastSyncedMsg(`${count} offline token(s) synced`);
        setTimeout(() => setLastSyncedMsg(null), 5000);
      }
      void refreshQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [refreshQueue]);

  const t = useMemo(() => getTranslation(lang), [lang]);

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      darkMode,
      toggleDarkMode,
      isOnline,
      backendMode,
      realtimeStatus,
      dbError,
      setDbError,
      visits,
      clinicState,
      refreshQueue,
      lastSyncedMsg,
    }),
    [
      lang,
      setLang,
      t,
      darkMode,
      toggleDarkMode,
      isOnline,
      backendMode,
      realtimeStatus,
      dbError,
      visits,
      clinicState,
      refreshQueue,
      lastSyncedMsg,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      {dbError && (
        <div
          role="alert"
          className="border-b border-red-300 bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm"
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="break-words">{dbError}</span>
            </div>
            <button
              type="button"
              onClick={() => setDbError(null)}
              aria-label="Dismiss error"
              className="rounded p-1 hover:bg-red-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
