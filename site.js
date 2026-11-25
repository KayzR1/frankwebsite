// frank: the week-with-frank scroll, plus small helpers. Loaded in <head>; everything waits for the DOM.
// Without this file the page still reads top to bottom: every notification shows on the lock screen.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  document.addEventListener('DOMContentLoaded', () => {
    // ---- the week: whichever chapter is in the middle of the screen sets the sky, the lock screen's time and its notifications ----
    const day = document.querySelector('.day');
    if (day) {
      const chapters = [...day.querySelectorAll('.chapter[data-c]')];
      const notes = [...day.querySelectorAll('.lock .note[data-n]')];
      const time = day.querySelector('.lock__time');
      const date = day.querySelector('.lock__date');
      let current = -1;
      const show = (c) => {
        if (c === current) return;
        current = c;
        day.dataset.c = String(c);
        const ch = chapters.find((x) => Number(x.dataset.c) === c);
        if (ch && time) time.textContent = ch.dataset.time;
        if (ch && date) date.textContent = ch.dataset.date;
        for (const n of notes) {
          const k = Number(n.dataset.n);
          n.classList.toggle('is-on', k <= c);
          n.classList.toggle('is-old', k < c);
        }
      };
      show(0);
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) show(Number(e.target.dataset.c));
      }, { rootMargin: '-45% 0px -45% 0px' });
      chapters.forEach((ch) => io.observe(ch));

      // phones: each chapter carries its own notification under its words
      for (const ch of chapters) {
        const c = Number(ch.dataset.c);
        if (c === 0) continue;
        // Monday night is a conversation, so that chapter carries the thread instead of a notification
        const src = c === 2 ? day.querySelector('.thread__msgs') : notes.find((n) => Number(n.dataset.n) === c);
        if (!src) continue;
        const copy = src.cloneNode(true);
        copy.classList.add('is-on');
        copy.setAttribute('aria-hidden', 'true');
        ch.appendChild(copy);
      }
    }

    // ---- the header turns solid once you scroll ----
    const setScrolled = () => document.documentElement.classList.toggle('is-scrolled', scrollY > 40);
    setScrolled();
    addEventListener('scroll', setScrolled, { passive: true });

    // ---- Join buttons: land on the form with the cursor in the first field ----
    const first = document.getElementById('wl-name');
    document.querySelectorAll('a[href="#waitlist"]').forEach((a) => a.addEventListener('click', () => {
      setTimeout(() => first && first.focus({ preventScroll: true }), 450);
    }));
    // hide the header's Join button while the form itself is on screen
    const wl = document.getElementById('waitlist');
    if (wl) new IntersectionObserver(([e]) => document.documentElement.classList.toggle('at-waitlist', e.isIntersecting), { threshold: 0.2 }).observe(wl);

    // ---- one gentle reveal for the sections after the week ----
    if (!reduce) {
      const els = document.querySelectorAll('.how__setup, .how__data, .join__grid');
      const ro = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-seen'); ro.unobserve(e.target); } }), { threshold: 0.12 });
      els.forEach((el) => { el.classList.add('reveal'); ro.observe(el); });
    }
  });
})();
