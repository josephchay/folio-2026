// Palettes the shaders walk through on their own: the hero and the heading of
// the contribution section both use them. The cycle itself lives in
// lib/shader-colors.js, the clock the two shaders share in lib/shader-cycle.js.
//
// Same format as colors.js, but a palette has four colours. They fade into each
// other along a stripe, from the secondary colour to the primary colour:
//
//   color3 (secondary) -> color4 -> color5 -> color2 (primary)
//
// color1 (the background / ink) is not part of a palette: it stays tied to the
// page colour (WhitePinkGreen.color1), so the fade at the bottom of the header
// keeps matching it however the stripe colours move.
//
//   VALUES: [r, g, b], 0-255, one for the dark theme and one for the light theme.

import { WhitePinkGreen } from './colors.js';

// Everything after the first palette turns all four colours round the hue wheel
// in steps of 40 degrees (in OKLCH, so brightness and saturation stay the same).
// That keeps every palette in the same soft pastel family and keeps the contrast
// the white title (mix-blend-mode: difference) relies on. Yellowish mid-tones are
// lifted and softened a little, at this brightness they would turn into mustard
// and khaki.

// Sage, sky, lavender & blush: the original pink and green pair with two
// colours between them. Every page load starts here.
const sageBlush = {
  color2: WhitePinkGreen.color2, // blush
  color3: WhitePinkGreen.color3, // sage
  color4: { dark: [117, 199, 220], light: [80, 182, 206] }, // sky
  color5: { dark: [206, 206, 249], light: [179, 176, 244] }, // lavender
};

// Teal, cornflower, orchid & peach (hue +40)
const tealPeach = {
  color2: { dark: [255, 232, 224], light: [255, 189, 167] }, // peach
  color3: { dark: [90, 181, 173], light: [55, 171, 162] }, // teal
  color4: { dark: [149, 188, 239], light: [124, 169, 228] }, // cornflower
  color5: { dark: [232, 198, 232], light: [217, 164, 218] }, // orchid
};

// Azure, lilac, rose & cream (hue +80)
const azureCream = {
  color2: { dark: [248, 236, 216], light: [250, 220, 174] }, // cream
  color3: { dark: [100, 174, 207], light: [71, 163, 200] }, // azure
  color4: { dark: [189, 174, 234], light: [171, 153, 222] }, // lilac
  color5: { dark: [246, 195, 204], light: [238, 159, 175] }, // rose
};

// Periwinkle, mauve, peach & pale lime (hue +120)
const periwinkleLime = {
  color2: { dark: [235, 241, 219], light: [211, 224, 167] }, // pale lime
  color3: { dark: [140, 162, 219], light: [124, 148, 214] }, // periwinkle
  color4: { dark: [220, 165, 206], light: [206, 142, 190] }, // mauve
  color5: { dark: [246, 202, 181], light: [239, 172, 141] }, // peach
};

// Violet, coral, butter & mint (hue +160)
const violetMint = {
  color2: { dark: [222, 244, 231], light: [153, 224, 184] }, // mint
  color3: { dark: [179, 149, 206], light: [168, 133, 199] }, // violet
  color4: { dark: [234, 163, 166], light: [222, 140, 145] }, // coral
  color5: { dark: [234, 218, 184], light: [228, 205, 155] }, // butter
};

// Dusty rose, apricot, pistachio & aqua (hue +200)
const roseAqua = {
  color2: { dark: [216, 244, 245], light: [129, 223, 227] }, // aqua
  color3: { dark: [205, 141, 173], light: [197, 124, 162] }, // dusty rose
  color4: { dark: [228, 176, 140], light: [219, 161, 120] }, // apricot
  color5: { dark: [205, 221, 182], light: [179, 204, 143] }, // pistachio
};

// A few more steps would run into olive and khaki, which look drab next to the
// rest. So instead of going all the way round, the cycle turns back the way it
// came: sage -> ... -> dusty rose -> ... -> sage.
const walk = [
  sageBlush,
  tealPeach,
  azureCream,
  periwinkleLime,
  violetMint,
  roseAqua,
];

export const colorCycle = {
  // false keeps both shaders on the first palette, like before
  enabled: true,

  // seconds a colour stays as it is...
  holdSeconds: 2,
  // ...and seconds the fade into the next palette takes
  fadeSeconds: 6,
  // The four colours do not move all at once: each one sets off this many
  // seconds after the one before it, so there are always colours in different
  // stages of fading. 0 moves them together.
  staggerSeconds: 1,

  palettes: [...walk, ...walk.slice(1, -1).reverse()],
};
