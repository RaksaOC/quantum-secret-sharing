import { ServiceError, type Services } from "@/services/ports";

export function createApiServices(): Services {
  throw new ServiceError("server", "The API adapter is not built yet.");
}
