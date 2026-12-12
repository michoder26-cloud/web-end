// "Air hands": the pure logic that turns the 21 points of a hand, frame by frame, into a steady pointer, one clean
// pick-up and one clean put-down, a two-hand resize and a throw-away flick (public/hands-core.js).
// Run: node tests/hands.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

// The file is a classic browser script: it is run here the way the browser runs it, with a window to hang on.
// (package.json says "type": "module", so require() would not give it a `module` to export to.)
const sandbox = { window: {} }
vm.runInNewContext(readFileSync(new URL('../public/hands-core.js', import.meta.url), 'utf8'), sandbox, { filename: 'hands-core.js' })
const core = sandbox.window.WeHandsCore
assert.ok(core, 'hands-core.js attaches window.WeHandsCore')
const { OneEuro, mapToViewport, pinchRatio, HandTracker, matchHands, resizeStart, resizeDelta, flickEdge, Director } = core

const ASPECT = 4 / 3
const VIEW = { width: 1600, height: 900 }
// A hand whose pinch point (between thumb tip and index tip) is at (cx, cy) in the camera picture (0..1), with the
// fingertips `ratio` hand-sizes apart. `size` is the palm length as a share of the picture height.
const hand = (cx, cy, ratio, size = 0.2) => {
  const points = Array.from({ length: 21 }, () => ({ x: cx, y: cy + size * 0.5, z: 0 }))
  const gap = (ratio * size) / ASPECT
  points[4] = { x: cx - gap / 2, y: cy, z: 0 }
  points[8] = { x: cx + gap / 2, y: cy, z: 0 }
  points[9] = { x: cx, y: cy + size * 0.1, z: 0 }
  points[0] = { x: cx, y: cy + size * 1.1, z: 0 }
  points[5] = { x: cx - (size * 0.3) / ASPECT, y: cy + size * 0.1, z: 0 }
  points[17] = { x: cx + (size * 0.3) / ASPECT, y: cy + size * 0.1, z: 0 }
  return points
}
// The same "random" numbers on every run.
const random = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 - 0.5 }
const FRAME = 1000 / 30
// How much a list of values wobbles around its middle (standard deviation).
const wobble = (values) => { const mean = values.reduce((sum, one) => sum + one, 0) / values.length; return Math.sqrt(values.reduce((sum, one) => sum + (one - mean) ** 2, 0) / values.length) }

// ---- One Euro filter --------------------------------------------------------------------------------------------
{
  const noise = random(7)
  const filter = new OneEuro()
  const raw = []
  const smooth = []
  for (let i = 0; i < 90; i++) {
    const value = 500 + noise() * 12
    raw.push(value)
    smooth.push(filter.filter(value, i * FRAME))
  }
  assert.ok(wobble(smooth.slice(30)) < wobble(raw.slice(30)) / 2, 'a still value wobbles less than half as much')
  // A fast move is followed closely: little lag at speed.
  const fast = new OneEuro()
  let out = 0
  for (let i = 0; i < 30; i++) out = fast.filter(i * 60, i * FRAME)
  assert.ok(29 * 60 - out < 60, `at speed the filter lags by less than a frame of travel (lag ${29 * 60 - out})`)
  // Two samples with the same time do not divide by zero.
  const same = new OneEuro()
  same.filter(10, 100)
  assert.ok(Number.isFinite(same.filter(20, 100)))
  console.log('ok  One Euro filter: steady when still, quick when moving')
}

// ---- Camera picture to the window: mirrored, with a margin, clamped ------------------------------------------------
{
  const centre = mapToViewport(0.5, 0.5, VIEW)
  assert.equal(Math.round(centre.x), 800)
  // Mirrored: a hand on the left of the camera picture (x small) is the user's right hand side of the screen.
  assert.ok(mapToViewport(0.3, 0.5, VIEW).x > 800)
  assert.ok(mapToViewport(0.7, 0.5, VIEW).x < 800)
  // The margin: the screen edge is reached while the hand is still well inside the picture.
  const nearEdge = mapToViewport(0.12, 0.5, VIEW)
  assert.equal(nearEdge.x, VIEW.width - 1, 'clamped to the last pixel')
  assert.ok(nearEdge.rawX > VIEW.width, 'the unclamped place is past the edge, for the flick')
  assert.equal(mapToViewport(0.95, 0.5, VIEW).x, 0)
  assert.equal(mapToViewport(0.5, 0.01, VIEW).y, 0)
  assert.equal(mapToViewport(0.5, 0.99, VIEW).y, VIEW.height - 1)
  // The bottom margin is the larger one: the wrist leaves the picture first there.
  assert.ok(mapToViewport(0.5, 0.8, VIEW).rawY >= VIEW.height)
  // Nonsense in, the middle out: never NaN.
  const bad = mapToViewport(NaN, undefined, VIEW)
  assert.ok(Number.isFinite(bad.x) && Number.isFinite(bad.y))
  console.log('ok  coordinates are mirrored, reach the edges and stay inside the window')
}

