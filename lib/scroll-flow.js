// The scroll, as something fluid. Pure JS: no Vue, no WebGL, so it is easy to test and
// every shader on the page can read the same motion.
//
// The shaders do not want "how far was the page scrolled", they want a feeling: a push
// when the wheel starts, a little overshoot, a settle once it stops. That is what this
// makes from the scroll position, in two parts:
//
//   control  four numbers from -1 to 1, the scroll speed a few moments ago, newest first.
//            The newest one is a spring (it overshoots a little and wobbles back), every
//            next one trails the one before. The shader uses them as the control points
//            of a cubic bezier curve across the screen, see assets/shaders/utils/flow.glsl
//   phase    where the page is scrolled to, in radians. It slides the colours across the
//            pattern while the page moves, and it only depends on the position, so the
//            hero and the heading always agree on it
//
// Whoever draws a frame asks for the flow with the current scroll position. Several
// shaders can ask in the same frame, the motion is only stepped once.

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

// the scroll speed, in pixels per frame at 60 fps, that counts as "hard": tanh squeezes
// it into -1..1 without a hard edge (10px is about 0.35, 20px about 0.6, 50px about 0.95)
const SPEED_SCALE = 0.035;

// the newest control point: a spring that is a little underdamped, about 8% overshoot
const HEAD_OMEGA = 13;
const HEAD_ZETA = 0.62;

// the other three follow the one before with these delays, in seconds
const LAG = [0.12, 0.2, 0.32];

// the spring is stepped in pieces of at most this long, so a slow frame cannot blow it up
const MAX_STEP = 0.008;

// nobody asked for the flow for this long (the shader was off screen, the tab was in the
// background): start calm instead of replaying the scroll that happened in between
const GAP_MS = 250;

// two asks closer than this are the same frame
const SAME_FRAME_MS = 3;

// the spring may swing past 1 a little, the shaders do not need more than that
const LIMIT = 1.25;

// radians the colours slide per screen of scrolling, and where the number wraps: a
// multiple of 4 pi, so the sin and cos of it (and of half of it) do not jump
const PHASE_PER_SCREEN = 2.2;
const PHASE_WRAP = Math.PI * 4 * 32;

/**
 * @param {object} [options]
 * @param {() => number} [options.now] milliseconds
 * @param {() => number} [options.viewportHeight] pixels
 */
export function createScrollFlow({
  now = () => (typeof performance === 'undefined' ? Date.now() : performance.now()),
  viewportHeight = () => (typeof window === 'undefined' ? 800 : window.innerHeight),
} = {}) {
  // handed out as it is, shaders copy what they need
  const state = { control: [0, 0, 0, 0], phase: 0 };

  const head = { value: 0, velocity: 0 };

  let lastY = null;
  let lastTime = -Infinity;

  const phaseOf = (scrollY) =>
    ((scrollY / Math.max(viewportHeight(), 1)) * PHASE_PER_SCREEN) % PHASE_WRAP;

  function calm(scrollY, time) {
    head.value = 0;
    head.velocity = 0;
    state.control.fill(0);

    lastY = scrollY;
    lastTime = time;
  }

  /**
   * @param {number} scrollY the scroll position in pixels, smoothed or not
   * @param {object} [options]
   * @param {boolean} [options.still=false] reduced motion: nothing bends, nothing slides
   * @returns {{ control: number[], phase: number }} the same object every time
   */
  function sample(scrollY, { still = false } = {}) {
    const time = now();

    if (!still && time - lastTime < SAME_FRAME_MS && time >= lastTime)
      return state;

    if (still) {
      calm(scrollY, time);
      state.phase = 0;

      return state;
    }

    state.phase = phaseOf(scrollY);

    const gap = time - lastTime;

    if (lastY === null || gap > GAP_MS || gap < 0) {
      calm(scrollY, time);

      return state;
    }

    const dt = Math.min(gap, 64) / 1000;
    const frames = (dt * 1000) / 16.67;

    // how hard the page is moving right now
    const target = Math.tanh(((scrollY - lastY) / frames) * SPEED_SCALE);

    for (let left = dt; left > 1e-6; ) {
      const step = Math.min(MAX_STEP, left);
      const pull = HEAD_OMEGA * HEAD_OMEGA * (target - head.value);
      const drag = 2 * HEAD_ZETA * HEAD_OMEGA * head.velocity;

      head.velocity += (pull - drag) * step;
      head.value += head.velocity * step;
      left -= step;
    }

    const { control } = state;

    control[0] = clamp(head.value, -LIMIT, LIMIT);

    for (let i = 1; i < control.length; i++)
      control[i] += (control[i - 1] - control[i]) * (1 - Math.exp(-dt / LAG[i - 1]));

    lastY = scrollY;
    lastTime = time;

    return state;
  }

  /** Back to standing still, for when the page jumps somewhere else. */
  function reset() {
    lastY = null;
    lastTime = -Infinity;

    head.value = 0;
    head.velocity = 0;
    state.control.fill(0);
  }

  return { sample, reset };
}

const shared = createScrollFlow();

/**
 * The flow of the page right now, the same for every shader.
 *
 * @param {number} scrollY the scroll position in pixels
 * @param {{ still?: boolean }} [options] `still` is for reduced motion
 */
export const sampleFlow = shared.sample;

export const resetFlow = shared.reset;
