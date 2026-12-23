import type { OfflineQueuedBooking } from "./types";

const DB_NAME = "medipulse_offline_db";
const STORE_NAME = "pending_bookings";
const LS_FALLBACK_KEY = "medipulse_pending_bookings_v1";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "localId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLocalFallback(): OfflineQueuedBooking[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueuedBooking[]) : [];
  } catch {
    return [];
  }
}

function writeLocalFallback(items: OfflineQueuedBooking[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // Storage quota exceeded — ignore safely
  }
}

export async function enqueueOfflineBooking(
  item: OfflineQueuedBooking
): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  const current = readLocalFallback().filter(
    (b) => b.localId !== item.localId
  );
  current.push(item);
  writeLocalFallback(current);
}

export async function getPendingOfflineBookings(): Promise<
  OfflineQueuedBooking[]
> {
  const db = await openDb();
  if (db) {
    const idbItems = await new Promise<OfflineQueuedBooking[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () =>
          resolve((req.result as OfflineQueuedBooking[]) ?? []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    if (idbItems.length > 0) {
      return idbItems.filter((b) => !b.synced);
    }
  }
  return readLocalFallback().filter((b) => !b.synced);
}

export async function removeOfflineBooking(localId: string): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(localId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  writeLocalFallback(readLocalFallback().filter((b) => b.localId !== localId));
}

export function generateOfflineTokenNumber(priority: "normal" | "emergency" | "followup"): string {
  const prefix = priority === "emergency" ? "E" : "T";
  const key = `medipulse_offline_seq_${prefix}`;
  let next = 1;
  if (typeof window !== "undefined") {
    const saved = Number(window.localStorage.getItem(key) ?? "0");
    next = Number.isFinite(saved) && saved >= 0 ? saved + 1 : 1;
    window.localStorage.setItem(key, String(next));
  }
  return `${prefix}-${String(next).padStart(3, "0")}`;
}
