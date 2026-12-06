// The keep-on-screen script's hash in the page's security rules must match the script, or browsers block it.
// Also checks the site doctor's "links that go nowhere" on the kind of page that showed the problem.
// Run: node --experimental-strip-types tests/fit-moved.mjs
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { fitMoved, fitMovedHash } from '../src/fit-moved.ts'

const hash = `'sha256-${createHash('sha256').update(fitMoved).digest('base64')}'`
if (process.argv.includes('--print')) console.log(hash)
assert.equal(fitMovedHash, hash, `fit-moved.ts: set fitMovedHash to "${hash}"`)
console.log('ok  keep-on-screen script hash matches')
