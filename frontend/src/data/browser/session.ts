import type { VaultConfig, VaultFile } from "@/domain/vault";

export interface SavedSession {
  id: string;
  step: number;
  sub: number;
  cfg: VaultConfig;
  present: string[];
  tested: boolean;
}

const KEY = "qss.session";
const VERSION = 1;

export function readSession(): SavedSession | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return raw?.v === VERSION && typeof raw.session?.id === "string" ? (raw.session as SavedSession) : null;
  } catch {
    return null;
  }
}

export function writeSession(session: SavedSession) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: VERSION, session }));
  } catch {
    // storage full or blocked: the session still works, it just won't survive a reload
  }
}

export type FileSlot = "original" | "opened";
const DB = "qss";
const STORE = "files";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function files<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open();
    return await new Promise<T>((resolve, reject) => {
      const req = use(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).finally(() => db.close());
  } catch {
    return null;
  }
}

export const readFile = (slot: FileSlot) => files<VaultFile | undefined>("readonly", (s) => s.get(slot)).then((f) => f ?? null);
export const writeFile = (slot: FileSlot, file: VaultFile) => files("readwrite", (s) => s.put(file, slot));
const dropFile = (slot: FileSlot) => files("readwrite", (s) => s.delete(slot));

export async function clearSession() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  await Promise.all([dropFile("original"), dropFile("opened")]);
}
