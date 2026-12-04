// Colour helpers for the shaders (the hero and the contribution heading). Pure
// functions: no Vue, no WebGL, so they are easy to test and to reuse for other
// shaders on the site.
//
// Colours are [r, g, b] arrays in the 0-255 range, the same format that
// assets/shaders/colors.js uses (the fragment shader divides by 255 itself).

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const lerp = (from, to, t) => from + (to - from) * t;

// zero speed at both ends, so a colour fade starts and stops without a visible "kick"
const smootherstep = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// --- sRGB <-> OKLab / OKLCH (https://bottosson.github.io/posts/oklab/) --------
//
// OKLCH is used for the fades because it keeps the perceived lightness and
// saturation steady, so a pink that turns into a blue passes through other
// pastels instead of a muddy grey the way a plain RGB mix does.

const toLinear = (c) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const fromLinear = (c) =>
  c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;

/** @param {number[]} rgb 0-255 @returns {number[]} [lightness 0-1, chroma, hue in degrees] */
export function rgbToOklch([r, g, b]) {
  const lr = toLinear(r / 255);
  const lg = toLinear(g / 255);
  const lb = toLinear(b / 255);

  const l = Math.cbrt(
    0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb,
  );
  const m = Math.cbrt(
    0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb,
  );
  const s = Math.cbrt(
    0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb,
  );

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const hue = (Math.atan2(bb, a) * 180) / Math.PI;

  return [L, Math.hypot(a, bb), hue < 0 ? hue + 360 : hue];
}

