// Migrations are imported as their text (see the Text rule in wrangler.jsonc).
declare module '*.sql' {
  const text: string
  export default text
}
