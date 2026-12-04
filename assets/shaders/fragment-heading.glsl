precision highp float;

#define MAX_LINES 4

// R: glyph fill, G: hairline outline, B: soft glow (see lib/heading-texture.js)
uniform sampler2D tText;

uniform float time;
uniform float reveal;
uniform float motion;
uniform float randomSeed;
uniform float pixelRatio;
uniform vec2 resolution;

uniform vec2 mouse;
uniform vec2 mouseVel;
uniform float mouseForce;
uniform float velocity;

// x: top of the first line, y: height of one line (0..1, measured from the top)
uniform vec2 lineBox;
uniform float lineCount;
uniform float progress[MAX_LINES];
uniform vec2 bounds[MAX_LINES];
uniform float mood[MAX_LINES];

// NAMINGS (same idea as the hero shader, values are already 0..1):
// First color - outline ink
// Second color - primary
// Third color - secondary
// Fourth and fifth color - fade in between: third -> fourth -> fifth -> second
uniform vec3 color1;
uniform vec3 color2;
uniform vec3 color3;
uniform vec3 color4;
uniform vec3 color5;

varying vec2 vUv;

#include utils/noise;

// p is 0..1 with y growing downwards, just like the 2d canvas the text was drawn on
vec4 txt(vec2 p) {
  return texture2D(tText, vec2(p.x, 1.0 - p.y));
}

// the stripe pattern of the hero shader
float lines(vec2 uv, float offset) {
  return smoothstep(
    0.0,
    0.5 + offset * 0.5,
    abs(0.55 * (sin(uv.x * 12.0) + offset * 2.0))
  );
}

mat2 getRotationMatrix(float angle) {
  return mat2(
    cos(angle), -sin(angle),
    sin(angle), cos(angle)
  );
}

// the colours of a stripe: t = 0.0 is the secondary colour, t = 1.0 the primary
vec3 ramp(float t) {
  float x = clamp(t, 0.0, 1.0) * 3.0;

  vec3 color = mix(color3, color4, clamp(x, 0.0, 1.0));
  color = mix(color, color5, clamp(x - 1.0, 0.0, 1.0));

  return mix(color, color2, clamp(x - 2.0, 0.0, 1.0));
}

