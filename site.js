// frank: the page's motion and small helpers. Loaded in <head>; everything waits for the DOM.
// Without this file (or with reduced motion) the page shows its messages at rest.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) document.documentElement.classList.add('js');

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const typingFor = (el) => Math.min(1400, 450 + el.textContent.length * 9);


  function typingBubble() {
    const t = document.createElement('p');
    t.className = 'msg msg--frank typing';
    t.setAttribute('aria-hidden', 'true');
    t.innerHTML = '<i></i><i></i><i></i>';
    return t;
  }

  // Send messages into the phone one by one: the student's appear, frank's are typed first.
  async function play(box, msgs, isLive) {
    for (const m of msgs) {
      if (!isLive()) return false;
      const fromFrank = m.classList.contains('msg--frank');
      if (fromFrank) {
        const t = typingBubble();
        box.appendChild(t);
        await wait(typingFor(m));
        t.remove();
      } else {
        await wait(500);
      }
      if (!isLive()) return false;
      m.classList.add('is-in');
      box.appendChild(m);
      await wait(650);
    }
    return true;
  }

  // Reveal messages that are already in place (no layout shift): frank's bubble shows typing dots first.
  async function reveal(msgs) {
    for (const m of msgs) {
      if (m.classList.contains('msg--frank')) {
        m.classList.add('is-typing');
        await wait(typingFor(m));
        m.classList.remove('is-typing');
      } else {
        await wait(450);
      }
      m.classList.add('is-in');
      await wait(550);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    // hero: one continuing thread, like Messages. It starts full (the first exchange is in the HTML),
    // then each next conversation is sent below it and older texts scroll up out of view.
    const phone = document.querySelector('.phone');
    const body = phone && phone.querySelector('.phone__body');
    if (body && !reduce) {
      const convos = [...phone.querySelectorAll('template.convo')].map((t) => ({
        stamp: t.dataset.stamp, msgs: [...t.content.querySelectorAll('.msg')],
      }));
      let run = 0, next = 1 % convos.length, hovered = false, visible = false;
      // keep the newest text in view by scrolling the thread (scrolling never shifts the page's layout)
      const follow = () => body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' });
      new MutationObserver(follow).observe(body, { childList: true });
      // drop old texts off the top, keeping the view where it is
      const trim = () => {
        while (body.children.length > 12) {
          const h = body.firstElementChild.offsetHeight + 10;
          body.firstElementChild.remove();
          body.scrollTop -= h;
        }
      };
      async function loop() {
        const id = ++run;
        const live = () => id === run && visible && !hovered;
        for (;;) {
          await wait(3200);
          if (!live()) return;
          const c = convos[next];
          const stamp = document.createElement('p');
          stamp.className = 'stamp is-in';
          stamp.textContent = c.stamp;
          body.appendChild(stamp);
          if (!(await play(body, c.msgs.map((m) => m.cloneNode(true)), live))) return;
          next = (next + 1) % convos.length;
          trim();
        }
      }
      phone.addEventListener('mouseenter', () => { hovered = true; run++; });
      phone.addEventListener('mouseleave', () => { hovered = false; if (visible) loop(); });
      new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        visible && !hovered ? loop() : run++;
      }, { threshold: 0.15 }).observe(phone);
    }

    // Join buttons: land on the form with the cursor in the first field
    const first = document.getElementById('wl-name');
    document.querySelectorAll('a[href="#waitlist"]').forEach((a) => a.addEventListener('click', () => {
      setTimeout(() => first && first.focus({ preventScroll: true }), 450);
    }));
    // hide the header's Join button while the form itself is on screen
    const wl = document.getElementById('waitlist');
    if (wl) new IntersectionObserver(([e]) => document.documentElement.classList.toggle('at-waitlist', e.isIntersecting), { threshold: 0.2 }).observe(wl);

    // the hero video: plays only while on screen, never under reduced motion (the poster stays)
    const video = document.querySelector('.hero__video');
    if (video && !reduce) {
      video.preload = 'auto';
      new IntersectionObserver(([e]) => { e.isIntersecting ? video.play().catch(() => {}) : video.pause(); }, { threshold: 0.1 }).observe(video);
    }

    // the header turns solid once the hero starts to scroll away
    const setScrolled = () => document.documentElement.classList.toggle('is-scrolled', scrollY > 40);
    setScrolled();
    addEventListener('scroll', setScrolled, { passive: true });

    // one gentle reveal per section
    if (!reduce) {
      const els = document.querySelectorAll('.texts .head, .cards, .how__setup, .how__data, .join__grid');
      const ro = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-seen'); ro.unobserve(e.target); } }), { threshold: 0.12 });
      els.forEach((el) => { el.classList.add('reveal'); ro.observe(el); });
    }

    // feature chats: each one sends its messages once, when it scrolls into view
    if (!reduce) {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          reveal([...e.target.querySelectorAll('.msg')]);
        }
      }, { threshold: 0.35 });
      document.querySelectorAll('[data-play]').forEach((c) => io.observe(c));
    }
  });
})();
