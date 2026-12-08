import { createApiServices } from "@/data/api";
import type { Services } from "./ports";

export * from "./ports";

export const services: Services = createApiServices();
