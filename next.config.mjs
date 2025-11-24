/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  experimental: {
    serverComponentsExternalPackages: [
      "@google-cloud/documentai",
      "googleapis"
    ],
  },
};

export default nextConfig;