// ---- Pinch distance does not depend on how far the hand is from the camera -----------------------------------------
{
  assert.ok(Math.abs(pinchRatio(hand(0.5, 0.5, 0.3, 0.1), ASPECT) - 0.3) < 0.01)
  assert.ok(Math.abs(pinchRatio(hand(0.5, 0.5, 0.3, 0.4), ASPECT) - 0.3) < 0.01)
  assert.equal(pinchRatio([], ASPECT), null)
  assert.equal(pinchRatio(null, ASPECT), null)
  console.log('ok  pinch is measured in hand sizes, near or far')
}

// Runs a tracker over frames; each frame is [landmarks or null]. Returns every output.
const run = (tracker, frames, start = 0) => frames.map((landmarks, i) => tracker.update(landmarks, start + i * FRAME, VIEW))
const count = (outputs, key) => outputs.filter((one) => one[key]).length

// ---- A steady hand gives a steady pointer -----------------------------------------------------------------------
{
  const noise = random(11)
  const tracker = new HandTracker()
  const frames = Array.from({ length: 90 }, () => hand(0.5 + noise() * 0.006, 0.45 + noise() * 0.006, 0.8))
  const rawX = frames.map((points) => mapToViewport((points[4].x + points[8].x) / 2, 0.45, VIEW).rawX)
  const outputs = run(tracker, frames)
  assert.ok(outputs.every((one) => one.present))
  assert.ok(wobble(outputs.slice(30).map((one) => one.x)) < wobble(rawX.slice(30)) / 2, 'pointer jitter is cut to under half')
  assert.ok(Math.abs(outputs.at(-1).x - 800) < 8)
  assert.equal(count(outputs, 'grabbed'), 0, 'an open hand never grabs')
  console.log('ok  steady hand, steady pointer')
}

// ---- Pinch: starts once, ends once, also with noise around the thresholds ----------------------------------------
{
  const noise = random(3)
  const tracker = new HandTracker()
  // Open, closing slowly with noise, held closed with noise, opening slowly with noise, open.
  const ratios = [
    ...Array.from({ length: 10 }, () => 0.8),
    ...Array.from({ length: 30 }, (_, i) => 0.8 - (i / 30) * 0.65 + noise() * 0.08),
    ...Array.from({ length: 40 }, () => 0.17 + noise() * 0.12),
    ...Array.from({ length: 30 }, (_, i) => 0.15 + (i / 30) * 0.65 + noise() * 0.08),
    ...Array.from({ length: 10 }, () => 0.8),
  ]
  const outputs = run(tracker, ratios.map((ratio) => hand(0.5, 0.5, ratio)))
  assert.equal(count(outputs, 'grabbed'), 1, 'picked up exactly once')
  assert.equal(count(outputs, 'released'), 1, 'put down exactly once')
  const down = outputs.findIndex((one) => one.grabbed)
  const up = outputs.findIndex((one) => one.released)
  assert.ok(down < up)
  assert.ok(outputs.slice(down, up).every((one) => one.pinching), 'held all the way between the two')
  assert.ok(outputs.slice(up).every((one) => !one.pinching))
  // Hysteresis: a distance between the two thresholds keeps whatever state there was.
  const between = (core.defaults.grabBelow + core.defaults.releaseAbove) / 2
  const open = new HandTracker()
  assert.equal(count(run(open, Array.from({ length: 30 }, () => hand(0.5, 0.5, between))), 'grabbed'), 0)
  const closed = new HandTracker()
  const held = run(closed, [hand(0.5, 0.5, 0.8), ...Array.from({ length: 10 }, () => hand(0.5, 0.5, 0.1)), ...Array.from({ length: 30 }, () => hand(0.5, 0.5, between))])
  assert.equal(count(held, 'released'), 0)
  assert.ok(held.at(-1).pinching)
  // A hand that comes into the picture already closed picks nothing up: it has to be seen open first.
  const fist = new HandTracker()
  assert.equal(count(run(fist, Array.from({ length: 40 }, () => hand(0.5, 0.5, 0.1))), 'grabbed'), 0)
  // One wild frame is not a pick-up, and one wild frame is not a put-down.
  const blip = new HandTracker()
  const blipped = run(blip, [...Array.from({ length: 10 }, () => hand(0.5, 0.5, 0.8)), hand(0.5, 0.5, 0.05), ...Array.from({ length: 10 }, () => hand(0.5, 0.5, 0.8))])
  assert.equal(count(blipped, 'grabbed'), 0, 'a one-frame pinch is ignored')
  const slip = new HandTracker()
  const slipped = run(slip, [...Array.from({ length: 10 }, () => hand(0.5, 0.5, 0.1)), hand(0.5, 0.5, 0.9), ...Array.from({ length: 10 }, () => hand(0.5, 0.5, 0.1))])
  assert.equal(count(slipped, 'released'), 0, 'a one-frame opening is ignored')
  assert.equal(count(slipped, 'grabbed'), 1)
  console.log('ok  pinch starts exactly once and ends exactly once')
}

