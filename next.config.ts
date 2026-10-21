import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const pages = process.env.GITHUB_PAGES === "1";

const nextConfig: NextConfig = {
  ...(pages
    ? {
        output: "export",
        ...(basePath ? { basePath, assetPrefix: basePath } : {}),
        images: { unoptimized: true },
      }
    : {
        output: "standalone",
        ...(basePath ? { basePath, assetPrefix: basePath } : {}),
        allowedDevOrigins: ["127.0.0.1", "localhost", "*.agent.cvm.dev", "zakazky.contsystem.cz"],
        cacheComponents: true,
        partialPrefetching: true,
        serverExternalPackages: ["better-sqlite3"],
        outputFileTracingIncludes: {
          "/api/**/*": ["./node_modules/better-sqlite3/**/*"],
        },
      }),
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
