"use client";

import { useEffect, useState } from "react";
import { services } from "@/services";
import type { HealthInfo } from "@/services/ports";

export type Health = { state: "checking" } | { state: "online"; data: HealthInfo } | { state: "offline" };

/** Polls the backend so the UI can show whether FastAPI + Qiskit are up. */
export function useHealth(intervalMs = 10_000): Health {
  const [health, setHealth] = useState<Health>({ state: "checking" });
  useEffect(() => {
    let alive = true;
    const check = () =>
      services.health
        .check()
        .then((data) => alive && setHealth({ state: "online", data }))
        .catch(() => alive && setHealth({ state: "offline" }));
    check();
    const id = window.setInterval(check, intervalMs);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [intervalMs]);
  return health;
}
