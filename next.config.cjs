/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,

  devIndicators: {
    overlay: false, // disable Next.js error overlay
  },

  experimental: {
    reactDevOverlay: false, // disable React overlay
  },
};

module.exports = nextConfig;
