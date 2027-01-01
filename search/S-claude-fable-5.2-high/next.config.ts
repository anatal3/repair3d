import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Only the offline bundle needs a self-contained server.
  output: process.env.ROOZANEH_BUNDLE ? "standalone" : undefined,
  poweredByHeader: false,
};

export default nextConfig;
