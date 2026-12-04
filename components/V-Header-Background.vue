<script setup>
// prettier-ignore
import { Renderer, Transform, Camera, Plane, Program, Vec2, Color, Mesh } from 'ogl';

import fragmentShader from '~/assets/shaders/fragment.glsl';
import vertexShader from '~/assets/shaders/vertex.glsl';

import { WhitePinkGreen as pallet } from '~/assets/shaders/colors';
import { MAX_DPR } from '~/lib/constants';
import { cycleSeconds, shaderCycle } from '~/lib/shader-cycle';

const { $smoothScroll } = useNuxtApp();
const { gsap } = useGsap();
const emitter = useEmitter();
const isDarkMode = useDarkMode();
const prefersReducedMotion = useReducedMotion();

const canvas = ref(null);

let isShaderRunning = false;
let camera = null;
let scene = null;
let renderer = null;
let gl = null;
let object = null;
let aspect = 16 / 9;

// 0 is the light theme, 1 the dark one, tweened when the theme changes
const theme = { dark: isDarkMode.value ? 1 : 0 };

// the stripe colours of this moment, they change on their own
// (assets/shaders/palettes.js), reduced motion keeps the first palette
function currentColors() {
  return shaderCycle.sample(
    prefersReducedMotion.value ? 0 : cycleSeconds(),
    theme.dark,
  );
}

function applyColors() {
  const colors = currentColors();

  ['color2', 'color3', 'color4', 'color5'].forEach((name) => {
    const value = object.program.uniforms[name].value;

    value[0] = colors[name][0];
    value[1] = colors[name][1];
    value[2] = colors[name][2];
  });
}

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.perspective({ aspect: gl.canvas.width / gl.canvas.height });

  object.program.uniforms.resolution.value.set(
    window.innerWidth,
    window.innerHeight,
  );

  object.updateMatrix();
  camera.updateMatrix();
}

function render() {
  if ($smoothScroll.scrollY() + 20 > window.innerHeight || !isShaderRunning)
    return;

  const nextTime = prefersReducedMotion.value ? 0 : 0.0085;
  object.program.uniforms.time.value += nextTime;

  applyColors();

  renderer.render({ scene, camera });
}

function createBackground() {
  aspect = window.innerWidth / window.innerHeight;

  const backgroundColor = pallet.color1;
  const clearColor = (
    isDarkMode.value ? backgroundColor.dark : backgroundColor.light
  ).map((number) => number / 255);

  renderer = new Renderer({
    canvas: canvas.value,
    dpr: Math.min(window.devicePixelRatio, MAX_DPR),
    alpha: false,
    depth: false,
    width: window.innerWidth,
    height: window.innerHeight,
    powerPreference: 'high-performance',
  });

  gl = renderer.gl;

  gl.clearColor(...clearColor, 1);

  const startColors = currentColors();

  camera = new Camera(gl, { fov: 70, aspect, near: 0.5, far: 1.5 });
  camera.position.set(0, 0, 1);

  scene = new Transform();

  const objectSize = 2;
  const objectGeometry = new Plane(gl, {
    width: objectSize * aspect,
    height: objectSize,
  });
  const objectMaterial = new Program(gl, {
    vertex: vertexShader,
    fragment: fragmentShader,
    transparent: false,
    depthTest: false,
    depthWrite: false,
    cullFace: false,
    uniforms: {
      time: { value: 0.0 },
      randomSeed: { value: Math.random() },
      objectOpacity: { value: 0.0 },
      noisePower: { value: 1.0 },
      pixelRatio: { value: window.devicePixelRatio },
      resolution: {
        value: new Vec2(window.innerWidth, window.innerHeight),
      },
      color1: {
        value: isDarkMode.value
          ? new Color(pallet.color1.dark)
          : new Color(pallet.color1.light),
      },
      // the four colours that fade into each other along a stripe:
      // color3 -> color4 -> color5 -> color2
      color2: { value: new Color(startColors.color2) },
      color3: { value: new Color(startColors.color3) },
      color4: { value: new Color(startColors.color4) },
      color5: { value: new Color(startColors.color5) },
    },
  });

  object = new Mesh(gl, {
    geometry: objectGeometry,
    program: objectMaterial,
  });
  object.setParent(scene);

  isShaderRunning = true;

  object.matrixAutoUpdate = false;
  camera.matrixAutoUpdate = false;

  const observer = new ResizeObserver(resize);
  observer.observe(canvas.value.parentElement);

  // NOTE: try to use only one requestAnimationFrame
  // this will improve overall performance
  const callbackTicker = gsap.ticker.add(render);

  gsap.to(object.program.uniforms.objectOpacity, {
    value: 1,
    duration: 1,
    delay: 0.4,
    onComplete: () => emitter.emit('shader:running'),
  });

  onBeforeUnmount(() => {
    gsap.ticker.remove(callbackTicker);

    observer.disconnect();
  });
}

watch(isDarkMode, (value) => {
  if (!object) {
    theme.dark = value ? 1 : 0;

    return;
  }

  const switchTo = value ? 'dark' : 'light';

  const tl = gsap.timeline();

  tl.to(object.program.uniforms.color1.value, pallet.color1[switchTo], 0);
  // the stripe colours follow in render()
  tl.to(theme, { dark: value ? 1 : 0 }, 0);
});

onMounted(() => {
  createBackground();
});
</script>

<template>
  <canvas ref="canvas" />
</template>
