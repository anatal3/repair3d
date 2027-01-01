import type { NextConfig } from "next";

const forBundle = process.env.ROZANEH_BUNDLE === "1";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The offline bundle ships a self-contained server without node_modules.
  ...(forBundle && {
    output: "standalone" as const,
    outputFileTracingRoot: process.cwd(),
  }),
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Nothing may be loaded from another address, not even by mistake.
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
