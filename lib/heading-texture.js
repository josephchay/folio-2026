/**
 * Draws a multi-line heading onto a 2d canvas that a fragment shader can read.
 *
 * The canvas is opaque, so there is no alpha to worry about. Each colour
 * channel carries a different mask:
 *
 *   R  glyph fill
 *   G  hairline outline of the glyphs
 *   B  soft glow around the glyphs
 *
 * Everything is measured in device pixels. `dpr` only keeps the hairline and
 * the padding the same visual size on every screen.
 *
 * Lines are left aligned and every line is pushed to the right of the one
 * above it (`stagger`, in em), the same staircase as the name in the hero.
 */

const REFERENCE_SIZE = 100;
const TRACKING = -0.015; // em

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * @param {object} options
 * @param {string[]} options.lines
 * @param {number} options.width device pixels
 * @param {number} options.height device pixels
 * @param {number} [options.dpr]
 * @param {string} options.fontFamily full css family list, quoted where needed
 * @param {number} [options.fontWeight]
 * @param {number} [options.maxFontSize] css pixels
 * @param {number} [options.lineHeight] relative to the font size
 * @param {number} [options.stagger] em
 */
export function drawHeadingTexture({
  lines,
  width,
  height,
  dpr = 1,
  fontFamily,
  fontWeight = 300,
  maxFontSize = 170,
  lineHeight = 1.12,
  stagger = 0.5,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { alpha: false });

  const setFont = (context, size) => {
    context.font = `${fontWeight} ${size}px ${fontFamily}`;
    context.textBaseline = 'middle';
    context.textAlign = 'left';

    // not supported everywhere, the heading just gets a bit looser there
    if ('letterSpacing' in context)
      context.letterSpacing = `${TRACKING * size}px`;
  };

  // MEASURE at a known size, then scale to whatever fits
  setFont(ctx, REFERENCE_SIZE);
  const unitWidths = lines.map(
    (line) => ctx.measureText(line).width / REFERENCE_SIZE,
  );

  const pad = Math.round(
    clamp(Math.min(width, height) * 0.07, 18 * dpr, 56 * dpr),
  );

  const maxExtent = Math.max(
    ...unitWidths.map((unit, index) => unit + index * stagger),
  );

  const fontSize = clamp(
    Math.min(
      (width - pad * 2) / maxExtent,
      (height - pad * 2) / (lines.length * lineHeight),
    ),
    8 * dpr,
    maxFontSize * dpr,
  );

  const step = fontSize * lineHeight;
  const top = (height - step * lines.length) / 2;

  const lineX = (index) => pad + index * stagger * fontSize;
  // 'middle' sits on the centre of the em box, which reads a touch low
  const lineY = (index) => top + (index + 0.5) * step - fontSize * 0.03;

  const eachLine = (callback) =>
    lines.forEach((line, index) => callback(line, lineX(index), lineY(index)));

  // R + G: fill and hairline outline, added on top of black
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);

  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  setFont(ctx, fontSize);

  // a hair of stroke keeps very thin letters from disappearing once they are lit
  ctx.fillStyle = 'rgb(255, 0, 0)';
  ctx.strokeStyle = 'rgb(255, 0, 0)';
  ctx.lineWidth = fontSize * 0.012;
  eachLine((line, x, y) => {
    ctx.fillText(line, x, y);
    ctx.strokeText(line, x, y);
  });

  ctx.strokeStyle = 'rgb(0, 255, 0)';
  ctx.lineWidth = Math.max(1, dpr * 1.1);
  eachLine((line, x, y) => ctx.strokeText(line, x, y));

  // B: glow. Draw the glyphs far off canvas and keep only their blurred
  // shadow, that works in every browser (ctx.filter does not)
  const glow = document.createElement('canvas');
  glow.width = width;
  glow.height = height;

  const glowCtx = glow.getContext('2d');
  setFont(glowCtx, fontSize);

  const offset = width + Math.ceil(fontSize * 4);

  glowCtx.fillStyle = '#000';
  glowCtx.shadowColor = 'rgb(0, 0, 255)';
  glowCtx.shadowOffsetX = offset;

  for (const blur of [fontSize * 0.07, fontSize * 0.22]) {
    glowCtx.shadowBlur = blur;

    eachLine((line, x, y) => glowCtx.fillText(line, x - offset, y));
  }

  ctx.drawImage(glow, 0, 0);

  return {
    canvas,
    fontSize,
    // normalised to the canvas, y measured from the top
    layout: {
      top: top / height,
      lineHeight: step / height,
      lines: lines.map((line, index) => ({
        x0: lineX(index) / width,
        x1: (lineX(index) + unitWidths[index] * fontSize) / width,
      })),
    },
  };
}
