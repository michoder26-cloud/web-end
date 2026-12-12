// "Air hands", the thinking part: no page, no camera, no MediaPipe in here. It turns the 21 points of each hand,
// frame by frame, into a steady pointer, one clean pick-up and one clean put-down, a two-hand resize and a
// throw-away flick. public/hands.js feeds it and passes what it says on to the editor. Tested in tests/hands.mjs.
//
// A classic script: the browser gets window.WeHandsCore; Node (CommonJS) gets module.exports.
(function (root) {
  'use strict'

  const defaults = {
    // The camera picture is 640 x 480. Distances are measured with x stretched by this, so a hand turned sideways
    // measures the same as one held upright.
    aspect: 4 / 3,
    // Pinch: thumb tip to index tip, in hand sizes, so it does not matter how far the hand is from the camera.
    // Two thresholds (hysteresis): closing below the first picks up, and only opening past the second puts down.
    grabBelow: 0.28,
    releaseAbove: 0.42,
    // A threshold has to stay crossed this long. At 30 pictures a second: two in a row to pick up, three to put down.
    grabHoldMs: 30,
    releaseHoldMs: 60,
    // A hand the camera loses for less than this keeps what it holds.
    graceMs: 150,
    // The window edges are reached while the hand is still inside the picture. The bottom margin is the largest:
    // there the wrist leaves the picture first, and the hand is lost with it.
    marginX: 0.15,
    marginTop: 0.12,
    marginBottom: 0.25,
    // One Euro filter (Casiez, Roussel, Vogel, CHI 2012), on window pixels. minCutoff (Hz) sets how steady a still
    // hand is, beta how fast the filter opens up with speed (Hz per pixel/second), dCutoff smooths the speed itself.
    minCutoff: 1.0,
    beta: 0.007,
    dCutoff: 1.0,
    // Flick: the speed over the last flickWindowMs, in window sizes per second, toward an edge, ending in the strip
    // along that edge (flickZone, a share of the window) or past it.
    flickWindowMs: 200,
    flickSpeed: 1.6,
    flickZone: 0.08,
    // A hand lost in mid-throw is taken to have gone on as it was going, for at most this long.
    flickCoastMs: 200,
    // Two-hand resize: the size follows the distance between the hands, within these limits. Hands that start
    // closer together than resizeMinSpan pixels count as that far apart, so a twitch is not a giant change.
    resizeMin: 0.25,
    resizeMax: 4,
    resizeMinSpan: 60,
    // A hand does not jump further than this (share of the picture) between two frames; further away is another hand.
    maxJump: 0.35,
  }

  const finite = (value) => typeof value === 'number' && Number.isFinite(value)
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

  // ---- One Euro filter --------------------------------------------------------------------------------------------
  class LowPass {
    constructor() { this.value = null }
    filter(value, alpha) {
      this.value = this.value === null ? value : alpha * value + (1 - alpha) * this.value
      return this.value
    }
  }
  const alphaFor = (cutoff, seconds) => 1 / (1 + 1 / (2 * Math.PI * cutoff) / seconds)
  class OneEuro {
    constructor(options) {
      const o = { ...defaults, ...options }
      this.minCutoff = o.minCutoff
      this.beta = o.beta
      this.dCutoff = o.dCutoff
      this.reset()
    }
    reset() {
      this.x = new LowPass()
      this.dx = new LowPass()
      this.last = null
      this.time = null
    }
    /** `time` in milliseconds. */
    filter(value, time) {
      if (!finite(value)) return this.x.value ?? 0
      if (this.time === null || !(time > this.time)) {
        // The first sample, or two with the same time: no speed to go on.
        if (this.time === null) { this.time = time; this.last = value; return this.x.filter(value, 1) }
        return this.x.value
      }
      const seconds = (time - this.time) / 1000
      this.time = time
      const speed = this.dx.filter((value - this.last) / seconds, alphaFor(this.dCutoff, seconds))
      this.last = value
      return this.x.filter(value, alphaFor(this.minCutoff + this.beta * Math.abs(speed), seconds))
    }
  }

  // ---- Camera picture (0..1) to window pixels ----------------------------------------------------------------------
  /** Mirrored, like looking in a mirror. x and y stay inside the window; rawX and rawY may lie outside it. */
  const mapToViewport = (nx, ny, view, options) => {
    const o = options ? { ...defaults, ...options } : defaults
    const width = Math.max(1, view?.width || 1)
    const height = Math.max(1, view?.height || 1)
    const u = 1 - (finite(nx) ? nx : 0.5)
    const v = finite(ny) ? ny : 0.5
    const rawX = ((u - o.marginX) / (1 - 2 * o.marginX)) * width
    const rawY = ((v - o.marginTop) / (1 - o.marginTop - o.marginBottom)) * height
    return { x: clamp(rawX, 0, width - 1), y: clamp(rawY, 0, height - 1), rawX, rawY }
  }

  // ---- The hand's points -------------------------------------------------------------------------------------------
  // MediaPipe's numbering: 0 wrist, 4 thumb tip, 5 index knuckle, 8 index tip, 9 middle knuckle, 17 little knuckle.
  const NEEDED = [0, 4, 5, 8, 9, 17]
  const usable = (landmarks) => Boolean(landmarks) && landmarks.length >= 21 && NEEDED.every((i) => landmarks[i] && finite(landmarks[i].x) && finite(landmarks[i].y))
  const apart = (a, b, aspect) => Math.hypot((a.x - b.x) * aspect, a.y - b.y)
  /** Thumb tip to index tip, in hand sizes. null when the points are no good. */
  const pinchRatio = (landmarks, aspect = defaults.aspect) => {
    if (!usable(landmarks)) return null
    // Palm length, or palm width when the palm points at the camera and looks short.
    const size = Math.max(apart(landmarks[0], landmarks[9], aspect), 1.3 * apart(landmarks[5], landmarks[17], aspect))
    if (!(size > 1e-6)) return null
    return apart(landmarks[4], landmarks[8], aspect) / size
  }
  /** Where the hand points: between thumb tip and index tip, so the spot does not jump when the fingers close. */
  const pinchPoint = (landmarks) => ({ x: (landmarks[4].x + landmarks[8].x) / 2, y: (landmarks[4].y + landmarks[8].y) / 2 })

  // ---- Flick -------------------------------------------------------------------------------------------------------
  /**
   * 'left' | 'right' | 'top' | 'bottom' when the samples ({x, y, t} in window pixels and ms, oldest first) end in a
   * fast move across that edge, else null. `now`: the hand has been out of sight since the last sample.
   */
  const flickEdge = (samples, view, options) => {
    const o = options ? { ...defaults, ...options } : defaults
    if (!samples || samples.length < 3) return null
    const last = samples[samples.length - 1]
    const recent = samples.filter((one) => one.t >= last.t - o.flickWindowMs)
    if (recent.length < 3) return null
    // A throw is one steady sweep: the last moments in which every step went the same way. A single frame in which
    // the tracker puts the hand somewhere else is one step, and one step is not a sweep.
    const end = recent.length - 1
    const across = Math.abs(recent[end].x - recent[end - 1].x) / view.width >= Math.abs(recent[end].y - recent[end - 1].y) / view.height
    const stepAt = (index) => (across ? (recent[index].x - recent[index - 1].x) / view.width : (recent[index].y - recent[index - 1].y) / view.height)
    const way = Math.sign(stepAt(end))
    let from = end
    while (from > 0 && stepAt(from) * way >= 0.004) from--
    if (end - from < 2) return null
    const first = recent[from]
    const seconds = (last.t - first.t) / 1000
    if (!(seconds >= 0.05)) return null
    const vx = (last.x - first.x) / view.width / seconds
    const vy = (last.y - first.y) / view.height / seconds
    const coast = finite(o.now) ? clamp(o.now - last.t, 0, o.flickCoastMs) / 1000 : 0
    const x = last.x / view.width + vx * coast
    const y = last.y / view.height + vy * coast
    if (Math.abs(vx) >= Math.abs(vy)) {
      if (Math.abs(vx) < o.flickSpeed) return null
      if (vx > 0) return x >= 1 - o.flickZone ? 'right' : null
      return x <= o.flickZone ? 'left' : null
    }
    if (Math.abs(vy) < o.flickSpeed) return null
    if (vy > 0) return y >= 1 - o.flickZone ? 'bottom' : null
    return y <= o.flickZone ? 'top' : null
  }

  // ---- One hand ----------------------------------------------------------------------------------------------------
  const nothing = () => ({ present: false, x: 0, y: 0, pinching: false, grabbed: false, released: false, lost: false, flick: null, ratio: null })
  class HandTracker {
    constructor(options) {
      this.o = { ...defaults, ...options }
      this.fx = new OneEuro(this.o)
      this.fy = new OneEuro(this.o)
      this.clear()
    }
    clear() {
      this.fx.reset()
      this.fy.reset()
      this.seen = null
      this.pinching = false
      /** A hand has to be seen open before it can pick anything up: one that comes into the picture as a fist does nothing. */
      this.opened = false
      this.closing = null
      this.opening = null
      this.samples = []
      this.x = 0
      this.y = 0
      this.ratio = null
      /** Where the hand was last seen in the camera picture, for telling two hands apart. null: not there. */
      this.at = null
    }
    /** Lets go of everything. The answer says whether a put-down is owed (`released`). */
    reset() {
      const out = nothing()
      out.released = this.pinching
      this.clear()
      return out
    }
    /**
     * One frame. `landmarks`: the 21 points of this hand, or null when the camera did not find it.
     * `time` in ms, `view` {width, height} of the window.
     * Answer: present, x, y (window pixels), pinching, and for this frame only: grabbed, released (lost: because the
     * hand went missing), flick (an edge name while a held hand shoots across that edge).
     */
    update(landmarks, time, view) {
      const o = this.o
      const ratio = pinchRatio(landmarks, o.aspect)
      if (ratio === null) return this.missing(time, view)
      const point = pinchPoint(landmarks)
      const place = mapToViewport(point.x, point.y, view, o)
      this.seen = time
      this.at = point
      this.ratio = ratio
      this.x = clamp(this.fx.filter(place.rawX, time), 0, view.width - 1)
      this.y = clamp(this.fy.filter(place.rawY, time), 0, view.height - 1)
      // The flick is read from the unfiltered places: the filter trails behind a fast hand.
      this.samples.push({ x: place.rawX, y: place.rawY, t: time })
      while (this.samples.length && this.samples[0].t < time - o.flickWindowMs - 100) this.samples.shift()
      const out = nothing()
      if (ratio > o.releaseAbove) this.opened = true
      if (!this.pinching) {
        if (ratio < o.grabBelow && this.opened) {
          if (this.closing === null) this.closing = time
          if (time - this.closing >= o.grabHoldMs) { this.pinching = true; this.opening = null; out.grabbed = true }
        } else this.closing = null
      } else if (ratio > o.releaseAbove) {
        if (this.opening === null) this.opening = time
        if (time - this.opening >= o.releaseHoldMs) { this.pinching = false; this.closing = null; out.released = true }
      } else this.opening = null
      out.present = true
      out.x = this.x
      out.y = this.y
      out.ratio = ratio
      out.pinching = this.pinching
      if (this.pinching && !out.grabbed) out.flick = flickEdge(this.samples, view, o)
      return out
    }
    missing(time, view) {
      const out = nothing()
      if (this.seen === null) return out
      if (time - this.seen < this.o.graceMs && time >= this.seen) {
        // A short gap: everything waits as it was.
        out.present = true
        out.x = this.x
        out.y = this.y
        out.ratio = this.ratio
        out.pinching = this.pinching
        return out
      }
      if (this.pinching) {
        out.released = true
        out.lost = true
        out.flick = flickEdge(this.samples, view, { ...this.o, now: time })
      }
      this.clear()
      return out
    }
  }

  // ---- Which hand is which -----------------------------------------------------------------------------------------
  /**
   * `slots`: where each tracked hand was last seen ({x, y} in the picture) or null for a free slot.
   * `points`: where the camera sees hands now. Answer: for each slot, the index into `points`, or -1.
   * The nearest pairs go together; a hand that is too far from every known one takes a free slot.
   */
  const matchHands = (slots, points, maxJump = defaults.maxJump) => {
    const result = slots.map(() => -1)
    const taken = new Set()
    const pairs = []
    slots.forEach((slot, s) => {
      if (!slot) return
      points.forEach((point, p) => {
        const gap = Math.hypot(point.x - slot.x, point.y - slot.y)
        if (gap <= maxJump) pairs.push({ s, p, gap })
      })
    })
    pairs.sort((a, b) => a.gap - b.gap)
    for (const { s, p } of pairs) {
      if (result[s] !== -1 || taken.has(p)) continue
      result[s] = p
      taken.add(p)
    }
    points.forEach((_, p) => {
      if (taken.has(p)) return
      const free = slots.findIndex((slot, s) => !slot && result[s] === -1)
      if (free === -1) return
      result[free] = p
      taken.add(p)
    })
    return result
  }

  // ---- Two hands: resize -------------------------------------------------------------------------------------------
  /** Where the two hands are when the resize begins. Side by side pulls the right edge, one above the other the
   *  bottom edge, on a slant the corner. The side stays the same until the resize ends. */
  const resizeStart = (a, b) => {
    const spanX = Math.abs(b.x - a.x)
    const spanY = Math.abs(b.y - a.y)
    const side = spanX >= 2 * spanY ? 'e' : spanY >= 2 * spanX ? 's' : 'se'
    return { side, spanX, spanY, span: Math.hypot(spanX, spanY) }
  }
  /** How far the handle of `start.side` has to be dragged, for a part that was `box` {width, height} at the start. */
  const resizeDelta = (start, a, b, box, options) => {
    const o = options ? { ...defaults, ...options } : defaults
    const now = start.side === 'e' ? Math.abs(b.x - a.x) : start.side === 's' ? Math.abs(b.y - a.y) : Math.hypot(b.x - a.x, b.y - a.y)
    const was = Math.max(o.resizeMinSpan, start.side === 'e' ? start.spanX : start.side === 's' ? start.spanY : start.span)
    const ratio = clamp(now / was, o.resizeMin, o.resizeMax)
    return {
      dx: start.side === 's' ? 0 : Math.round(box.width * (ratio - 1)) + 0,
      dy: start.side === 'e' ? 0 : Math.round(box.height * (ratio - 1)) + 0,
      ratio,
    }
  }

  // ---- The director: what the editor is told -----------------------------------------------------------------------
  /**
   * Takes what the two trackers say each frame and answers with a short list of actions:
   *   hover                         nothing is held
   *   press {hand, x, y, resume?}   a hand closed: pick up what is under it (resume: the part it held before)
   *   drag {hand, x, y}             the held part follows
   *   release                       put it down
   *   throw {edge}                  put it down and throw it away
   *   resizeBegin {a, b}            a second hand closed (the held part was put down first)
   *   resize {a, b}                 a and b: {x, y} of the two hands
   *   resizeEnd                     one of them opened
   * Every press and every resizeBegin is closed by exactly one release, throw or resizeEnd, whatever the hands do.
   */
  class Director {
    constructor() {
      this.mode = 'idle'
      this.owner = -1
    }
    /** Closes whatever is open (turning off, Escape, the tab hidden). */
    reset() {
      const actions = this.mode === 'move' ? [{ type: 'release' }] : this.mode === 'resize' ? [{ type: 'resizeEnd' }] : []
      this.mode = 'idle'
      this.owner = -1
      return actions
    }
    step(hands) {
      const actions = []
      const spot = (hand) => ({ x: hand.x, y: hand.y })
      const press = (index, resume) => {
        // resume: this hand was already holding the part (after a resize); it carries the same part on.
        actions.push({ type: 'press', hand: index, x: hands[index].x, y: hands[index].y, ...(resume ? { resume: true } : {}) })
        this.mode = 'move'
        this.owner = index
      }
      const join = () => {
        // The second hand: the move ends where it is, and the two hands take the part between them.
        actions.push({ type: 'release' }, { type: 'resizeBegin', a: spot(hands[this.owner]), b: spot(hands[1 - this.owner]) })
        this.mode = 'resize'
      }
      const idle = () => {
        this.mode = 'idle'
        this.owner = -1
        const index = hands.findIndex((hand) => hand.present && hand.grabbed)
        if (index === -1) return
        press(index)
        const other = hands[1 - index]
        if (other.present && other.grabbed) join()
      }
      if (this.mode === 'idle') {
        idle()
      } else if (this.mode === 'move') {
        const hand = hands[this.owner]
        const other = hands[1 - this.owner]
        if (hand.released || !hand.pinching || !hand.present) {
          actions.push(hand.flick ? { type: 'throw', edge: hand.flick } : { type: 'release' })
          idle()
        } else if (hand.flick) {
          actions.push({ type: 'throw', edge: hand.flick })
          this.mode = 'idle'
          this.owner = -1
        } else if (other.present && other.grabbed) join()
        else actions.push({ type: 'drag', hand: this.owner, x: hand.x, y: hand.y })
      } else {
        const a = hands[this.owner]
        const b = hands[1 - this.owner]
        const holds = (hand) => hand.present && hand.pinching && !hand.released
        if (holds(a) && holds(b)) actions.push({ type: 'resize', a: spot(a), b: spot(b) })
        else {
          actions.push({ type: 'resizeEnd' })
          const left = holds(a) ? this.owner : holds(b) ? 1 - this.owner : -1
          this.mode = 'idle'
          this.owner = -1
          // The hand that is still closed carries the part on.
          if (left !== -1) press(left, true)
        }
      }
      if (!actions.length) actions.push({ type: 'hover' })
      return actions
    }
  }

  const api = { defaults, OneEuro, mapToViewport, pinchRatio, pinchPoint, flickEdge, HandTracker, matchHands, resizeStart, resizeDelta, Director }
  root.WeHandsCore = api
  if (typeof module === 'object' && module && module.exports) module.exports = api
})(typeof window !== 'undefined' ? window : globalThis)
