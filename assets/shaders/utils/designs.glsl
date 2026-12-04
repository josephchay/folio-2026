// DESIGNS for the header shaders: the stripes of the hero and the colour field inside the
// contribution heading both come from here.
//
// A design is a wave: a number from -1 to 1 for every pixel, the job sin(x * 12.0) has
// always done for the stripes. ribbonMask() turns the wave into the two masks the shaders
// paint with, so every design gets the same soft, two-coloured edges:
//
//   first  - 0 is the secondary colour, 1 is the primary colour
//   second - 0 is the pattern, 1 is the background
//
// The numbers 0-6 follow the order of `designs` in assets/shaders/palettes.js, keep the
// two in step. Positions are in canvas units: the height of the canvas runs from -1 to 1.
//
// Needs snoise() and rand() from utils/noise, so include that one first.

mat2 designRotation(float angle) {
  return mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
}

// With wave = sin(x * 12.0) this is exactly the lines() of the original stripes.
float ribbonMask(float wave, float offset) {
  return smoothstep(0.0, 0.5 + offset * 0.5, abs(0.55 * (wave + offset * 2.0)));
}

// 0 RIBBONS: the original stripes, bent a little by the noise
float waveRibbons(vec2 u, float tilt, float field, float stripeFreq) {
  vec2 r = designRotation(field + tilt) * u;

  return sin(r.x * stripeFreq);
}

// 1 RIPPLES: rings around two drifting sources, where they meet the waves interfere
float waveRipples(vec2 u, float field, float t, float density) {
  vec2 a = vec2(0.7 * sin(t * 0.21 + 1.1), 0.4 * cos(t * 0.17));
  vec2 b = vec2(-0.8 * cos(t * 0.13 + 0.4), 0.45 * sin(t * 0.19 + 2.3));

  float da = length(u - a) + field * 0.25;
  float db = length(u - b) + field * 0.25;

  float k = 8.5 * density;

  return 0.5 * (sin(da * k - t * 1.5) + sin(db * k * 0.88 - t * 1.2));
}

// 2 CONTOURS: the lines of a map, close together where the ground is steep
float waveContours(vec2 u, float field, float t, float density) {
  float ground = field * 1.5 + snoise(vec3(u * 0.9 * density + 4.0, t * 0.15)) * 0.9;

  return sin(ground * 5.0);
}

// 3 SILK: curtains that fold as they hang
float waveSilk(vec2 u, float field, float t, float density) {
  float fold =
    sin(u.y * 1.8 * density + t * 0.5 + field * 2.4) * 1.3 +
    sin(u.y * 3.6 * density - t * 0.33 + 1.7) * 0.45;

  return sin(u.x * 4.0 * density + fold + field * 1.4);
}

// 4 BUBBLES: a lattice of glowing discs that swell and shrink in slow waves
float waveBubbles(vec2 u, float field, float t, float density) {
  vec2 p = designRotation(0.35 + field * 0.2) * u * (2.3 * density);
  p.y += t * 0.12;

  vec2 cell = floor(p);
  vec2 local = fract(p) - 0.5;

  float breathe = sin(t * 0.6 + dot(cell, vec2(0.9, 0.6)) + field * 2.0 + rand(cell) * 2.0);
  float radius = 0.27 + 0.17 * breathe;

  float d = length(local);

  // -0.1 is the middle of the pattern colour, -1.0 is the background
  return mix(0.15, -1.0, smoothstep(radius * 0.25, radius + 0.12, d));
}

// 5 VORTEX: three arms that wind into a drifting centre
float waveVortex(vec2 u, float field, float t, float density) {
  vec2 p = u - vec2(0.3 * sin(t * 0.11), 0.18 * cos(t * 0.13));

  float radius = length(p);
  float angle = atan(p.y, p.x + 0.00001);
  float winding = log(radius + 0.2) * 5.5 * density;

  float wave = sin(angle * 3.0 + winding - t * 0.8 + field * 1.8);

  // all the arms meet in the middle, let it fall quiet there instead of pinching to a point
  return mix(-1.0, wave, smoothstep(0.04, 0.22, radius));
}

