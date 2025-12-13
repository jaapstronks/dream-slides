export function attachThumbScale(thumb, { virtualWidth = 1600 } = {}) {
  if (!thumb) return () => {};

  const update = () => {
    const w = thumb.clientWidth || 1;
    const scale = w / virtualWidth;
    thumb.style.setProperty('--thumb-scale', String(scale));
  };

  update();
  const ro = new ResizeObserver(() => update());
  ro.observe(thumb);
  return () => ro.disconnect();
}


