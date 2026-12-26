import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  reactCompiler: true,
  // the components, api modules and node_modules are the main site's, one folder up
  turbopack: { root: path.join(__dirname, "..") },
};

export default nextConfig;
