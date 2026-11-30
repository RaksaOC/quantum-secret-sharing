/* The one switch between the real backend and the mock.

   NEXT_PUBLIC_DATA_SOURCE=api   FastAPI + Qiskit Aer + cryptography through /api/*
   NEXT_PUBLIC_DATA_SOURCE=mock  everything in the browser: a seeded stand-in with the same statistics

   While the six modules are being built the default is mock, with the real health check. The last
   step makes api the default.
   Read at build time (next dev / next build): restart the dev server after changing it. */
import { createApiServices } from "@/data/api";
import { createMockServices } from "@/data/mock";
import type { DataSource, Services } from "./ports";

export * from "./ports";

// written out in full: Next.js only inlines literal process.env.NEXT_PUBLIC_* references
const source: DataSource = process.env.NEXT_PUBLIC_DATA_SOURCE === "api" ? "api" : "mock";

export const services: Services = source === "api" ? createApiServices() : { ...createMockServices(), health: createApiServices().health };
