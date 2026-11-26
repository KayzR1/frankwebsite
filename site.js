// frank: the week-with-frank scroll, plus small helpers. Loaded in <head>; everything waits for the DOM.
// Without this file the page still reads top to bottom: the whole week's thread shows on the phone.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  document.addEventListener('DOMContentLoaded', () => {
    // ---- the week: whichever chapter is in the middle of the screen sets the sky, the phone's clock and how far the thread has got ----
    const day = document.querySelector('.day');
    if (day) {
      const chapters = [...day.querySelectorAll('.chapter[data-c]')];
      const groups = [...day.querySelectorAll('.day__stage .grp[data-g]')];
      const clock = day.querySelector('.phone__clock');
      const msgs = day.querySelector('.phone__msgs');
      const track = day.querySelector('.phone__track');
      // keep the newest message in view: slide the thread up (a transform, so nothing around it moves)
      const follow = () => {
        const g = groups.find((x) => Number(x.dataset.g) === current);
        if (!g || !msgs || !track) return;
        const shift = Math.max(0, g.offsetTop + g.offsetHeight + 10 - msgs.clientHeight);
        track.style.transform = `translateY(${-shift}px)`;
      };
      addEventListener('resize', follow, { passive: true });
      // on narrow screens the phone sits under the hero and stays on Monday morning; each chapter shows its own day instead
      const wide = matchMedia('(min-width: 861px)');
      let current = -1;
      const show = (sky) => {
        day.dataset.c = String(sky);
        const c = wide.matches ? sky : 0;
        if (c === current) return;
        const forward = c > current;
        current = c;
        const ch = chapters.find((x) => Number(x.dataset.c) === c);
        if (ch && clock) clock.textContent = ch.dataset.time;
        for (const g of groups) {
          const k = Number(g.dataset.g);
          g.classList.toggle('is-on', k <= c);
          // only the day you just scrolled into types itself out; going back up just shows what was there
          g.classList.toggle('is-new', forward && k === c);
        }
        follow();
      };
      show(0);
      wide.addEventListener('change', () => show(Number(day.dataset.c) || 0));
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) show(Number(e.target.dataset.c));
      }, { rootMargin: '-45% 0px -45% 0px' });
      chapters.forEach((ch) => io.observe(ch));

      // phones: each chapter after the first carries its own day of the thread under its words
      for (const ch of chapters) {
        const c = Number(ch.dataset.c);
        const src = groups.find((g) => Number(g.dataset.g) === c);
        if (!src || c === 0) continue;
        const copy = src.cloneNode(true);
        copy.classList.remove('is-on', 'is-new');
        copy.setAttribute('aria-hidden', 'true');
        ch.insertBefore(copy, ch.querySelector('.btn')); // the thread sits above a chapter's button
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

    // ---- waitlist: send to Formspree in the background; without this script the form posts normally and comes back to ?joined=1 ----
    const form = document.getElementById('wl');
    const done = document.getElementById('wl-done');
    const errorBox = document.getElementById('wl-error');
    if (form && done) {
      const showDone = () => { form.hidden = true; done.hidden = false; };
      const params = new URLSearchParams(location.search);
      if (params.get('joined') === '1') showDone();
      const src = (params.get('src') || 'web').slice(0, 40);
      form.elements.source.value = src;

      // "Other" opens a short "Where?" box; picking anything else clears it
      const where = document.getElementById('wl-heard-other');
      form.querySelectorAll('input[name="heard"]').forEach((r) => r.addEventListener('change', () => {
        if (!where) return;
        if (r.value === 'Other') where.focus({ preventScroll: true });
        else where.value = '';
      }));
      const button = form.querySelector('button[type="submit"]');
      const label = button.textContent;
      const fail = (html) => { errorBox.innerHTML = html; errorBox.hidden = false; };
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        errorBox.hidden = true;
        form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
        button.disabled = true;
        button.textContent = 'Joining…';
        try {
          const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
          if (res.ok) { showDone(); done.focus?.(); return; }
          const data = await res.json().catch(() => ({}));
          const errs = Array.isArray(data.errors) ? data.errors : [];
          if (errs.length) {
            for (const e of errs) { const el = e.field && form.elements[e.field]; if (el && el.setAttribute) el.setAttribute('aria-invalid', 'true'); }
            errorBox.textContent = errs.map((e) => e.message).filter(Boolean).join(' ');
            errorBox.hidden = false;
          } else throw new Error('send failed');
        } catch {
          fail('Something went wrong. Try again, or email <a href="mailto:hello@justtextfrank.com">hello@justtextfrank.com</a>.');
        } finally {
          // what they typed stays in the form; only the button resets
          button.disabled = false;
          button.textContent = label;
        }
      });
    }

    // ---- privacy and terms: mark the section you're reading in the side list ----
    const toc = [...document.querySelectorAll('.legal__toc a[href^="#"]')];
    if (toc.length) {
      const byId = new Map(toc.map((a) => [a.getAttribute('href').slice(1), a]));
      const mark = (id) => toc.forEach((a) => a.classList.toggle('is-here', a === byId.get(id)));
      const so = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) mark(e.target.id);
      }, { rootMargin: '-90px 0px -70% 0px' });
      byId.forEach((_, id) => { const h = document.getElementById(id); if (h) so.observe(h); });
      mark(toc[0].getAttribute('href').slice(1));
    }

    // ---- one gentle reveal for the sections after the week ----
    if (!reduce) {
      const els = document.querySelectorAll('.steps, .how__more, .join__grid');
      const ro = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-seen'); ro.unobserve(e.target); } }), { threshold: 0.05 });
      els.forEach((el) => { el.classList.add('reveal'); ro.observe(el); });
    }
  });
})();
