// frank: the page's motion. Loaded in <head>; everything waits for the DOM.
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
    const phone = document.querySelector('.phone');
    const body = phone && phone.querySelector('.phone__body');
    if (body) {
      const convos = [...phone.querySelectorAll('template.convo')].map((t) => ({
        stamp: t.dataset.stamp, msgs: [...t.content.querySelectorAll('.msg')],
      }));

      // size the phone to its longest conversation, so it never sits half empty
      function fit() {
        const probe = body.cloneNode(false);
        probe.style.cssText = 'position:absolute;visibility:hidden;height:auto;left:-9999px;width:' + body.clientWidth + 'px';
        phone.appendChild(probe);
        let max = 0;
        for (const c of convos) {
          probe.innerHTML = '<p class="stamp">' + c.stamp + '</p>';
          c.msgs.forEach((m) => probe.appendChild(m.cloneNode(true)));
          const t = typingBubble(); probe.appendChild(t);
          max = Math.max(max, probe.scrollHeight);
        }
        probe.remove();
        body.style.height = max + 'px';
      }
      fit();
      if (document.fonts) document.fonts.ready.then(fit);
      addEventListener('resize', fit);


      let run = 0, current = 0, hovered = false, visible = true;

      async function show(i) {
        const id = ++run;
        current = i;
        if (reduce) {
          body.innerHTML = '<p class="stamp">' + convos[i].stamp + '</p>';
          convos[i].msgs.forEach((m) => body.appendChild(m.cloneNode(true)));
          return;
        }
        body.classList.add('is-clearing');
        await wait(300);
        if (id !== run) return;
        body.innerHTML = '<p class="stamp">' + convos[i].stamp + '</p>';
        body.classList.remove('is-clearing');
        const live = () => id === run && visible && !hovered;
        const done = await play(body, convos[i].msgs.map((m) => m.cloneNode(true)), live);
        if (!done) return;
        await wait(4200);
        if (id === run && visible && !hovered) show((i + 1) % convos.length);
      }

      if (!reduce) {
        phone.addEventListener('mouseenter', () => { hovered = true; });
        phone.addEventListener('mouseleave', () => { hovered = false; show(current); });
        let started = false;
        new IntersectionObserver(([e]) => {
          visible = e.isIntersecting;
          if (visible) { show(started ? current : 0); started = true; }
          else if (!visible) run++;
        }, { threshold: 0.15 }).observe(phone);
      }
    }

    // feature chats: each one sends its messages once, when it scrolls into view
    if (!reduce) {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          reveal([...e.target.querySelectorAll('.msg')]);
        }
      }, { threshold: 0.6 });
      document.querySelectorAll('[data-play]').forEach((c) => io.observe(c));
    }
  });
})();
