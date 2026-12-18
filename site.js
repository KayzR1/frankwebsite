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
    // ---- a week with Frank (Tomo-style): the section pins for one screen while you scroll through it. How far you are through it picks the moment:
    // its words fade in on the left, its line in the list lights up, and the phone (which holds still) shows that moment's texts ----
    const story = document.querySelector('.story');
    if (story) {
      const beats = [...story.querySelectorAll('.story__beat')];
      const links = [...story.querySelectorAll('.story__index a')];
      const groups = [...story.querySelectorAll('.grp[data-g]')];
      const clock = story.querySelector('.phone__clock');
      const times = beats.map((b) => (b.querySelector('.chapter__when')?.childNodes[1]?.textContent || '').trim());
      const n = beats.length;
      // a notification card floats beside the phone (desktop; CSS hides it on phones): what Frank texts at each moment, the current one fades in
      const NOTES = [
        ['7:00 AM', 'Morning brief', 'ENGL 150 Reading response 6 is due at 5:00 PM. First class is 9:05.'],
        ['2:00 PM', 'Due in 3 hours', 'Reading response 6 [ENGL 150] is due at 5:00 PM.'],
        ['6:45 PM', 'Missing work', 'Reading response 6 was due Oct 19. Canvas marked it missing.'],
        ['9:12 PM', 'ECON 210', "You're at 87.4%. An 86 on the final keeps your B+."],
        ['Sunday', 'Your week ahead', '3 things due. ECON 210 moved from 86.2% to 87.4%.'],
      ];
      const phoneEl = story.querySelector('.phone');
      const noteEls = NOTES.slice(0, beats.length).map(([when, title, text]) => {
        const el = document.createElement('div'); el.className = 'note';
        const icon = document.createElement('img'); icon.className = 'note__icon'; icon.src = 'favicon.svg'; icon.alt = ''; icon.width = 36; icon.height = 36;
        const body = document.createElement('div'); body.className = 'note__body';
        const top = document.createElement('p'); top.className = 'note__top';
        const app = document.createElement('b'); app.textContent = 'Frank'; const t = document.createElement('span'); t.textContent = when; top.append(app, t);
        const h = document.createElement('p'); h.className = 'note__title'; h.textContent = title;
        const x = document.createElement('p'); x.className = 'note__text'; x.textContent = text;
        body.append(top, h, x); el.append(icon, body); return el;
      });
      if (phoneEl) { const wrap = document.createElement('div'); wrap.className = 'notes'; wrap.setAttribute('aria-hidden', 'true'); wrap.append(...noteEls); phoneEl.append(wrap); }
      let current = -1;
      const show = (c) => {
        if (c === current) return;
        current = c;
        story.dataset.c = String(c);
        beats.forEach((b, i) => { b.classList.toggle('is-on', i === c); b.setAttribute('aria-hidden', String(i !== c)); });
        links.forEach((a, i) => a.classList.toggle('is-on', i === c));
        noteEls.forEach((el, i) => el.classList.toggle('is-on', i === c));
        groups.forEach((g) => { const i = Number(g.dataset.g); g.classList.toggle('is-on', i === c); g.classList.toggle('is-past', i < c); });
        if (clock && times[c]) clock.textContent = times[c];
      };
      const pick = () => {
        const range = story.offsetHeight - innerHeight; // the scrolling the section is pinned for
        const into = scrollY - (story.getBoundingClientRect().top + scrollY);
        const p = range > 0 ? Math.max(0, Math.min(0.9999, into / range)) : 0;
        show(Math.floor(p * n));
      };
      // phones: scale the phone to fit the room under the words (its own size stays, so its texts don't get cramped)
      const phone = story.querySelector('.phone');
      const stageEl = story.querySelector('.story__stage');
      const narrow = matchMedia('(max-width: 860px)');
      const fit = () => {
        if (!phone || !stageEl) return;
        if (!narrow.matches) return phone.style.removeProperty('--k');
        phone.style.setProperty('--k', '1');
        const room = stageEl.getBoundingClientRect().bottom - phone.getBoundingClientRect().top - 10;
        phone.style.setProperty('--k', Math.max(0.5, Math.min(1, room / phone.offsetHeight)).toFixed(3));
      };
      addEventListener('resize', fit, { passive: true });
      fit();
      let queued = false;
      const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; pick(); }); } };
      addEventListener('scroll', onScroll, { passive: true });
      addEventListener('resize', onScroll, { passive: true });
      pick();
    }

    // ---- phones: the header's About and Join become a two-line menu button. It opens a full-screen panel (Tomo-style): Get started with the
    // Messages icon and About, big, at the top; Terms, Privacy and Instagram, small, at the bottom ----
    const bar = document.querySelector('.top__bar');
    const nav = bar && bar.querySelector('.top__right');
    if (nav) {
      const about = nav.querySelector('.top__link');
      const cta = nav.querySelector('.btn');
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'menu-btn';
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-controls', 'menu');
      toggle.setAttribute('aria-label', 'Menu');
      toggle.innerHTML = '<i></i><i></i>';
      const panel = document.createElement('nav');
      panel.className = 'menu';
      panel.id = 'menu';
      panel.setAttribute('aria-label', 'Menu');
      panel.hidden = true;
      const link = (href, text, cls) => { const a = document.createElement('a'); a.href = href; a.className = cls; a.textContent = text; return a; };
      const main = document.createElement('div');
      main.className = 'menu__main';
      if (cta) {
        const a = link(cta.getAttribute('href'), 'Get started', 'menu__link');
        a.insertAdjacentHTML('beforeend', '<img class="menu__im" src="media/imessage.svg" alt="" width="40" height="40">');
        main.append(a);
      }
      if (about) {
        const a = link(about.getAttribute('href'), 'About', 'menu__link');
        if (about.hasAttribute('aria-current')) a.setAttribute('aria-current', 'page');
        main.append(a);
      }
      const foot = document.createElement('div');
      foot.className = 'menu__foot';
      foot.append(link('terms', 'Terms', 'menu__small'), link('privacy', 'Privacy', 'menu__small'));
      const ig = link('https://www.instagram.com/justtextfrank', '', 'menu__ig');
      ig.target = '_blank';
      ig.rel = 'noopener';
      ig.setAttribute('aria-label', 'Frank on Instagram');
      ig.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.6" cy="6.4" r="1.3" fill="currentColor"/></svg>';
      foot.append(ig);
      panel.append(main, foot);
      const setOpen = (open) => {
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
        panel.hidden = !open;
        document.documentElement.classList.toggle('menu-open', open);
      };
      toggle.addEventListener('click', () => setOpen(panel.hidden));
      panel.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
      addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { setOpen(false); toggle.focus(); } });
      // back to a laptop-wide window: the panel has no button to close it there, so it closes itself
      matchMedia('(min-width: 861px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
      bar.append(toggle);
      bar.after(panel);
    }

    // ---- phones: over the hero the header is just the logo and the menu button on the video; its dark bar only comes in once the hero is gone ----
    const hero = document.querySelector('.hero');
    if (hero) new IntersectionObserver(([e]) => document.documentElement.classList.toggle('in-hero', e.isIntersecting), { rootMargin: '-72px 0px 0px 0px' }).observe(hero);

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
      const heads = toc.map((a) => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
      let queued = false;
      const update = () => {
        queued = false;
        // The last sections are shorter than the screen and can't reach the top, so at the very bottom the last one counts.
        const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
        const here = atEnd ? heads[heads.length - 1] : heads.filter((h) => h.getBoundingClientRect().top <= 200).pop() || heads[0];
        mark(here.id);
      };
      addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
      addEventListener('resize', update);
      update();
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

    // ---- one gentle reveal for the sections after the week ----
    if (!reduce) {
      const els = document.querySelectorAll('.steps, .how__more, .join__grid');
      const ro = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-seen'); ro.unobserve(e.target); } }), { threshold: 0.05 });
      els.forEach((el) => { el.classList.add('reveal'); ro.observe(el); });
    }
  });

  // ---- the logo and "Skip to content" point at #main so they work without this script; with it, they do their job and leave the address bar clean ----
  document.addEventListener('DOMContentLoaded', () => {
    const main = document.getElementById('main');
    document.querySelectorAll('a[href="#main"]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      if (a.classList.contains('skip') && main) { main.setAttribute('tabindex', '-1'); main.focus({ preventScroll: true }); main.scrollIntoView(); }
      else scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      history.replaceState(null, '', location.pathname + location.search);
    }));
    if (location.hash === '#main') history.replaceState(null, '', location.pathname + location.search); // an old link or bookmark with #main
  });
})();