// linear sRGB of an OKLCH colour, not clamped yet
function oklchToLinear(L, C, hue) {
  const radians = (hue * Math.PI) / 180;
  const a = C * Math.cos(radians);
  const b = C * Math.sin(radians);

  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const isInGamut = ([r, g, b]) =>
  r >= -0.0005 &&
  r <= 1.0005 &&
  g >= -0.0005 &&
  g <= 1.0005 &&
  b >= -0.0005 &&
  b <= 1.0005;

/**
 * @param {number[]} lch [lightness, chroma, hue]
 * @returns {number[]} rgb 0-255. A colour a screen cannot show is made less
 *   saturated until it fits, which keeps its hue (clamping channels would shift it).
 */
export function oklchToRgb([L, C, hue]) {
  let linear = oklchToLinear(L, C, hue);

  if (!isInGamut(linear)) {
    let low = 0;
    let high = C;

    for (let i = 0; i < 12; i++) {
      const middle = (low + high) / 2;

      if (isInGamut(oklchToLinear(L, middle, hue))) low = middle;
      else high = middle;
    }

    linear = oklchToLinear(L, low, hue);
  }

  return linear.map((c) => clamp(fromLinear(clamp(c, 0, 1)), 0, 1) * 255);
}

/** Plain mix in RGB. Good enough for the short dark/light fade. */
export function mixRgb(from, to, t) {
  return [
    lerp(from[0], to[0], t),
    lerp(from[1], to[1], t),
    lerp(from[2], to[2], t),
  ];
}

/** Mix two [L, C, hue] colours, taking the short way round the hue wheel. */
export function mixOklch(from, to, t) {
  // the hue of a grey is meaningless, so follow the other colour instead of
  // sweeping through the whole wheel
  const fromHue = from[1] < 1e-4 ? to[2] : from[2];
  const toHue = to[1] < 1e-4 ? from[2] : to[2];

  let delta = toHue - fromHue;
  if (delta > 180) delta -= 360;
  else if (delta < -180) delta += 360;

  return [
    lerp(from[0], to[0], t),
    lerp(from[1], to[1], t),
    (((fromHue + delta * t) % 360) + 360) % 360,
  ];
}

// --- the colour cycle ----------------------------------------------------------

// The colours of a palette in the order they sit along a stripe: color3 is the
// secondary end, color2 the primary end, color4 and color5 fade between them.
const RAMP = ['color3', 'color4', 'color5', 'color2'];
const THEMES = ['dark', 'light'];

function assertPalette(palette, index) {
  for (const name of RAMP)
    for (const theme of THEMES) {
      const rgb = palette?.[name]?.[theme];

      if (
        !Array.isArray(rgb) ||
        rgb.length !== 3 ||
        rgb.some((c) => !Number.isFinite(c))
      )
        throw new TypeError(
          `palette #${index} needs ${name}.${theme} as [r, g, b] (0-255)`,
        );
    }
}

/**
 * Walks through a list of palettes on its own. Every colour of a palette holds
 * for `holdSeconds`, fades into its counterpart in the next palette for
 * `fadeSeconds`, and loops forever.
 *
 * The four colours do not move all at once: each one sets off `staggerSeconds`
 * after the one before it (color3 first, color2 last), so a stripe always has
 * several colours in different stages of fading. Until its turn comes a colour
 * stays on the first palette, so the first palette shows up exactly as written.
 *
 * `color1` is the background / ink and takes no part, it stays tied to the page
 * colour so the fade at the bottom of the header keeps matching it.
 *
 * @typedef {{ dark: number[], light: number[] }} ThemeColor
 * @typedef {{ color2: ThemeColor, color3: ThemeColor, color4: ThemeColor, color5: ThemeColor }} Palette
 *
 * @param {object} options
 * @param {Palette[]} options.palettes
 * @param {number} [options.holdSeconds=6]
 * @param {number} [options.fadeSeconds=5]
 * @param {number} [options.staggerSeconds=0] 0 moves the four colours together
 * @param {boolean} [options.enabled=true] false pins the first palette
 */
export function createColorCycle({
  palettes,
  holdSeconds = 6,
  fadeSeconds = 5,
  staggerSeconds = 0,
  enabled = true,
}) {
  if (!Array.isArray(palettes) || palettes.length === 0)
    throw new TypeError('createColorCycle needs at least one palette');

  palettes.forEach(assertPalette);

  const hold = Math.max(holdSeconds, 0);
  const fade = Math.max(fadeSeconds, 0.001);
  const stagger = Math.max(staggerSeconds, 0);
  const segment = hold + fade;
  const isCycling = enabled && palettes.length > 1;

  // converted once, so a frame only has to mix and convert back
  const lch = palettes.map((palette) =>
    Object.fromEntries(
      RAMP.map((name) => [
        name,
        Object.fromEntries(
          THEMES.map((theme) => [theme, rgbToOklch(palette[name][theme])]),
        ),
      ]),
    ),
  );

  /** seconds the whole loop takes */
  const duration = segment * palettes.length;

  /**
   * Where one colour of the cycle is at `seconds`: which palette it comes from,
   * which one it fades into, and how far that fade has got (0 while holding).
   *
   * @param {number} seconds time since the cycle started
   * @param {number} [stop=0] place of the colour along the stripe, 0 is color3
   */
  function locate(seconds, stop = 0) {
    if (!isCycling) return { from: 0, to: 0, blend: 0 };

    const phase = Math.max(seconds - stop * stagger, 0) % duration;
    const from = Math.floor(phase / segment);
    const local = phase - from * segment;

    return {
      from,
      to: (from + 1) % palettes.length,
      blend: local <= hold ? 0 : smootherstep((local - hold) / fade),
    };
  }

  /**
   * @param {number} seconds time since the cycle started
   * @param {number} [darkMix=1] 0 gives the light theme colours, 1 the dark ones
   * @returns {{ color2: number[], color3: number[], color4: number[], color5: number[] }} rgb 0-255
   */
  function sample(seconds, darkMix = 1) {
    const out = {};

    RAMP.forEach((name, stop) => {
      const { from, to, blend } = locate(seconds, stop);

      const pick = (theme) =>
        oklchToRgb(
          blend === 0
            ? lch[from][name][theme]
            : mixOklch(lch[from][name][theme], lch[to][name][theme], blend),
        );

      out[name] =
        darkMix >= 1
          ? pick('dark')
          : darkMix <= 0
            ? pick('light')
            : mixRgb(pick('light'), pick('dark'), darkMix);
    });

    return out;
  }

  return { sample, locate, duration, isCycling, count: palettes.length };
}
