import dotenv from "dotenv";
import { resolve } from "node:path";
import type { NextConfig } from "next";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

const apiOrigin = process.env.API_URL || "http://127.0.0.1:4000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: apiOrigin + "/api/:path*" }];
  },
};

export default nextConfig;
