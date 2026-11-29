/** @type {import('next').NextConfig} */
const nextConfig = {
  // The site's own code (src/) has its own TypeScript settings for Cloudflare Workers.
  typescript: { tsconfigPath: 'tsconfig.next.json' },
  // The site sends its own security headers and has no use for this one.
  poweredByHeader: false,
}

export default nextConfig
