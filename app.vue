<script setup>
const { gsap } = useGsap();
const { base } = useRuntimeConfig().public;

function setVh() {
  const windowHeight = window.innerHeight;

  gsap.set(document.documentElement, { '--vh': `${windowHeight / 100}px` });
}

useHead({
  meta: [
    { property: 'url', name: 'url', content: base },
    { property: 'og:url', name: 'og:url', content: base },
    { property: 'og:image', name: 'og:image', content: `${base}/logo.png` },
  ],
  link: [{ rel: 'canonical', href: base }],
});

onMounted(() => {
  setVh();

  const unregister = on(window, 'resize', setVh);

  setTimeout(
    () => import('~/lib/greeting').then((module) => module.logGreeting()),
    250,
  );

  onBeforeUnmount(() => {
    unregister();
  });
});
</script>

<template>
  <VNavbar />

  <NuxtPage />

  <VPointer />
  <VLoader />
</template>
