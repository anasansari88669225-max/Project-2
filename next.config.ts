import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Type errors must fail the build; do not paper over them.
  reactStrictMode: true,
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
