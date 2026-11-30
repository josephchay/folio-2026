// Palettes the header shader walks through on its own.
// The cycle itself lives in lib/shader-colors.js.
//
// Same format as colors.js, but only color2 (primary) and color3 (secondary)
// are used. color1 is the background: it stays tied to the page colour
// (WhitePinkGreen.color1), so the fade at the bottom of the header keeps
// matching it however the pattern colours move.
//
//   VALUES: [r, g, b], 0-255, one for the dark theme and one for the light theme.

import { WhitePinkGreen } from './colors.js';

// Everything after the first palette is the original pink and green pair with
// its hue turned (in OKLCH, so brightness and saturation stay the same). That
// keeps all of them in the same soft pastel family and keeps the contrast the
// white title (mix-blend-mode: difference) relies on.

// Blush & sage: the original look, and where every page load starts.
const blushSage = {
  color2: WhitePinkGreen.color2,
  color3: WhitePinkGreen.color3,
};

// Peach & teal (hue +60)
const peachTeal = {
  color2: { dark: [255, 233, 216], light: [249, 192, 145] },
  color3: { dark: [89, 179, 192], light: [52, 168, 183] },
};

// Lime & periwinkle (hue +120)
const limePeriwinkle = {
  color2: { dark: [234, 243, 207], light: [197, 215, 148] },
  color3: { dark: [140, 162, 219], light: [123, 148, 214] },
};

// Aqua & orchid (hue +180)
const aquaOrchid = {
  color2: { dark: [204, 249, 238], light: [135, 225, 208] },
  color3: { dark: [194, 144, 192], light: [185, 128, 183] },
};

// Sky & coral (hue +240)
const skyCoral = {
  color2: { dark: [221, 241, 255], light: [155, 213, 255] },
  color3: { dark: [213, 142, 133], light: [206, 126, 116] },
};

// The hues after coral would be olive and khaki, which look drab next to the
// rest. So instead of going all the way round, the cycle turns back the way it
// came: blush -> ... -> coral -> ... -> blush.
const walk = [blushSage, peachTeal, limePeriwinkle, aquaOrchid, skyCoral];

export const colorCycle = {
  // false keeps the header on the first palette, like before
  enabled: true,

  // seconds a palette stays as it is...
  holdSeconds: 5,
  // ...and seconds the fade into the next one takes
  fadeSeconds: 5,

  palettes: [...walk, ...walk.slice(1, -1).reverse()],
};
