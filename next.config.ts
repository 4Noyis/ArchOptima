import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Oyun ana sayfaya taşındı; eski bağlantılar çalışsın. Geçici (307): tarayıcı önbelleğe almaz.
  redirects: () => [
    { source: "/game", destination: "/", permanent: false },
    { source: "/en/game", destination: "/en", permanent: false },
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
