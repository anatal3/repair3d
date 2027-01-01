import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The offline bundle needs a self-contained server; the hosted preview uses `next start`.
  output: process.env.ROZANEH_STANDALONE === "1" ? "standalone" : undefined,
  outputFileTracingExcludes: {
    // Matched anywhere in a path, so only names that exist nowhere else are safe here.
    "*": ["./.runtime/**", "./.data/**", "./offline-bundle/**"],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // The page itself can never load anything from outside this computer.
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline'" +
              (process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'") +
              "; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
