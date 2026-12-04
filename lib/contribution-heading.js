import { Renderer, Program, Mesh, Triangle, Texture, Vec2 } from 'ogl';

import { drawHeadingTexture } from './heading-texture';
import { mixRgb } from './shader-colors';

export const MAX_LINES = 4;

// Where along the colours of a stripe a line leans: 0 is the secondary end, 1
// the primary end. Every line (paragraph) gets its own mood.
const LINE_MOODS = [0.1, 0.55, 0.95, 0.5];

// the stripe colours the shader fades along a stripe (color1 is the outline ink)
const STRIPE_COLORS = ['color2', 'color3', 'color4', 'color5'];

const FONT_TIMEOUT = 3000;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const toUnit = (rgb) => rgb.map((channel) => channel / 255);

const fontRequests = new Map();

/**
 * Makes sure the face the canvas is going to draw with is really loaded,
 * canvas text silently falls back to another font otherwise.
 * `font.url` loads an extra face just for the canvas (it never touches css).
 */
function loadFont({ family, weight, url }, text) {
  if (typeof document === 'undefined' || !document.fonts)
    return Promise.resolve();

  const key = `${family}|${weight}|${url}`;

  if (!fontRequests.has(key)) {
    let request;

    if (url) {
      const face = new FontFace(family, `url(${url}) format("woff2")`, {
        weight: String(weight),
      });

      document.fonts.add(face);
      request = face.load();
    } else {
      request = document.fonts.load(`${weight} 64px "${family}"`, text);
    }

    fontRequests.set(
      key,
      request.catch(() => null),
    );
  }

  const timeout = new Promise((resolve) => setTimeout(resolve, FONT_TIMEOUT));

  return Promise.race([fontRequests.get(key), timeout]);
}

/**
 * A heading that is drawn by a shader instead of the DOM.
 *
 * Every line of the heading belongs to one paragraph. While that paragraph is
 * read the line fills with the stripes of the hero shader, from left to right.
 * The pointer lights the letters up, fast scrolling bends them.
 *
 * Resolves once the first frame is drawn, rejects when WebGL is not usable.
 *
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas
 * @param {string[]} options.lines up to MAX_LINES, one per paragraph
 * @param {string} options.vertex
 * @param {string} options.fragment
 * @param {{ ink: object, primary: object, secondary: object }} options.palette each `{ dark: [r, g, b], light: [r, g, b] }`.
 *   `ink` draws the outline, `primary` and `secondary` are the colours of the
 *   stripes while there is no `cycle`
 * @param {{ sample: (seconds: number, darkMix: number) => Record<string, number[]> }} [options.cycle]
 *   stripe colours that change over time, see lib/shader-cycle.js
 * @param {() => number} [options.clock] seconds on the clock the cycle runs on,
 *   share it with the other shaders and they show the same colours
 * @param {import('gsap').gsap} options.gsap
 * @param {() => number} [options.getScrollY]
 * @param {{ family: string, weight: number, url?: string }} [options.font]
 * @param {number} [options.maxDpr]
 * @param {boolean} [options.dark]
 * @param {boolean} [options.reducedMotion]
 */
