// Cloudflare Workers provide node:async_hooks with the nodejs_compat flag (wrangler.jsonc). Only this part is used.
declare module 'node:async_hooks' {
  export class AsyncLocalStorage<T> {
    getStore(): T | undefined
    run<R>(store: T, callback: () => R): R
  }
}
