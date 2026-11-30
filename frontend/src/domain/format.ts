import { toHex } from "@/lib/prng";
import type { VaultFile } from "./vault";

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export type FileKind = "pdf" | "csv" | "text" | "image" | "other";
export function fileKind(f: VaultFile): FileKind {
  const n = f.name.toLowerCase();
  if (f.type === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (f.type === "text/csv" || n.endsWith(".csv")) return "csv";
  if (f.type.startsWith("image/")) return "image";
  if (f.type.startsWith("text/") || /\.(txt|md|json|log|sql)$/.test(n)) return "text";
  return "other";
}

/** Short public fingerprint of a key (safe to show: it doesn't reveal the key). */
export function fingerprint(bytes: number[]) {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193);
  const hex = (h >>> 0).toString(16).padStart(8, "0");
  return `${hex.slice(0, 4)} ${hex.slice(4)}`;
}

export const hex = (bytes: number[], max = bytes.length) =>
  toHex(bytes.slice(0, max))
    .replace(/(.{4})/g, "$1 ")
    .trim() + (bytes.length > max ? " …" : "");
