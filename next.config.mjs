/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  serverExternalPackages: [
    "@google-cloud/documentai",
    "googleapis"
  ],
  experimental: {
    // (other experimental options can go here)
  },
};

export default nextConfig;
