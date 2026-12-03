import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

/* The browser only ever calls /api/*. Next proxies it to FastAPI, so there is no CORS
   and the backend URL lives in one place. Rewrites are baked in at build time, so the
   Docker image takes API_URL as a build arg (docker-compose sets http://backend:8000). */
const API_URL = process.env.API_URL ?? "http://127.0.0.1:8000";

/* Dev only: let phones on the same Wi-Fi open the dev server at this machine's LAN address. */
const lanAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && a.family === "IPv4" && !a.internal)
  .map((a) => a!.address);

const config: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: [...lanAddresses, "*.trycloudflare.com"], // + a Cloudflare quick tunnel, for phones on networks that isolate devices
  devIndicators: false, // the floating "N" badge covered the Back button on phones
  output: "standalone", // small self-contained server for the Docker image
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default config;
