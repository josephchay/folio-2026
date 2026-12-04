// The one colour cycle the whole site shares. The hero and the heading of the
// contribution section both read their colours from it, on the same clock, so
// they always show the same colours at the same moment.
//
// The palettes live in assets/shaders/palettes.js, the maths in
// lib/shader-colors.js.

import { colorCycle } from '../assets/shaders/palettes.js';
import { createColorCycle } from './shader-colors.js';

export const shaderCycle = createColorCycle(colorCycle);

// the clock starts the first time a shader asks for it
let startedAt = null;

/**
 * @returns {number} seconds since the first shader started, the same for
 *   every shader that asks. Keeps running while a shader is off screen.
 */
export function cycleSeconds() {
  const now = performance.now();

  if (startedAt === null) startedAt = now;

  return (now - startedAt) / 1000;
}
