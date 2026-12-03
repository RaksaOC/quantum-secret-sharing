import { ServiceError, type ErrorKind } from "@/services/ports";
import type { ApiCode, ApiResponse } from "./dto";

const KINDS: Record<Exclude<ApiCode, "ok">, ErrorKind> = { invalid: "invalid", not_found: "not_found", conflict: "conflict", server: "server" };
const FALLBACK: Record<ErrorKind, string> = {
  offline: "The backend is offline. Start it and try again.",
  not_found: "That vault no longer exists.",
  conflict: "That step isn't possible yet.",
  invalid: "The backend refused the input.",
  server: "The backend failed. Please try again.",
};

/** The body as an envelope, or null when it isn't one (an empty body, or Next's own error page). */
async function envelope<T>(res: Response): Promise<ApiResponse<T> | null> {
  const body: unknown = await res.json().catch(() => null);
  return body && typeof body === "object" && "code" in body && "status" in body ? (body as ApiResponse<T>) : null;
}

/** The error a failed response stands for. */
async function failure(res: Response): Promise<ServiceError> {
  const env = await envelope<never>(res);
  // no envelope on a 5xx: Next answered itself because the backend is down
  if (!env || env.code === "ok") return res.status >= 500 ? new ServiceError("offline", FALLBACK.offline) : new ServiceError("server", FALLBACK.server);
  const kind = KINDS[env.code];
  return new ServiceError(kind, env.message || FALLBACK[kind]);
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new ServiceError("offline", FALLBACK.offline);
  }
  if (!res.ok) throw await failure(res);
  return res;
}

/** A JSON call: unwraps the envelope and resolves to its data. */
async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const env = await envelope<T>(await send(path, init));
  if (env?.code !== "ok" || env.data === null) throw new ServiceError("server", FALLBACK.server);
  return env.data;
}

export const http = {
  json,
  send,
  post: <T>(path: string, data: unknown) => json<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
  /** A file download (unlock): the bytes on success, the envelope only on an error. */
  blob: async (path: string, init?: RequestInit): Promise<Blob> => {
    const res = await send(path, init);
    return res.blob().catch(() => {
      throw new ServiceError("server", FALLBACK.server);
    });
  },
};
