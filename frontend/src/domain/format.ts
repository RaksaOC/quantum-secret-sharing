/* Display helpers for keys and files. Pure functions. */
import type { VaultFile } from "./vault";

const toHex = (bytes: number[]) => bytes.map((b) => b.toString(16).padStart(2, "0")).join("");

export const hex = (bytes: number[], max = bytes.length) =>
  toHex(bytes.slice(0, max))
    .replace(/(.{4})/g, "$1 ")
    .trim() + (bytes.length > max ? " …" : "");

/** Bytes as binary, one 8-bit group per byte. */
export const bin = (bytes: number[], max = bytes.length) =>
  bytes
    .slice(0, max)
    .map((b) => b.toString(2).padStart(8, "0"))
    .join(" ") + (bytes.length > max ? " …" : "");

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

/** Only PDFs go in the vault. */
export function fromFile(f: File): VaultFile {
  if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) throw new Error("Please choose a PDF file.");
  return { name: f.name, size: f.size, type: "application/pdf", blob: f };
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
