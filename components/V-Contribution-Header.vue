<script setup>
import vertexShader from '~/assets/shaders/vertex-heading.glsl';
import fragmentShader from '~/assets/shaders/fragment-heading.glsl';

import { ContributionHeading as palette } from '~/assets/shaders/colors';
import { MAX_DPR } from '~/lib/constants';
import { createContributionHeading } from '~/lib/contribution-heading';
import { cycleSeconds, shaderCycle } from '~/lib/shader-cycle';

const props = defineProps({
  // one line per paragraph, up to 4
  lines: { type: Array, required: true },
});

const { $smoothScroll } = useNuxtApp();
const { gsap } = useGsap();
const isDarkMode = useDarkMode();
const prefersReducedMotion = useReducedMotion();

const canvas = ref(null);
// loading -> ready, or failed when there is no usable webgl
const status = ref('loading');

let heading = null;
let isUnmounted = false;

// paragraphs can report before the shader is up
const pendingProgress = [];

function setProgress(index, value) {
  pendingProgress[index] = value;

  heading?.setProgress(index, value);
}

defineExpose({ setProgress });

watch(isDarkMode, (value) => heading?.setDark(value));
watch(prefersReducedMotion, (value) => heading?.setReducedMotion(value));

onMounted(async () => {
  try {
    const instance = await createContributionHeading({
      canvas: canvas.value,
      lines: props.lines,
      vertex: vertexShader,
      fragment: fragmentShader,
      palette,
      // the stripe colours change on their own, the same way as in the hero
      cycle: shaderCycle,
      clock: cycleSeconds,
      gsap,
      getScrollY: () => $smoothScroll.scrollY(),
      // the Light cut is only loaded for the canvas, css keeps its two weights
      font: {
        family: 'e-Ukraine Light',
        weight: 300,
        url: '/fonts/e-Ukraine-Light.woff2',
      },
      maxDpr: MAX_DPR,
      dark: isDarkMode.value,
      reducedMotion: prefersReducedMotion.value,
    });

    if (isUnmounted) return instance.destroy();

    heading = instance;
    pendingProgress.forEach((value, index) =>
      heading.setProgress(index, value),
    );

    status.value = 'ready';
  } catch (error) {
    // the real heading text is still on the page
    console.warn('[contribution] webgl heading unavailable', error);

    status.value = 'failed';
  }
});

onBeforeUnmount(() => {
  isUnmounted = true;

  heading?.destroy();
  heading = null;
});
</script>

<template>
  <div :class="['contribution-header', `contribution-header--${status}`]">
    <!-- the shader draws the same words, this stays for screen readers, seo and no-webgl -->
    <h2 id="contribution-title" class="contribution-header__title">
      {{ lines.join(' ') }}
    </h2>

    <canvas
      ref="canvas"
      class="contribution-header__canvas"
      aria-hidden="true"
    />
  </div>
</template>

<style lang="scss">
.contribution-header {
  position: relative;

  width: 100%;

  &__title {
    font-size: var(--step-4);
    font-weight: 400;
    line-height: 1.15;

    max-width: 12ch;

    margin: 0;
    opacity: 0.85;
  }

  &__canvas {
    display: block;

    position: absolute;
    top: 0;
    left: 0;

    width: 100%;
    height: 100%;

    opacity: 0;
    transition: opacity 400ms;

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }

  &--ready &__title {
    position: absolute;

    width: 1px;
    height: 1px;
    margin: -1px;

    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  &--ready &__canvas {
    opacity: 1;
  }

  &--failed &__canvas {
    display: none;
  }
}
</style>
