import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [{ source: "/app", destination: "/app/recrutement", permanent: false }];
  },
};

export default nextConfig;
