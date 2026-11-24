import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@hashthecash/shared-finance",
    "@hashthecash/shared-validation",
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;