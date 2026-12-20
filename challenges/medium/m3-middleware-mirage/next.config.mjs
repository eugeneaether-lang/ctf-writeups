/** @type {import('next').NextConfig} */
const nextConfig = {
  // standalone output → lean runtime image that runs `node server.js`
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [{ source: '/dashboard/admin/:path*', headers: [{ key: 'Cache-Control', value: 'private, no-store' }] }];
  },
};
export default nextConfig;
