<script setup>
useHead({
  title: 'Developer & Engineer',
  meta: [
    { property: 'og:title', name: 'og:title', content: 'Developer & Engineer' },
    { name: 'description', content: 'Perfection hides in details' },
    {
      property: 'og:description',
      name: 'og:description',
      content: 'Perfection hides in details',
    },
  ],
});
</script>

<template>
  <div>
    <VHeader />

    <Teleport to="body">
      <VMenu />
    </Teleport>
  </div>
</template>
