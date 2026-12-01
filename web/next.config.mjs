/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // CSV imports (up to 5,000 rows) are sent to a server action.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // Store CDNs (cards use plain <img>, this keeps next/image usable for them too)
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "rukmini1.flixcart.com" },
      { protocol: "https", hostname: "**.flixcart.com" },
      { protocol: "https", hostname: "**.sdlcdn.com" },
      { protocol: "https", hostname: "**.jiomartjcp.com" },
      { protocol: "https", hostname: "**.jiomart.com" },
      { protocol: "https", hostname: "**.shopsy.in" },
    ],
  },
};
export default nextConfig;
