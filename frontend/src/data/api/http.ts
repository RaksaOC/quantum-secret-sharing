import { ServiceError, type ServiceErrorKind } from "@/services/ports";

const KINDS: Record<number, ServiceErrorKind> = { 404: "not_found", 409: "conflict", 422: "invalid" };
const FALLBACK: Record<ServiceErrorKind, string> = {
  offline: "The backend is offline. Start it and try again.",
  not_found: "That vault no longer exists.",
  conflict: "That step isn't possible yet.",
  invalid: "The backend refused the input.",
  server: "The backend failed. Please try again.",
};

/** FastAPI sends a string, or a list of { msg } for validation errors. */
function detailText(body: unknown): string | null {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string" && detail) return detail;
  if (Array.isArray(detail)) return detail.map((d) => d?.msg).filter(Boolean).join("; ") || null;
  return null;
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new ServiceError("offline", FALLBACK.offline);
  }
  if (res.ok) return res;
  const detail = detailText(await res.json().catch(() => null));
  // Next answers 500 itself, without a detail, when the backend is down
  const kind = KINDS[res.status] ?? (res.status >= 500 && !detail ? "offline" : "server");
  throw new ServiceError(kind, detail ?? FALLBACK[kind]);
}

async function read<T>(body: Promise<T>): Promise<T> {
  try {
    return await body;
  } catch {
    throw new ServiceError("server", FALLBACK.server);
  }
}

const json = async <T>(path: string, init?: RequestInit): Promise<T> => read<T>((await send(path, init)).json());

export const http = {
  json,
  post: <T>(path: string, data: unknown) =>
    json<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
  blob: async (path: string, init?: RequestInit): Promise<Blob> => read((await send(path, init)).blob()),
};