// ---- The camera loses the hand -----------------------------------------------------------------------------------
{
  const pinched = () => hand(0.5, 0.5, 0.1)
  const open = () => hand(0.5, 0.5, 0.8)
  // Three frames gone (100 ms): the part stays in the hand.
  const brief = new HandTracker()
  const outputs = run(brief, [open(), ...Array.from({ length: 9 }, pinched), null, null, null, ...Array.from({ length: 10 }, pinched)])
  assert.equal(count(outputs, 'grabbed'), 1)
  assert.equal(count(outputs, 'released'), 0, 'a short dropout does not drop the part')
  assert.ok(outputs.every((one, i) => i < 3 || one.pinching), 'held through the gap')
  assert.ok(outputs.slice(10, 13).every((one) => one.present && Number.isFinite(one.x)), 'the pointer waits where it was')

  // Gone for good: the part is put down, once, and marked as lost.
  const long = new HandTracker()
  const gone = run(long, [open(), ...Array.from({ length: 9 }, pinched), ...Array.from({ length: 30 }, () => null)])
  assert.equal(count(gone, 'released'), 1, 'a long dropout lets go, once')
  const at = gone.findIndex((one) => one.released)
  assert.ok(gone[at].lost)
  const waited = (at - 9) * FRAME
  assert.ok(waited >= 150 && waited < 260, `lets go after about 150 ms without the hand (${Math.round(waited)} ms)`)
  assert.ok(gone.slice(at + 1).every((one) => !one.present && !one.pinching && !one.released))
  // Coming back still closed, perhaps somewhere else, picks nothing up; opening and closing again does.
  const back = run(long, Array.from({ length: 5 }, pinched), 40 * FRAME)
  assert.equal(count(back, 'grabbed'), 0)
  const again = run(long, [open(), ...Array.from({ length: 5 }, pinched)], 45 * FRAME)
  assert.equal(count(again, 'grabbed'), 1)
  // Broken data counts as no hand.
  const broken = new HandTracker()
  assert.equal(broken.update([{ x: NaN, y: 0 }], 0, VIEW).present, false)
  assert.equal(broken.update(hand(0.5, 0.5, 0.5).slice(0, 5), 33, VIEW).present, false)
  // reset() while holding reports the put-down that is owed.
  const reset = new HandTracker()
  run(reset, [open(), ...Array.from({ length: 5 }, pinched)])
  assert.equal(reset.reset().released, true)
  assert.equal(reset.reset().released, false)
  console.log('ok  short dropout keeps the part, long dropout puts it down')
}

// ---- Which hand is which, from one frame to the next --------------------------------------------------------------
{
  const slots = [{ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }]
  assert.deepEqual([...matchHands(slots, [{ x: 0.79, y: 0.52 }, { x: 0.22, y: 0.5 }])], [1, 0], 'order from the camera does not matter')
  assert.deepEqual([...matchHands(slots, [{ x: 0.78, y: 0.5 }])], [-1, 0], 'one hand left: it is the nearer one')
  assert.deepEqual([...matchHands([null, null], [{ x: 0.3, y: 0.5 }])], [0, -1])
  assert.deepEqual([...matchHands([{ x: 0.2, y: 0.5 }, null], [{ x: 0.21, y: 0.5 }, { x: 0.7, y: 0.4 }])], [0, 1])
  assert.deepEqual([...matchHands(slots, [])], [-1, -1])
  // A hand that appears far from where the lost one was is a new hand in the free slot, not a teleport.
  assert.deepEqual([...matchHands([{ x: 0.1, y: 0.5 }, null], [{ x: 0.9, y: 0.5 }])], [-1, 0])
  console.log('ok  hands keep their identity between frames')
}

