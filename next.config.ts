import type { NextConfig } from "next";

// Build-time environment guard: fail fast if the API base URL is missing.
// Every API call goes through server code (src/lib/api-url.ts), which reads
// the server-only PARK_VEGA_API_URL, or NEXT_PUBLIC_API_URL for older
// environments. Without one the app cannot work, so we throw immediately.
if (!process.env.PARK_VEGA_API_URL && !process.env.NEXT_PUBLIC_API_URL) {
  throw new Error(
    "PARK_VEGA_API_URL is not set. Define it in your environment (e.g. .env.local) before building or running the app.",
  );
}

const nextConfig: NextConfig = {
  // NOTE: `cacheComponents` (Next.js 16 Cache Components) is intentionally not
  // enabled. It is incompatible with the `export const revalidate = 60` route
  // segment config that every public page uses to implement ISR (Requirement
  // 4.1). The spec's ISR model relies on `revalidate` + per-fetch
  // `{ next: { revalidate: 60 } }`, so Cache Components is left off.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    // Serve AVIF/WebP automatically from the original JPG/PNG uploads (brief §2).
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "parkvegawaterpark.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.parkvegawaterpark.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
    minimumCacheTTL: 3600,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // No other site may show these pages inside a frame (clickjacking).
          // frame-ancestors is the modern form; X-Frame-Options covers older browsers.
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          // Pages opened from here (WhatsApp, Maps, payment) get no handle back
          // to this window. Safe because payment is a full-page redirect, not a popup.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // The hero photo (the home page's LCP) and most photos come from
          // Cloudinary. With Cloudflare's Early Hints on, this is sent as a 103
          // before the page itself, so the browser opens that connection while
          // still waiting for the HTML (about three round trips saved on phones).
          { key: "Link", value: "<https://res.cloudinary.com>; rel=preconnect" },
        ],
      },
    ];
  },
  async redirects() {
    // Staff tools moved to the parkvega-admin app; keep old bookmarks working.
    const adminUrl = (process.env.NEXT_PUBLIC_ADMIN_URL ?? "https://admin.parkvegawaterpark.com").replace(/\/$/, "");
    return [
      // One preferred domain for Google: send the bare domain to www.
      {
        source: "/:path*",
        has: [{ type: "host", value: "parkvegawaterpark.com" }],
        destination: "https://www.parkvegawaterpark.com/:path*",
        permanent: true,
      },
      { source: "/admin/:path*", destination: `${adminUrl}/admin/:path*`, permanent: false },
      { source: "/staff/:path*", destination: `${adminUrl}/staff/:path*`, permanent: false },
    ];
  },
};

export default nextConfig;
