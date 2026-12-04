// NAMINGS:
// First color - background
// Second color - primary
// Third color - secondary

// VALUES:
//   r    g    b
// [235, 235, 235]

export const WhitePinkGreen = {
  color1: {
    dark: [3, 3, 3],
    light: [247, 247, 247],
  },
  color2: {
    dark: [255, 230, 237],
    light: [255, 181, 202],
  },
  color3: {
    dark: [125, 179, 132],
    light: [106, 168, 114],
  },
};

export const WhiteGreenPink = {
  color1: {
    dark: [0, 0, 0],
    light: [235, 235, 235],
  },
  color2: {
    dark: [125, 179, 132],
    light: [106, 168, 114],
  },
  color3: {
    dark: [255, 230, 237],
    light: [255, 181, 202],
  },
};

// Flag of Ukraine
export const BlueYellowWhite = {
  color1: {
    dark: [0, 87, 183],
    light: [0, 87, 183],
  },
  color2: {
    dark: [255, 215, 0],
    light: [255, 215, 0],
  },
  color3: {
    dark: [3, 3, 3],
    light: [235, 235, 235],
  },
};

// The heading of the contribution section (lib/contribution-heading.js).
// ink - the hairline outline of the words that were not read yet, it follows
//       the text colour of the page (--ff-color)
// primary, secondary - the colours of the stripes the words fill with. They
//       only matter while no colour cycle is running, the cycle
//       (assets/shaders/palettes.js) brings its own.
export const ContributionHeading = {
  ink: {
    dark: [247, 247, 247],
    light: [3, 3, 3],
  },
  primary: WhitePinkGreen.color2,
  secondary: WhitePinkGreen.color3,
};
