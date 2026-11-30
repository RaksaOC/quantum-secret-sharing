import { createApiServices } from "@/data/api";
import { createMockServices } from "@/data/mock";
import type { Services } from "./ports";

export const services: Services = process.env.NEXT_PUBLIC_DATA_SOURCE === "api" ? createApiServices() : createMockServices();