// ---- Two hands: pull apart, push together -------------------------------------------------------------------------
{
  const box = { width: 300, height: 200 }
  // Side by side: the right edge.
  const wide = resizeStart({ x: 400, y: 500 }, { x: 800, y: 510 })
  assert.equal(wide.side, 'e')
  assert.deepEqual({ ...resizeDelta(wide, { x: 300, y: 500 }, { x: 900, y: 505 }, box) }, { dx: 150, dy: 0, ratio: 1.5 })
  assert.deepEqual({ ...resizeDelta(wide, { x: 500, y: 500 }, { x: 700, y: 500 }, box) }, { dx: -150, dy: 0, ratio: 0.5 })
  // One above the other: the bottom edge.
  const tall = resizeStart({ x: 600, y: 200 }, { x: 610, y: 600 })
  assert.equal(tall.side, 's')
  assert.deepEqual({ ...resizeDelta(tall, { x: 600, y: 100 }, { x: 600, y: 700 }, box) }, { dx: 0, dy: 100, ratio: 1.5 })
  // On a slant: the corner, both ways by the same share.
  const corner = resizeStart({ x: 400, y: 300 }, { x: 700, y: 700 })
  assert.equal(corner.side, 'se')
  assert.deepEqual({ ...resizeDelta(corner, { x: 250, y: 100 }, { x: 850, y: 900 }, box) }, { dx: 300, dy: 200, ratio: 2 })
  // Nothing moved, nothing changes.
  assert.deepEqual({ ...resizeDelta(corner, { x: 400, y: 300 }, { x: 700, y: 700 }, box) }, { dx: 0, dy: 0, ratio: 1 })
  // Hands that start almost on top of each other do not turn a twitch into a giant, and the ratio has limits.
  const close = resizeStart({ x: 500, y: 500 }, { x: 502, y: 500 })
  const grown = resizeDelta(close, { x: 300, y: 500 }, { x: 1500, y: 500 }, box)
  assert.ok(grown.ratio <= core.defaults.resizeMax && Number.isFinite(grown.dx))
  const tiny = resizeDelta(wide, { x: 600, y: 500 }, { x: 600, y: 500 }, box)
  assert.equal(tiny.ratio, core.defaults.resizeMin)
  console.log('ok  two-hand resize: side, direction and amount')
}

