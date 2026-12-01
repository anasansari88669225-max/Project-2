import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Type errors must fail the build; do not paper over them.
  reactStrictMode: true,
};

export default nextConfig;
