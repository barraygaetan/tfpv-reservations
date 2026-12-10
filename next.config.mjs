/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['pg', 'exceljs'],
  outputFileTracingIncludes: { '/api/setup/import': ['./data/donnees_initiales.json'] },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'no-referrer' }
      ]
    }];
  }
};
export default nextConfig;
