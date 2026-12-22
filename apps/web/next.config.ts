import path from "node:path";
import type { NextConfig } from "next";

// The browser only talks to this Next.js server; /api/* is forwarded to the NestJS API,
// so there is one origin and no CORS. In Docker, API_ORIGIN points at the api service.
const API_ORIGIN = process.env.API_ORIGIN ?? "http://127.0.0.1:4000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Standalone output is for the Docker image (Linux); on Windows it can need symlink rights.
  // Tracing starts at the monorepo root: dependencies are hoisted to ../../node_modules.
  ...(process.env.NEXT_STANDALONE === "true" && {
    output: "standalone" as const,
    outputFileTracingRoot: path.join(import.meta.dirname, "../../"),
  }),
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_ORIGIN}/api/:path*` }];
  },
};

export default nextConfig;