// ---- Flick: fast and toward an edge, nothing else ------------------------------------------------------------------
{
  // Samples every frame, moving right at `speed` window-widths per second, ending at x = end.
  const path = (end, speed, frames = 6, y = 450) => Array.from({ length: frames }, (_, i) => ({ x: end - (frames - 1 - i) * FRAME / 1000 * speed * VIEW.width, y, t: i * FRAME }))
  assert.equal(flickEdge(path(1650, 2.5), VIEW), 'right', 'fast, off the right edge')
  assert.equal(flickEdge(path(1560, 2.5), VIEW), 'right', 'fast, into the strip at the edge')
  assert.equal(flickEdge(path(1650, 0.5), VIEW), null, 'slow, to the edge: just a move')
  assert.equal(flickEdge(path(900, 2.5), VIEW), null, 'fast, in the middle: just a move')
  assert.equal(flickEdge(path(1650, 2.5).map((p) => ({ ...p, x: 1600 - p.x + 1600 })), VIEW), null, 'fast, at the right edge, but coming back in')
  assert.equal(flickEdge(path(1650, 2.5).map((p) => ({ ...p, x: 1600 - p.x })), VIEW), 'left')
  assert.equal(flickEdge(path(950, 2.5).map((p) => ({ x: 800, y: p.x - 20, t: p.t })), VIEW), 'bottom')
  assert.equal(flickEdge(path(950, 2.5).map((p) => ({ x: 800, y: 900 - (p.x - 20), t: p.t })), VIEW), 'top')
  // Too little to go on: one sample, or old samples only.
  assert.equal(flickEdge(path(1650, 2.5, 1), VIEW), null)
  assert.equal(flickEdge([], VIEW), null)
  // Fast along the edge is not a throw across it.
  assert.equal(flickEdge(path(900, 2.5).map((p) => ({ x: 1590, y: p.x - 400, t: p.t })).filter((p) => p.y < 800), VIEW), null)

  // Through the tracker: a held hand that shoots off to the side reports the flick; a slow carry never does.
  const fast = new HandTracker()
  const frames = [hand(0.5, 0.5, 0.8), ...Array.from({ length: 8 }, () => hand(0.5, 0.5, 0.1)), ...Array.from({ length: 5 }, (_, i) => hand(0.5 - (i + 1) * 0.08, 0.5, 0.1))]
  const thrown = run(fast, frames)
  assert.ok(thrown.some((one) => one.flick === 'right'), 'mirrored: the hand goes to the camera\'s left, the part flies off the right')
  const slow = new HandTracker()
  const carried = run(slow, [hand(0.5, 0.5, 0.8), ...Array.from({ length: 8 }, () => hand(0.5, 0.5, 0.1)), ...Array.from({ length: 60 }, (_, i) => hand(0.5 - (i + 1) * 0.007, 0.5, 0.1))])
  assert.ok(carried.every((one) => !one.flick), 'carrying a part to the edge slowly does not throw it')
  // The camera usually loses a hand that moves this fast: the throw is still seen when the hand is given up.
  const blurred = new HandTracker()
  const lost = run(blurred, [hand(0.5, 0.5, 0.8), ...Array.from({ length: 8 }, () => hand(0.5, 0.5, 0.1)), hand(0.42, 0.5, 0.1), hand(0.34, 0.5, 0.1), hand(0.26, 0.5, 0.1), ...Array.from({ length: 12 }, () => null)])
  const end = lost.find((one) => one.released)
  assert.ok(end && end.lost && end.flick === 'right', 'a hand lost in mid-throw still throws')
  // One frame in which the tracker puts a still hand at the edge is not a throw.
  const glitch = new HandTracker()
  const jumped = run(glitch, [hand(0.5, 0.5, 0.8), ...Array.from({ length: 12 }, () => hand(0.2, 0.5, 0.1)), hand(0.05, 0.5, 0.1), ...Array.from({ length: 6 }, () => hand(0.2, 0.5, 0.1))])
  assert.ok(jumped.every((one) => !one.flick), 'a single wild frame does not throw the part away')
  // A slow computer (15 pictures a second) can still throw.
  const few = [0, 1, 2, 3].map((i) => ({ x: 900 + i * 240, y: 400, t: i * 66 }))
  assert.equal(flickEdge(few, VIEW), 'right')
  // An open hand never flicks anything.
  const empty = new HandTracker()
  assert.ok(run(empty, Array.from({ length: 6 }, (_, i) => hand(0.5 - i * 0.08, 0.5, 0.9))).every((one) => !one.flick))
  console.log('ok  flick only for a fast move toward an edge')
}