void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y);
  vec2 px = 1.0 / resolution;
  float aspect = resolution.x / resolution.y;

  // same space for everything, 1.0 is the height of the canvas
  vec2 q = vec2(p.x * aspect, p.y);

  // POINTER: a soft lens that follows the cursor
  vec2 mq = vec2(mouse.x * aspect, mouse.y);
  float md = distance(q, mq);
  float lens = exp(-md * md / 0.035) * mouseForce * motion;

  // most of the canvas is empty, skip the expensive part there
  vec4 probe = txt(p);
  if (probe.b < 0.004 && lens < 0.01 && abs(velocity) < 0.02) {
    gl_FragColor = vec4(0.0);
    return;
  }

  // LIQUID: the type wobbles a little all the time, a lot under the pointer
  vec2 wobble = vec2(
    snoise(vec3(q * 5.5, time * 0.28)),
    snoise(vec3(q * 5.5 + 31.7, time * 0.28))
  );

  vec2 warp = wobble * px * (2.2 + 9.0 * lens) * motion;
  // the pointer drags the letters along
  warp -= mouseVel * lens * 1.2;
  // scrolling fast bends the letters sideways
  warp.x += sin(p.y * 16.0 + time * 1.6) * velocity * px.x * 10.0 * motion;
  warp.y += sin(p.x * 7.0 - time) * velocity * px.y * 6.0 * motion;

  vec2 sp = p + warp;

  // red and blue channels drift apart while things move
  float split = (abs(velocity) * 3.0 + lens * 2.0) * px.x * motion;

  vec4 tr = txt(sp - vec2(split, 0.0));
  vec4 tg = txt(sp);
  vec4 tb = txt(sp + vec2(split, 0.0));

  vec3 fillMask = vec3(tr.r, tg.r, tb.r);
  float outlineMask = tg.g;
  float glowMask = tg.b;

  // WHICH LINE: every line belongs to one paragraph and has its own progress
  float row = clamp((sp.y - lineBox.x) / lineBox.y, 0.0, lineCount - 0.001);
  float rowIndex = floor(row);

  float lineProgress = 0.0;
  float lineMood = 0.0;
  float lx = 0.0;

  for (int i = 0; i < MAX_LINES; i++) {
    float on = 1.0 - step(0.5, abs(rowIndex - float(i)));

    lineProgress += on * progress[i];
    lineMood += on * mood[i];
    lx += on * (sp.x - bounds[i].x) / max(bounds[i].y - bounds[i].x, 0.001);
  }

  // RIBBONS: the stripes of the hero, zoomed in until they become a colour field
  vec2 hp = (q - vec2(aspect * 0.5, 0.5)) * 2.0;

  float field = snoise(vec3(hp * 0.45 + randomSeed * 40.0, time * 0.12)) * 0.55;
  vec2 baseUv = getRotationMatrix(field - 1.0 + (lineMood - 0.5) * 0.6) * hp * 0.8;

  float firstPattern = lines(baseUv, 0.5);
  float secondPattern = lines(baseUv, 0.05);

  // WIPE: the line fills from left to right while its paragraph is read,
  // the front follows the shape of the stripes
  float front = mix(-0.25, 1.25, lineProgress);
  float jitter = (firstPattern - 0.5) * 0.3 + snoise(vec3(sp * vec2(2.0, 14.0), time * 0.2)) * 0.05;
  float edge = lx + jitter;

  float filled = 1.0 - smoothstep(front - 0.02, front + 0.02, edge);

  float seam = (edge - front) / 0.045;
  float hot = exp(-seam * seam) * step(0.001, lineProgress) * (1.0 - step(0.999, lineProgress));

  // the pointer lights the type up before it is read
  float torch = lens * 0.85 * (1.0 - filled);
  float state = clamp(filled + torch, 0.0, 1.0);

  // COLOR
  vec3 ribbon = ramp(firstPattern);
  ribbon = mix(ribbon, ramp(lineMood), 0.18);
  // soft dark cuts, never holes, thin letters have to stay readable
  ribbon *= mix(1.0, 0.8, secondPattern);

  // light ink means dark mode
  float isDark = step(0.5, dot(color1, vec3(0.3333)));
  vec3 hotColor = mix(color2 * 0.85, vec3(1.0), isDark);
  ribbon = mix(ribbon, hotColor, hot * 0.55);

  float grain = (rand(gl_FragCoord.xy / pixelRatio + randomSeed * 100.0) - 0.5) * 0.07;
  ribbon += grain;

  // LAYERS (premultiplied alpha): glow, then the outline, then the fill on top
  float outlineAlpha = outlineMask * 0.62 * (1.0 - 0.85 * state);

  vec3 fillAlpha = fillMask * state;
  float fillAlphaMax = max(fillAlpha.r, max(fillAlpha.g, fillAlpha.b));

  float glowAlpha = glowMask * (mix(0.08, 0.42, isDark) * state + mix(0.15, 0.5, isDark) * hot) * (1.0 - fillAlphaMax);

  vec4 color = vec4(ribbon * glowAlpha, glowAlpha);

  color = vec4(
    color1 * outlineAlpha + color.rgb * (1.0 - outlineAlpha),
    outlineAlpha + color.a * (1.0 - outlineAlpha)
  );

  color = vec4(
    ribbon * fillAlpha + color.rgb * (1.0 - fillAlpha),
    fillAlphaMax + color.a * (1.0 - fillAlphaMax)
  );

  // REVEAL: the heading bleeds in through a noise threshold
  float threshold = snoise(vec3(q * 3.0, 7.3)) * 0.5 + 0.5;
  float shown = smoothstep(threshold - 0.12, threshold, reveal * 1.25 - 0.05);
  shown *= step(0.001, reveal);

  gl_FragColor = color * shown;
}
