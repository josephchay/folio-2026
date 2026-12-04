// One look for every shader on the page.
//
// The hero background and the contribution heading both ask for the look that is on
// screen right now, so they are always on the same colours and the same design, however
// long ago each of them started. The looks themselves are in assets/shaders/palettes.js.

import { colorCycle, designs } from '../assets/shaders/palettes.js';
import { createColorCycle } from './shader-colors.js';

const cycle = createColorCycle({ ...colorCycle, designs });

const now = () =>
  typeof performance === 'undefined' ? Date.now() : performance.now();

// the clock every shader reads, in milliseconds
let origin = now();

/** Starts the loop again from the first look. The hero calls it when it comes on screen. */
export function restartLook() {
  origin = now();
}

/**
 * The look on screen right now.
 *
 * @param {object} [options]
 * @param {number} [options.darkMix=1] 0 gives the light theme colours, 1 the dark ones,
 *   anything between mixes them (that is what the fade between the themes uses)
 * @param {boolean} [options.still=false] true pins the first look, for reduced motion
 * @returns {{
 *   color2: number[], color3: number[], color4: number[], color5: number[],
 *   designFrom: number, designTo: number, designBlend: number
 * }} colours as rgb 0-255, designs as the numbers the shader knows
 */
export function sampleLook({ darkMix = 1, still = false } = {}) {
  return cycle.sample(still ? 0 : (now() - origin) / 1000, darkMix);
}

export { designs };