// 6 WEAVE: two sets of waves that cross like threads
float waveWeave(vec2 u, float field, float t, float density) {
  vec2 p = designRotation(0.5 + field * 0.5) * u * density;

  float across = sin(p.x * 4.2 + sin(p.y * 1.3 + t * 0.2) * 0.9 + t * 0.3);
  float along = sin(p.y * 4.2 + sin(p.x * 1.1 - t * 0.25) * 0.9 - t * 0.25);

  return across * along;
}

// kind        which design, 0-6
// u           position in canvas units
// tilt        extra turn of the stripes (the ribbons)
// field       slow noise that bends the design, about -0.55 to 0.55
// t           time
// density     how many features fit in the canvas, 1.0 is the full screen hero
// stripeFreq  radians per canvas unit of the ribbons, they keep their own scale
// returns     vec2(first, second), see the top of this file
vec2 design(float kind, vec2 u, float tilt, float field, float t, float density, float stripeFreq) {
  float wave = 0.0;

  if (kind < 0.5) wave = waveRibbons(u, tilt, field, stripeFreq);
  else if (kind < 1.5) wave = waveRipples(u, field, t, density);
  else if (kind < 2.5) wave = waveContours(u, field, t, density);
  else if (kind < 3.5) wave = waveSilk(u, field, t, density);
  else if (kind < 4.5) wave = waveBubbles(u, field, t, density);
  else if (kind < 5.5) wave = waveVortex(u, field, t, density);
  else wave = waveWeave(u, field, t, density);

  return vec2(ribbonMask(wave, 0.5), ribbonMask(wave, 0.05));
}

// While the look changes, the old design gives way to the new one in patches that follow a
// slow noise, so one design grows out of the other instead of fading over it. Outside of a
// change only one design is evaluated.
vec2 blendDesigns(
  float kindA,
  float kindB,
  float blend,
  vec2 u,
  float tilt,
  float field,
  float t,
  float density,
  float stripeFreq,
  float seed
) {
  if (blend <= 0.0 || kindA == kindB)
    return design(kindA, u, tilt, field, t, density, stripeFreq);

  if (blend >= 1.0)
    return design(kindB, u, tilt, field, t, density, stripeFreq);

  float patches = clamp(snoise(vec3(u * 0.55 + seed * 17.0, 3.1)) * 0.5 + 0.5, 0.0, 1.0);
  float k = smoothstep(patches - 0.18, patches + 0.18, blend * 1.36 - 0.18);

  if (k <= 0.0)
    return design(kindA, u, tilt, field, t, density, stripeFreq);

  if (k >= 1.0)
    return design(kindB, u, tilt, field, t, density, stripeFreq);

  return mix(
    design(kindA, u, tilt, field, t, density, stripeFreq),
    design(kindB, u, tilt, field, t, density, stripeFreq),
    k
  );
}

// 0 to 1: a slow sweep across the canvas that decides where the third colour takes over
// from the primary one. `shift` is the scroll phase in radians (0 while the page is at the
// top): scrolling slides the border between the two colours across the canvas.
float accentSweep(vec2 u, float t, float field, float shift) {
  float direction = 0.6 + 0.35 * sin(t * 0.07);
  float along = dot(u, vec2(cos(direction), sin(direction)));

  return smoothstep(
    -0.9, 0.9,
    along + field * 0.9 + 0.35 * sin(t * 0.11) + 0.8 * sin(shift)
  );
}

// The same for the fourth colour, which takes over from the secondary one. It sweeps the
// other way and at another pace, so the canvas shows up to four colours at once and the
// two borders never line up.
float echoSweep(vec2 u, float t, float field, float shift) {
  float direction = 2.3 + 0.4 * sin(t * 0.05 + 1.3);
  float along = dot(u, vec2(cos(direction), sin(direction)));

  return smoothstep(
    -0.9, 0.9,
    along - field * 0.8 + 0.4 * sin(t * 0.09 + 2.0) + 0.8 * sin(shift * 0.7 + 1.7)
  );
}

// The two colours the pattern is painted with: the primary one (color2 turning into
// color4) and the secondary one (color3 turning into color5). A palette without the two
// accents hands in color4 = color2 and color5 = color3, then nothing sweeps in.
void patternColors(
  vec2 u, float t, float field, float shift,
  vec3 c2, vec3 c3, vec3 c4, vec3 c5,
  out vec3 primary, out vec3 secondary
) {
  primary = mix(c2, c4, accentSweep(u, t, field, shift));
  secondary = mix(c3, c5, echoSweep(u, t, field, shift));
}
