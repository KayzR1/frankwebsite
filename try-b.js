// Prototype B: each chat plays like a real thread when it scrolls in. Frank "types" before each of his texts; yours just send.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.documentElement.classList.add('js');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const play = async (chat) => {
    for (const el of [...chat.children]) {
      if (el.classList.contains('b--f')) {
        const dots = document.createElement('p');
        dots.className = 'typing on';
        dots.setAttribute('aria-hidden', 'true');
        dots.innerHTML = '<i></i><i></i><i></i>';
        chat.insertBefore(dots, el);
        await wait(Math.min(1200, 380 + el.textContent.length * 9));
        dots.remove();
      } else {
        await wait(el.classList.contains('when') ? 120 : 450);
      }
      el.classList.add('on');
      await wait(160);
    }
  };
  addEventListener('DOMContentLoaded', () => {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      play(e.target);
    }), { threshold: 0.35 });
    document.querySelectorAll('[data-chat]').forEach((c) => io.observe(c));
  });
})();
