/**
 * @param {import('vue').Ref<HTMLElement | null>} refEl
 * @param { () => any } callback
 */
export function useImagesLoaded(refEl, callback) {
  const stop = watch(
    () => unref(refEl),
    (el) => {
      if (!el) return;

      stop();

      waitForImages(el).then(callback);
    },
    { immediate: true },
  );
}

/**
 * @param {HTMLElement} wrapper
 * @param {number} timeoutInMs
 * @return {Promise<void>}
 */
function waitForImages(wrapper, timeoutInMs = 8000) {
  const images = Array.from(wrapper.querySelectorAll('img'));

  return new Promise((resolve) => {
    let pending = images.length;

    // nothing to wait for. This never resolved before, so a page without
    // images never finished its transition
    if (!pending) return resolve();

    // A picture that never answers must not keep the page behind the overlay
    // forever (the transition only plays once this resolves)
    const timer = setTimeout(resolve, timeoutInMs);

    function settle(image) {
      image.removeEventListener('load', onSettled);
      image.removeEventListener('error', onSettled);

      if (--pending === 0) {
        clearTimeout(timer);
        resolve();
      }
    }

    // a picture that failed to load is settled too, it will not get any
    // more loaded. Only 'load' was listened to before.
    function onSettled(event) {
      settle(event.currentTarget);
    }

    images.forEach((image) => {
      // In my case lazy images could be just ignored, but if needed you can create
      // `new Image` with appropriate src and wait for load event on this image
      if (image.complete || image.getAttribute('loading') === 'lazy')
        settle(image);
      else {
        image.addEventListener('load', onSettled);
        image.addEventListener('error', onSettled);
      }
    });
  });
}
