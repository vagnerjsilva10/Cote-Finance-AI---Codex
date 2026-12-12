import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    // Workaround for intermittent dev white-screen caused by Segment Explorer manifest mismatch.
    devtoolSegmentExplorer: false,
  },
  allowedDevOrigins: [
    'localhost',
    '127.0.0.1',
    '192.168.56.1',
  ],
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'api.qrserver.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
  output: 'standalone',
  async redirects() {
    // /landing e /lp eram cópias da home (conteúdo duplicado para SEO).
    return [
      { source: '/landing', destination: '/', permanent: true },
      { source: '/lp', destination: '/', permanent: true },
    ];
  },
  transpilePackages: ['motion'],
  webpack: (config, {dev}) => {
    if (dev) {
      // Avoid intermittent dev white-screens from stale filesystem webpack cache on Windows.
      config.cache = false;
    }

    return config;
  },
};

export default nextConfig;
