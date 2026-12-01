// frank: the week-with-frank scroll, plus small helpers. Loaded in <head>; everything waits for the DOM.
// Without this file the page still reads top to bottom: the whole week's thread shows on the phone.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  // ---- Frank's own visit counter: a random first-party cookie id, the page, where you came from, phone or laptop.
  // Sent to Frank's server only (no outside analytics); never anything typed. Global Privacy Control turns it off. ----
  const count = (() => {
    if (navigator.globalPrivacyControl) return () => {};
    let vid = (document.cookie.match(/(?:^|; )frank_vid=([a-f0-9]{32})/) || [])[1];
    if (!vid) {
      vid = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
      document.cookie = `frank_vid=${vid}; Max-Age=31536000; Path=/; SameSite=Lax; Secure`;
    }
    const page = (location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/').replace(/(.)\/$/, '$1');
    const src = new URLSearchParams(location.search).get('src');
    let ref = null;
    try { const r = document.referrer && new URL(document.referrer).hostname; if (r && r !== location.hostname) ref = r; } catch {}
    const device = matchMedia('(max-width: 600px)').matches ? 'phone' : matchMedia('(max-width: 1024px) and (pointer: coarse)').matches ? 'tablet' : 'desktop';
    return (kind) => {
      try { navigator.sendBeacon('https://app.justtextfrank.com/e/visit', JSON.stringify({ vid, kind, page, src, ref, device })); } catch {}
    };
  })();
  count('view');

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

      // ---- the phone's entrance (Apple-style, tied to the scroll): it rises in once the hero video has left the screen, and is fully in by the time
      // 2:00 pm reaches the upper quarter, the time list a beat later ----
      const stage = day.querySelector('.day__stage');
      const heroVid = day.querySelector('.hero-video');
      const firstWhen = day.querySelector('#ch-1 .chapter__when');
      if (stage && heroVid) {
        const clamp = (v) => Math.max(0, Math.min(1, v));
        const ease = (t) => 1 - Math.pow(1 - t, 3);
        let target = 0, now = 0, raf = 0;
        const measure = () => {
          // it waits until the hero video has left the screen (its fade, below the first screen, is past the top but for a faint tail) and
          // 2:00 pm is in the upper half, then rises in, fully in once the 2:00 pm heading ("Monday 2:00pm") is in the upper quarter
          const box = heroVid.getBoundingClientRect();
          const fade = parseFloat(getComputedStyle(heroVid).getPropertyValue('--fade')) / 100 * innerHeight || 0;
          const videoGone = box.bottom + scrollY - fade * 0.6;
          const whenTop = firstWhen ? firstWhen.getBoundingClientRect().top + scrollY : videoGone + innerHeight * 0.7;
          const startAt = Math.max(videoGone, whenTop - innerHeight * 0.45);
          const fullAt = Math.max(whenTop - innerHeight * 0.25, startAt + innerHeight * 0.1); // at least a little scroll, so it never just pops
          target = clamp((scrollY - startAt) / (fullAt - startAt));
        };
        const paint = () => {
          now += (target - now) * (reduce ? 1 : 0.22);
          if (Math.abs(target - now) < 0.001) now = target;
          const r = ease(now);
          stage.style.setProperty('--reveal', r.toFixed(4));
          stage.style.setProperty('--list', ease(clamp((now - 0.35) / 0.65)).toFixed(4));
          stage.classList.toggle('is-off', now === 0);
          raf = now !== target ? requestAnimationFrame(paint) : 0;
        };
        const update = () => { measure(); if (!raf) raf = requestAnimationFrame(paint); };
        addEventListener('scroll', update, { passive: true });
        addEventListener('resize', update, { passive: true });
        measure(); now = target; paint(); // a reload partway down the page starts at the right place, without animating in
      }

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
    const wl = document.getElementById('waitlist') || document.getElementById('start');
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
        if (r.value === 'Other' && r.checked) where.focus({ preventScroll: true });
        else where.value = '';
      }));
      // tapping a chosen answer again unchooses it (radios can't do that on their own)
      form.querySelectorAll('.chip').forEach((chip) => {
        const r = chip.querySelector('input[type="radio"]');
        if (!r) return;
        let was = false;
        chip.addEventListener('pointerdown', () => { was = r.checked; });
        chip.addEventListener('keydown', (e) => { if (e.key === ' ') was = r.checked; });
        chip.addEventListener('click', (e) => {
          if (e.target !== r || !was) return;
          r.checked = false; was = false;
          r.dispatchEvent(new Event('change', { bubbles: true }));
        });
      });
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
          if (res.ok) { showDone(); done.focus?.(); count('waitlist'); return; }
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

    // ---- Just ask: tap a question to see how Frank would answer (example data, in the bot's own formats) ----
    const ANSWERS = {
      "am i cooked in econ": "not cooked. you're at 87.4% in ECON 210 and the final's 25% of your grade, so an 86 keeps your B+.",
      "what's due tmrw": "Due tomorrow:\nTue 11:59 PM - ECON 210: Problem Set 4",
      "what do i need on the final for a B": "a 70 on the final keeps a B in ECON 210.",
      "did my lab get graded": "yep. DATA 101 Lab 5 graded: 18/20 (course: A 95.2%)",
      "what's my gpa": "3.62 this semester if your grades hold.",
      "any new announcements": "1 new in HIST 128: office hours move to Thu 2-3 PM this week.",
      "where's DATA 101": "DATA 101 meets MWF 9:05-9:55 AM in Phillips 215.",
      "what am i missing": "Missing:\n- ENGL 150: Reading response 6 (was due Oct 19)",
      "can i still get an A in HIST 128": "yes, but it's tight. you'd need a 96 on the final.",
      "what if i get an 80 on the midterm": "then STOR 155 lands at 83.9%, still a B.",
      "when's my next class": "DATA 101 at 9:05 AM tomorrow, Phillips 215.",
      "what's due this week": "Due:\nTue 11:59 PM - ECON 210: Problem Set 5\nThu 11:59 PM - DATA 101: Lab 6\nFri 10:10 AM - STOR 155: Quiz 4",
      "remind me at 9 to start the essay": "got it. I'll text you at 9:00 PM: start the essay.",
      "what's my grade in STOR 155": "STOR 155: 85.1% (B)",
      "how much is the final worth": "the ECON 210 final is 25% of your grade.",
      "/brief 6:30": "Morning brief set to 6:30 AM.",
      "/quiet": "Notifications off. I'll still answer when you text me.",
      "any new grades": "DATA 101 Lab 5 graded: 18/20 (course: A 95.2%)",
    };
    const wall = document.querySelector('.ask__rows');
    const panel = document.querySelector('.ask__answer');
    if (wall && panel) {
      wall.querySelectorAll('li').forEach((li) => {
        if (!ANSWERS[li.textContent]) return;
        li.tabIndex = li.hasAttribute('aria-hidden') ? -1 : 0;
        li.setAttribute('role', 'button');
      });
      let typingTimer;
      const clear = () => {
        clearTimeout(typingTimer);
        panel.hidden = true;
        wall.querySelectorAll('li.is-asked').forEach((x) => x.classList.remove('is-asked'));
      };
      const ask = (li) => {
        const q = li.textContent, a = ANSWERS[q];
        if (!a) return;
        if (li.classList.contains('is-asked')) return clear(); // tapping the same question again closes it
        document.getElementById('ask-q').textContent = q;
        // Frank "types" for a beat (three dots) before the answer lands, like iMessage
        const bubble = document.getElementById('ask-a');
        clearTimeout(typingTimer);
        const say = () => { bubble.classList.remove('typing'); bubble.textContent = a; };
        if (reduce) say();
        else {
          bubble.classList.add('typing');
          bubble.replaceChildren(...[0, 1, 2].map(() => document.createElement('i')));
          typingTimer = setTimeout(say, 1500);
        }
        panel.hidden = false;
        panel.classList.remove('is-new'); void panel.offsetWidth; panel.classList.add('is-new');
        wall.querySelectorAll('li.is-asked').forEach((x) => x.classList.remove('is-asked'));
        wall.querySelectorAll('li').forEach((x) => { if (x.textContent === q) x.classList.add('is-asked'); });
      };
      wall.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) ask(li); });
      wall.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('li')) { e.preventDefault(); ask(e.target); } });
      // a tap anywhere else, or Escape, closes the answer too
      document.addEventListener('click', (e) => { if (!panel.hidden && !e.target.closest('.ask__rows, .ask__answer')) clear(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) clear(); });
    }

    // ---- after joining: copy the share link ----
    const copyBtn = document.querySelector('.wl__share-copy');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(copyBtn.dataset.copy); copyBtn.textContent = 'Copied'; }
      catch { copyBtn.textContent = copyBtn.dataset.copy.replace('https://', ''); }
      setTimeout(() => { copyBtn.textContent = 'Copy link'; }, 2400);
    });

    // ---- launch page, phones: the sticky button shows once the hero's button has scrolled away, and hides at the plans ----
    const stick = document.querySelector('.stick');
    const heroBtn = document.querySelector('.chapter--hero .btn');
    const plans = document.getElementById('start');
    if (stick && heroBtn && plans) {
      let heroGone = false, atPlans = false;
      const set = () => {
        const on = heroGone && !atPlans;
        document.documentElement.classList.toggle('show-stick', on);
        stick.setAttribute('aria-hidden', on ? 'false' : 'true');
        stick.querySelector('a').tabIndex = on ? 0 : -1;
      };
      new IntersectionObserver(([e]) => { heroGone = !e.isIntersecting && e.boundingClientRect.top < 0; set(); }).observe(heroBtn);
      new IntersectionObserver(([e]) => { atPlans = e.isIntersecting; set(); }, { threshold: 0.15 }).observe(plans);
    }

    // ---- phones: hide the header's button while the hero's own button is on screen ----
    const heroCta = document.querySelector('.chapter--hero .btn');
    if (heroCta) new IntersectionObserver(([e]) => document.documentElement.classList.toggle('hero-cta-on', e.isIntersecting)).observe(heroCta);

    // ---- hero video: never downloaded for reduced motion or data saver (the poster still shows); paused while it's off screen ----
    const heroVideo = document.querySelector('.hero-video__v');
    if (heroVideo) {
      const saveData = navigator.connection && navigator.connection.saveData;
      if (reduce || saveData) {
        heroVideo.removeAttribute('autoplay');
        heroVideo.pause();
        heroVideo.querySelectorAll('source').forEach((s) => s.remove());
        heroVideo.load(); // drops anything already requested
      } else {
        // once a real frame is up, the poster under the video goes: in the fade the two would show through each other as a double image
        heroVideo.addEventListener('playing', () => heroVideo.parentElement.classList.add('has-frame'), { once: true });
        const tryPlay = () => { const p = heroVideo.play(); if (p && p.catch) p.catch(() => {}); }; // Low Power Mode can refuse: the poster stays
        new IntersectionObserver(([e]) => { if (e.isIntersecting) tryPlay(); else heroVideo.pause(); }, { threshold: 0.05 }).observe(heroVideo);
      }
    }

    // ---- footer: the faded message bubbles drift away from the cursor and ease back when it leaves ----
    const stage = document.querySelector('.foot__stage');
    const foot = stage && stage.closest('.foot');
    if (stage && foot && !reduce) {
      const R = 280, PUSH = 80, EASE = 0.12; // how far the cursor reaches, how far a bubble moves, how quickly it follows
      const bubbles = [...stage.querySelectorAll('.fb')].map((el) => ({ el, x: 0, y: 0, r: 0 }));
      let px = null, py = null, raf = 0;
      const tick = () => {
        let moving = false;
        for (const b of bubbles) {
          let tx = 0, ty = 0, tr = 0;
          if (px !== null) {
            const box = b.el.getBoundingClientRect();
            // where the bubble would sit without its current push
            const cx = box.left + box.width / 2 - b.x, cy = box.top + box.height / 2 - b.y;
            const dx = cx - px, dy = cy - py, d = Math.hypot(dx, dy) || 1;
            const f = Math.max(0, 1 - d / R);
            tx = (dx / d) * f * f * PUSH; ty = (dy / d) * f * f * PUSH; tr = (dx / d) * f * 10;
          }
          b.x += (tx - b.x) * EASE; b.y += (ty - b.y) * EASE; b.r += (tr - b.r) * EASE;
          if (Math.abs(tx - b.x) > 0.1 || Math.abs(ty - b.y) > 0.1 || Math.abs(tr - b.r) > 0.05) moving = true;
          b.el.style.transform = `translate(${b.x.toFixed(2)}px, ${b.y.toFixed(2)}px) rotate(${b.r.toFixed(2)}deg)`;
        }
        raf = moving ? requestAnimationFrame(tick) : 0;
      };
      const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
      foot.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; kick(); }, { passive: true });
      foot.addEventListener('pointerleave', () => { px = py = null; kick(); });
      addEventListener('scroll', () => { if (px !== null) kick(); }, { passive: true }); // the page moving under a still cursor counts too
    }

    // ---- liquid glass: the sheen on each glass card follows the cursor (eased), and settles back when it leaves ----
    if (!reduce && matchMedia('(hover: hover)').matches) {
      document.querySelectorAll('.step, .about .contact').forEach((card) => {
        let x = 30, y = 0, tx = 30, ty = 0, raf = 0;
        const tick = () => {
          x += (tx - x) * 0.18; y += (ty - y) * 0.18;
          card.style.setProperty('--mx', x.toFixed(1) + '%'); card.style.setProperty('--my', y.toFixed(1) + '%');
          raf = Math.abs(tx - x) > 0.2 || Math.abs(ty - y) > 0.2 ? requestAnimationFrame(tick) : 0;
        };
        const go = () => { if (!raf) raf = requestAnimationFrame(tick); };
        card.addEventListener('pointermove', (e) => {
          const r = card.getBoundingClientRect();
          tx = ((e.clientX - r.left) / r.width) * 100; ty = ((e.clientY - r.top) / r.height) * 100; go();
        }, { passive: true });
        card.addEventListener('pointerleave', () => { tx = 30; ty = 0; go(); });
      });
    }

    // ---- one gentle reveal for the sections after the week ----
    if (!reduce) {
      const els = document.querySelectorAll('.steps, .how__more, .join__grid');
      const ro = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-seen'); ro.unobserve(e.target); } }), { threshold: 0.05 });
      els.forEach((el) => { el.classList.add('reveal'); ro.observe(el); });
    }
  });
})();
