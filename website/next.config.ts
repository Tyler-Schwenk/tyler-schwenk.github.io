import type { NextConfig } from "next";

const DEFAULT_PAGE_EXTENSIONS = ["tsx", "ts", "jsx", "js"];

// pages still being built are named page.dev.tsx. they only count as routes
// under `next dev`, so they never make it into the deployed static export.
const DEV_ONLY_PAGE_EXTENSIONS = ["dev.tsx"];

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  output: 'export',
  images: {
    unoptimized: true,
  },
  reactCompiler: true,
  pageExtensions: isDev
    ? [...DEV_ONLY_PAGE_EXTENSIONS, ...DEFAULT_PAGE_EXTENSIONS]
    : DEFAULT_PAGE_EXTENSIONS,
};

export default nextConfig;
