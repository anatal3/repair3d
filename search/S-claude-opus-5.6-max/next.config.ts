import type { NextConfig } from "next";

// The interface may load nothing from anywhere but itself. The browser enforces
// this even if a mistake slips into the code.
const policy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Set only by scripts/build-bundle.sh, which ships a self-contained server.
  output: process.env.PEYDA_BUNDLE === "1" ? "standalone" : undefined,
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        ...(process.env.NODE_ENV === "production" ? [{ key: "Content-Security-Policy", value: policy }] : []),
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    },
  ],
};

export default nextConfig;