export async function createContributionHeading({
  canvas,
  lines,
  vertex,
  fragment,
  palette,
  cycle = null,
  clock = () => 0,
  gsap,
  getScrollY = () => window.scrollY,
  font = { family: 'e-Ukraine', weight: 300 },
  maxDpr = 1.5,
  dark = true,
  reducedMotion = false,
}) {
  const text = lines.slice(0, MAX_LINES);
  const fontFamily = `"${font.family}", sans-serif`;

  await loadFont(font, text.join(' '));

  if (!canvas.isConnected)
    throw new Error('canvas left the page while loading');

  let reduced = reducedMotion;
  let renderer = null;
  let gl = null;
  let program = null;
  let mesh = null;
  let texture = null;

  let destroyed = false;
  let lost = false;
  let visible = false;
  let revealed = false;
  let dirty = true;
  let rebuildTimer = 0;

  let time = 0;
  let velocity = 0;
  let lastScrollY = getScrollY();

  const progress = {
    current: new Array(MAX_LINES).fill(0),
    target: new Array(MAX_LINES).fill(0),
  };

  const pointer = {
    x: 0.5,
    y: 0.5,
    targetX: 0.5,
    targetY: 0.5,
    velocityX: 0,
    velocityY: 0,
    force: 0,
    targetForce: 0,
    inside: false,
  };

  const theme = (isDark) => (isDark ? 'dark' : 'light');

  // 0 is the light theme, 1 the dark one, tweened when the theme changes
  const mode = { dark: dark ? 1 : 0 };

  // The stripe colours at a moment, from the cycle. Without one the two colours
  // of the palette get the colours in between spread evenly, which looks the
  // way the heading did before the stripes had more than two colours.
  const stripeColors = (seconds, darkMix) => {
    if (cycle) return cycle.sample(seconds, darkMix);

    const primary = mixRgb(
      palette.primary.light,
      palette.primary.dark,
      darkMix,
    );
    const secondary = mixRgb(
      palette.secondary.light,
      palette.secondary.dark,
      darkMix,
    );

    return {
      color2: primary,
      color3: secondary,
      color4: mixRgb(secondary, primary, 1 / 3),
      color5: mixRgb(secondary, primary, 2 / 3),
    };
  };

  const startColors = stripeColors(reduced ? 0 : clock(), mode.dark);

  const uniforms = {
    tText: { value: null },
    time: { value: 0 },
    reveal: { value: 0 },
    motion: { value: reduced ? 0 : 1 },
    randomSeed: { value: Math.random() },
    pixelRatio: { value: 1 },
    resolution: { value: new Vec2(1, 1) },
    mouse: { value: new Vec2(0.5, 0.5) },
    mouseVel: { value: new Vec2(0, 0) },
    mouseForce: { value: 0 },
    velocity: { value: 0 },
    lineBox: { value: new Vec2(0, 1) },
    lineCount: { value: text.length },
    // NOTE: ogl only accepts plain arrays for uniform arrays
    progress: { value: progress.current },
    bounds: { value: Array.from({ length: MAX_LINES }, () => [0, 1]) },
    mood: { value: LINE_MOODS.slice(0, MAX_LINES) },
    color1: { value: toUnit(palette.ink[theme(dark)]) },
    color2: { value: toUnit(startColors.color2) },
    color3: { value: toUnit(startColors.color3) },
    color4: { value: toUnit(startColors.color4) },
    color5: { value: toUnit(startColors.color5) },
  };

  const invalidate = () => {
    dirty = true;
  };

  // writes the stripe colours of this moment into the uniforms
  function applyColors() {
    const colors = stripeColors(reduced ? 0 : clock(), mode.dark);

    STRIPE_COLORS.forEach((name) => {
      const value = uniforms[name].value;
      const [r, g, b] = toUnit(colors[name]);

      value[0] = r;
      value[1] = g;
      value[2] = b;
    });
  }

  function resetBox() {
    canvas.style.width = '100%';
    canvas.style.height = '100%';
  }

  function createGL() {
    try {
      renderer = new Renderer({
        canvas,
        // the canvas is sized in device pixels, see rebuild()
        dpr: 1,
        alpha: true,
        premultipliedAlpha: true,
        depth: false,
        antialias: false,
      });
    } catch (error) {
      // ogl throws a TypeError when the browser refuses to give it a context
      throw new Error('WebGL is not available', { cause: error });
    }

    // ogl starts with a 300x150 canvas and writes that into the style, put css
    // back in charge before anything gets measured
    resetBox();

    gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);

    texture = new Texture(gl, {
      generateMipmaps: false,
      minFilter: gl.LINEAR,
      magFilter: gl.LINEAR,
    });

    uniforms.tText.value = texture;

    program = new Program(gl, {
      vertex,
      fragment,
      uniforms,
      transparent: false,
      depthTest: false,
      depthWrite: false,
      cullFace: false,
    });

    // ogl only logs compile errors, we want to fall back to plain text instead
    if (
      !program.program ||
      !gl.getProgramParameter(program.program, gl.LINK_STATUS)
    )
      throw new Error('heading shader failed to compile');

    mesh = new Mesh(gl, {
      geometry: new Triangle(gl),
      program,
      frustumCulled: false,
    });
  }

  function releaseGL({ loseContext }) {
    if (loseContext && gl) gl.getExtension('WEBGL_lose_context')?.loseContext();

    renderer = gl = program = mesh = texture = null;
  }

  function measure() {
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    return {
      dpr,
      width: Math.round(canvas.clientWidth * dpr),
      height: Math.round(canvas.clientHeight * dpr),
    };
  }

  function draw() {
    if (!renderer || lost) return;

    renderer.render({ scene: mesh });
  }

  // redraws the text for the current size and uploads it to the gpu
  function rebuild() {
    rebuildTimer = 0;

    if (destroyed || lost || !renderer) return;

    const size = measure();

    if (size.width < 4 || size.height < 4) return;

    renderer.setSize(size.width, size.height);
    // ogl writes pixel sizes, css stays in charge of the box
    resetBox();

    const art = drawHeadingTexture({
      lines: text,
      width: size.width,
      height: size.height,
      dpr: size.dpr,
      fontFamily,
      fontWeight: font.weight,
    });

    texture.image = art.canvas;
    texture.needsUpdate = true;

    uniforms.resolution.value.set(size.width, size.height);
    uniforms.pixelRatio.value = size.dpr;
    uniforms.lineBox.value.set(art.layout.top, art.layout.lineHeight);

    art.layout.lines.forEach(({ x0, x1 }, index) => {
      uniforms.bounds.value[index][0] = x0;
      uniforms.bounds.value[index][1] = x1;
    });

    dirty = true;
    applyColors();
    draw();
  }

  function rebuildSoon() {
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(rebuild, 120);
  }

  function playReveal() {
    revealed = true;

    if (reduced) {
      uniforms.reveal.value = 1;
      invalidate();

      return;
    }

    gsap.to(uniforms.reveal, {
      value: 1,
      duration: 2.4,
      delay: 0.15,
      ease: 'power2.inOut',
      onUpdate: invalidate,
    });
  }

  function tick(_, deltaTime) {
    if (destroyed || lost || !visible || !renderer) return;

    const dt = Math.min(deltaTime || 16.7, 64);
    // 1 at 60fps, keeps the feel the same on faster screens
    const frame = dt / 16.67;

    // PROGRESS follows the paragraphs with a little lag
    const follow = reduced ? 1 : 1 - Math.exp(-dt / 160);
    let settling = false;

    for (let i = 0; i < MAX_LINES; i++) {
      const distance = progress.target[i] - progress.current[i];

      if (Math.abs(distance) > 0.0005) {
        progress.current[i] += distance * follow;
        settling = true;
      } else {
        progress.current[i] = progress.target[i];
      }
    }

    // nothing is moving, nothing to draw
    if (reduced && !settling && !dirty) return;

    dirty = false;

    if (!reduced) {
      time += dt * 0.0005;

      // SCROLL SPEED
      const scrollY = getScrollY();
      const speed = clamp(((scrollY - lastScrollY) / frame) * 0.0125, -1, 1);

      lastScrollY = scrollY;
      velocity += (speed - velocity) * (1 - Math.exp(-dt / 140));

      // POINTER: the lag behind the cursor is what drags the letters
      const previousX = pointer.x;
      const previousY = pointer.y;
      const catchUp = 1 - Math.exp(-dt / 110);

      pointer.x += (pointer.targetX - pointer.x) * catchUp;
      pointer.y += (pointer.targetY - pointer.y) * catchUp;

      pointer.velocityX +=
        ((pointer.x - previousX) / frame - pointer.velocityX) * 0.25;
      pointer.velocityY +=
        ((pointer.y - previousY) / frame - pointer.velocityY) * 0.25;
      pointer.force +=
        (pointer.targetForce - pointer.force) * (1 - Math.exp(-dt / 220));
    }

    uniforms.time.value = time;
    uniforms.velocity.value = velocity;
    uniforms.mouse.value.set(pointer.x, pointer.y);
    uniforms.mouseVel.value.set(pointer.velocityX, pointer.velocityY);
    uniforms.mouseForce.value = pointer.force;

    applyColors();
    draw();
  }

  // INPUT
  function onPointerMove(event) {
    if (reduced || event.pointerType === 'touch') return;

    const rect = canvas.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    pointer.targetX = (event.clientX - rect.left) / rect.width;
    pointer.targetY = (event.clientY - rect.top) / rect.height;
    pointer.targetForce = 1;

    // appear under the cursor instead of flying in from the last position
    if (!pointer.inside) {
      pointer.x = pointer.targetX;
      pointer.y = pointer.targetY;
      pointer.inside = true;
    }
  }

  function onPointerLeave() {
    pointer.targetForce = 0;
    pointer.inside = false;
  }

  function onContextLost(event) {
    event.preventDefault();
    lost = true;
  }

  function onContextRestored() {
    releaseGL({ loseContext: false });

    try {
      createGL();
      lost = false;
      rebuild();
    } catch (error) {
      console.warn(error);
    }
  }

  // GO
  createGL();
  rebuild();

  const resizeObserver = new ResizeObserver(rebuildSoon);
  resizeObserver.observe(canvas);

  // only draw while the heading can be seen, the first time also reveals it
  const intersectionObserver = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;

      if (!visible) return;

      lastScrollY = getScrollY();
      dirty = true;

      if (!revealed && entry.intersectionRatio >= 0.2) playReveal();
    },
    { threshold: [0, 0.2], rootMargin: '10% 0px' },
  );
  intersectionObserver.observe(canvas);

  canvas.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerleave', onPointerLeave, { passive: true });
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  document.fonts?.addEventListener('loadingdone', rebuildSoon);

  // NOTE: try to use only one requestAnimationFrame, the ticker is shared
  gsap.ticker.add(tick);

  return {
    /** @param {number} index line index @param {number} value 0..1 */
    setProgress(index, value) {
      if (index < 0 || index >= text.length) return;

      progress.target[index] = clamp(value, 0, 1);
    },

    setDark(isDark) {
      const [r, g, b] = toUnit(palette.ink[theme(isDark)]);
      const duration = reduced ? 0 : 0.6;

      // the outline ink...
      gsap.to(uniforms.color1.value, {
        0: r,
        1: g,
        2: b,
        duration,
        ease: 'power2.out',
        overwrite: true,
        onUpdate: invalidate,
      });

      // ...and the stripe colours, they follow in tick()
      gsap.to(mode, {
        dark: isDark ? 1 : 0,
        duration,
        ease: 'power2.out',
        overwrite: true,
        onUpdate: invalidate,
      });
    },

    setReducedMotion(next) {
      reduced = next;

      uniforms.motion.value = next ? 0 : 1;

      if (next) {
        time = 0;
        velocity = 0;
        pointer.force = pointer.targetForce = 0;
        uniforms.time.value = 0;
      }

      invalidate();
    },

    /** call after the layout around the canvas changed */
    refresh: rebuildSoon,

    destroy() {
      destroyed = true;

      gsap.ticker.remove(tick);
      gsap.killTweensOf([uniforms.reveal, uniforms.color1.value, mode]);

      clearTimeout(rebuildTimer);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();

      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      document.fonts?.removeEventListener('loadingdone', rebuildSoon);

      releaseGL({ loseContext: true });
    },
  };
}
