import path from "node:path";
import { fileURLToPath } from "node:url";

// The monorepo root (two levels up). Set explicitly so Next.js doesn't guess it from a stray
// lockfile somewhere higher up on the machine.
const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@griefbridge/shared"],
  outputFileTracingRoot: repoRoot,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.r2.dev" },
      { protocol: "https", hostname: "img.clerk.com" },
      { protocol: "https", hostname: "images.clerk.dev" },
    ],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
