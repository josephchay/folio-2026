<script setup>
const DEFAULT_LINES = ['I can see', 'how I contribute', 'to this company'];

const { data: contribution } = await useAsyncData('contribution-text', () =>
  queryContent('contribution').findOne(),
);

const { ScrollTrigger } = useGsap();

const lines = computed(() =>
  contribution.value?.clauses?.length
    ? contribution.value.clauses
    : DEFAULT_LINES,
);

const header = ref(null);
const paragraphs = ref(null);

let triggers = [];

onMounted(() => {
  const items = Array.from(paragraphs.value.$el.querySelectorAll('p'));

  if (!items.length) return;

  // how far every paragraph has been read, 0..1
  const read = items.map(() => 0);
  let current = -1;

  function update() {
    // all paragraphs together fill the lines one after another, so it does not
    // matter whether there are as many paragraphs as lines
    const total = read.reduce((sum, value) => sum + value, 0) / items.length;

    lines.value.forEach((_, line) => {
      const progress = Math.min(
        Math.max(total * lines.value.length - line, 0),
        1,
      );

      header.value?.setProgress(line, progress);
    });

    // the paragraph in the reading zone is bright, the others step back
    const next = read.reduce(
      (last, value, index) => (value > 0.001 ? index : last),
      -1,
    );

    if (next === current) return;

    current = next;

    items.forEach((item, index) =>
      item.classList.toggle('is-active', index === next),
    );
  }

  triggers = items.map((item, index) =>
    ScrollTrigger.create({
      trigger: item,
      start: 'top 78%',
      end: 'bottom 45%',
      onUpdate: (self) => {
        read[index] = self.progress;
        update();
      },
      onRefresh: (self) => {
        read[index] = self.progress;
        update();
      },
    }),
  );

  // text reflows once the web fonts are in
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
});

onBeforeUnmount(() => {
  triggers.forEach((trigger) => trigger.kill());
});
</script>

<template>
  <section
    id="contribution"
    class="contribution"
    aria-labelledby="contribution-title"
    data-scroll-section
  >
    <!--
      NOTE: the sticky target is this wrapper and not the section. Locomotive
      counts the scroll twice when its target is a data-scroll-section that is
      on screen while it updates (resize, ScrollTrigger.refresh) and the
      heading would never stick again.
    -->
    <div id="contribution-layout" class="contribution__layout">
      <!-- stays on screen while the paragraphs scroll past -->
      <div
        class="contribution__stage"
        data-scroll
        data-scroll-sticky
        data-scroll-target="#contribution-layout"
      >
        <VContributionHeader
          ref="header"
          class="contribution__header"
          :lines="lines"
        />
      </div>

      <ContentRenderer
        ref="paragraphs"
        :value="contribution"
        class="contribution__content"
      />
    </div>
  </section>
</template>

<style lang="scss">
.contribution {
  --edge: clamp(1rem, 7vw, 5rem);

  position: relative;

  color: var(--ff-color);

  padding: 4rem var(--edge) 0;
  margin-top: -2px;

  background-color: var(--surface-color);

  pointer-events: all;
  transition: color 400ms;

  // BELOW the smooth scroll breakpoint the scroll is native: the heading is a
  // band that sticks to the top and the paragraphs slide away under it
  &__stage {
    position: sticky;
    top: 0;
    z-index: 2;

    margin-inline: calc(-1 * var(--edge));
    padding-inline: var(--edge);

    background: linear-gradient(var(--surface-color) 78%, transparent);
  }

  &__header {
    height: clamp(9.5rem, 22svh, 14rem);
  }

  &__content {
    position: relative;
    z-index: 1;

    font-size: var(--step-0);
    line-height: 1.4;
    color: darken($color: #ffffff, $amount: 25);

    max-width: min(30ch, 100%);

    margin: 0 auto;
    // the outlined heading gets a moment before the first paragraph is read
    padding: 26vh 0 36vh;

    p {
      margin: 0 0 28vh;
      opacity: 0.28;

      transition: opacity 500ms;

      &:last-child {
        margin-bottom: 0;
      }

      &.is-active {
        opacity: 1;
      }

      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    }

    @media (prefers-color-scheme: light) {
      color: lighten($color: #000000, $amount: 25);
    }
  }

  // AT the smooth scroll breakpoint (locomotive scroll): two columns, the
  // heading stage is made sticky by locomotive (data-scroll-sticky)
  @media screen and (min-width: 1024px) {
    padding-top: 0;

    &__layout {
      display: grid;
      grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.7fr);
      column-gap: clamp(2rem, 5vw, 6rem);
      align-items: start;
    }

    &__stage {
      display: flex;
      align-items: center;

      position: relative;

      height: 100vh;
      height: 100svh;

      margin-inline: 0;
      padding-inline: 0;

      background: none;
    }

    &__header {
      height: min(36rem, 72svh);
    }

    &__content {
      margin: 0;
      // the first paragraph arrives after the heading had its moment alone
      padding: 90vh 0 70vh;

      p {
        margin-bottom: 40vh;

        &:last-child {
          margin-bottom: 0;
        }
      }
    }
  }
}
</style>
