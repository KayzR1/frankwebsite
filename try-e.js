// Prototype E: the hero builds in once (CSS), and each later block rises in as it scrolls into view.
(() => {
  document.documentElement.classList.add('js');
  addEventListener('DOMContentLoaded', () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = document.querySelectorAll('.vs .h2, .vs__noise, .vs__frank, .bento .h2, .tile, .ask .h2, .price > *:not(.halo)');
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      io.unobserve(e.target);
    }), { threshold: 0.12 });
    els.forEach((el, i) => { el.classList.add('rv'); el.style.transitionDelay = `${(i % 3) * 70}ms`; io.observe(el); });
  });
})();
