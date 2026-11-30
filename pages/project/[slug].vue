<script setup>
const route = useRoute();
const { gsap } = useGsap();
const emitter = useEmitter();

const { data: project } = await useAsyncData(
  `project-${route.params.slug}`,
  () => queryContent(`project/${route.params.slug}`).findOne(),
);

// An unknown slug used to crash on `project.value.title` below (a 500 instead of a 404)
if (!project.value)
  throw createError({
    statusCode: 404,
    statusMessage: 'Project not found',
    fatal: true,
  });

const { base } = useRuntimeConfig().public;

if (process.server) {
  useHead({ htmlAttrs: { 'data-project-page': true } }, { mode: 'server' });
}

// The title was only set for the server render, so opening a project from the
// home page (client side navigation) never got it. The social image is the
// project's own, the image the app used for projects does not exist.
useHead({
  title: project.value.title,
  meta: project.value.image
    ? [
        {
          property: 'og:image',
          name: 'og:image',
          content: `${base}${project.value.image}`,
        },
      ]
    : [],
});

const projectPage = ref(null);

const showBackButton = () =>
  gsap.fromTo(
    '.nav__back-link',
    { autoAlpha: 0 },
    { autoAlpha: 1, delay: 0.7 },
  );

useImagesLoaded(projectPage, () => emitter.emit('images:loaded'));

emitter.once('overlay:hiding', showBackButton);
</script>

<template>
  <div ref="projectPage" class="projects-page">
    <ContentDoc />
  </div>
</template>

<style lang="scss">
[data-project-page] .loader {
  opacity: 0;
  pointer-events: none;
}

.projects-page {
  min-height: 100vh;
}
</style>
