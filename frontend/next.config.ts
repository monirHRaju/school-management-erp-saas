import type { NextConfig } from "next";

const extraR2Patterns: Array<{ protocol: 'http' | 'https'; hostname: string }> = [];
const customR2Url = process.env.NEXT_PUBLIC_R2_PUBLIC_URL || process.env.R2_PUBLIC_URL;
const customR2Host = process.env.NEXT_PUBLIC_R2_HOSTNAME;

if (customR2Url) {
  try {
    const parsed = new URL(customR2Url);
    if (parsed.hostname) {
      extraR2Patterns.push({
        protocol: parsed.protocol === 'http:' ? 'http' : 'https',
        hostname: parsed.hostname,
      });
    }
  } catch {
    // Ignore malformed URL env variable
  }
} else if (customR2Host) {
  extraR2Patterns.push({
    protocol: 'https',
    hostname: customR2Host.trim(),
  });
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.r2.dev' },
      ...extraR2Patterns,
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: 'i.ibb.co' },
      { protocol: 'https', hostname: 'i.ibb.co.com' },
    ],
  },
};

export default nextConfig;