// ---- The director: what the editor is told. Every press gets its release. ------------------------------------------
{
  const at = (x, y, more = {}) => ({ present: true, x, y, pinching: false, grabbed: false, released: false, lost: false, flick: null, ...more })
  const away = { present: false, x: 0, y: 0, pinching: false, grabbed: false, released: false, lost: false, flick: null }
  const types = (actions) => actions.map((one) => one.type).join(' ')
  // Counts what is open after a list of actions: 0 means nothing is left held.
  const open = (all) => all.reduce((n, one) => n + ({ press: 1, release: -1, throw: -1, resizeBegin: 1, resizeEnd: -1 }[one.type] ?? 0), 0)

  // One hand: press, drag, release.
  const director = new Director()
  const all = []
  const step = (a, b) => { const actions = director.step([a, b]); all.push(...actions); return actions }
  assert.equal(types(step(at(100, 100), away)), 'hover')
  assert.equal(types(step(at(100, 100, { pinching: true, grabbed: true }), away)), 'press')
  assert.deepEqual({ ...all.at(-1) }, { type: 'press', hand: 0, x: 100, y: 100 })
  assert.equal(types(step(at(140, 120, { pinching: true }), away)), 'drag')
  assert.equal(types(step(at(140, 120, { released: true }), away)), 'release')
  assert.equal(open(all), 0)
  assert.equal(director.mode, 'idle')

  // Second hand joins: the move ends, the resize begins; one hand lets go: the resize ends and the other carries on.
  all.length = 0
  step(at(100, 100, { pinching: true, grabbed: true }), at(600, 100))
  assert.equal(types(step(at(100, 100, { pinching: true }), at(600, 100, { pinching: true, grabbed: true }))), 'release resizeBegin')
  assert.equal(types(step(at(50, 100, { pinching: true }), at(700, 100, { pinching: true }))), 'resize')
  assert.equal(types(step(at(50, 100, { pinching: true }), at(700, 100, { released: true }))), 'resizeEnd press')
  assert.equal(all.at(-1).hand, 0)
  assert.equal(types(step(at(60, 100, { pinching: true }), at(700, 100))), 'drag')
  assert.equal(types(step(at(60, 100, { released: true, lost: true }), away)), 'release')
  assert.equal(open(all), 0)

  // Both hands close in the very same frame.
  all.length = 0
  assert.equal(types(step(at(100, 100, { pinching: true, grabbed: true }), at(600, 100, { pinching: true, grabbed: true }))), 'press release resizeBegin')
  // Both let go in the very same frame.
  assert.equal(types(step(at(100, 100, { released: true }), at(600, 100, { released: true }))), 'resizeEnd')
  assert.equal(open(all), 0)
  assert.equal(director.mode, 'idle')

  // A flick throws the part; the hand that is still closed afterwards holds nothing and presses nothing.
  all.length = 0
  step(at(800, 100, { pinching: true, grabbed: true }), away)
  assert.equal(types(step(at(1590, 100, { pinching: true, flick: 'right' }), away)), 'throw')
  assert.equal(all.at(-1).edge, 'right')
  assert.equal(types(step(at(1599, 100, { pinching: true, flick: 'right' }), away)), 'hover')
  assert.equal(types(step(at(1599, 100, { released: true }), away)), 'hover')
  assert.equal(open(all), 0)
  // Lost in mid-throw.
  step(at(800, 100, { pinching: true, grabbed: true }), away)
  assert.equal(types(step({ ...away, released: true, lost: true, flick: 'left' }, away)), 'throw')
  assert.equal(open(all), 0)

  // The other hand's put-down does not end this hand's hold.
  all.length = 0
  step(at(100, 100, { pinching: true, grabbed: true }), away)
  assert.equal(types(step(at(100, 100, { pinching: true }), at(600, 100, { released: true }))), 'drag')
  // Turning off in the middle of anything closes it.
  assert.equal(types(director.reset()), 'release')
  assert.equal(types(director.reset()), '')
  step(at(100, 100, { pinching: true, grabbed: true }), at(600, 100, { pinching: true, grabbed: true }))
  assert.equal(types(director.reset()), 'resizeEnd')
  assert.equal(director.mode, 'idle')

  // A thousand random frames: whatever the hands do, nothing is ever left held, and never two things at once.
  const dice = random(99)
  const wild = new Director()
  let held = 0
  const state = [false, false]
  for (let i = 0; i < 1000; i++) {
    const hands = [0, 1].map((slot) => {
      const roll = dice() + 0.5
      const was = state[slot]
      if (!was && roll < 0.2) { state[slot] = true; return at(roll * 1600, 300, { pinching: true, grabbed: true }) }
      if (was && roll < 0.15) { state[slot] = false; return roll < 0.05 ? { ...away, released: true, lost: true, flick: roll < 0.02 ? 'top' : null } : at(500, 300, { released: true }) }
      if (was) return at(roll * 1600, 300, { pinching: true, flick: roll > 0.97 ? 'left' : null })
      return roll > 0.6 ? away : at(roll * 1600, 300)
    })
    for (const action of wild.step(hands)) {
      held += { press: 1, release: -1, throw: -1, resizeBegin: 1, resizeEnd: -1 }[action.type] ?? 0
      assert.ok(held === 0 || held === 1, `step ${i}: ${action.type} leaves ${held} held`)
      if (action.type === 'drag' || action.type === 'resize') assert.equal(held, 1, `step ${i}: ${action.type} with nothing held`)
    }
  }
  for (const action of wild.reset()) held += { release: -1, resizeEnd: -1 }[action.type] ?? 0
  assert.equal(held, 0, 'after a thousand random frames and turning off, nothing is held')
  console.log('ok  every pick-up is followed by exactly one put-down')
}

console.log('ok  air hands logic')
