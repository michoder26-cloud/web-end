import { defineCloudflareConfig } from '@opennextjs/cloudflare'

const config = defineCloudflareConfig()

// The site has no "build" script of its own: `npm run deploy` builds the Next.js app, then deploys the Worker.
// So OpenNext is told to run Next.js directly instead of `npm run build`.
export default { ...config, buildCommand: 'npx next build' }
