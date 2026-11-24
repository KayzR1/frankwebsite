// frank: the page's motion. Loaded in <head>; everything waits for the DOM.
// Without this file (or with reduced motion) the page shows every message at rest.
(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches) return;
  root.classList.add('js');

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const typingFor = (el) => Math.min(1400, 450 + el.textContent.length * 9);

  function typingBubble() {
    const t = document.createElement('p');
    t.className = 'msg msg--frank typing';
    t.setAttribute('aria-hidden', 'true');
    t.innerHTML = '<i></i><i></i><i></i>';
    return t;
  }

  // Send messages into a container one by one: the student's appear, frank's are typed first.
  async function play(box, msgs, isLive) {
    for (const m of msgs) {
      if (!isLive()) return false;
      if (m.classList.contains('msg--frank')) {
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
    // 1. hero: four real conversations, one after another
    const phone = document.querySelector('.phone');
    const body = phone && phone.querySelector('.phone__body');
    if (body) {
      const first = [...body.querySelectorAll('.msg')].map((m) => m.cloneNode(true));
      const convos = [{ stamp: body.dataset.stamp, msgs: first }].concat(
        [...phone.querySelectorAll('template.convo')].map((t) => ({
          stamp: t.dataset.stamp,
          msgs: [...t.content.querySelectorAll('.msg')],
        }))
      );
      const btn = phone.querySelector('.phone__pause');
      let paused = false, hovered = false, visible = true, run = 0;
      const live = (id) => () => id === run && !paused && !hovered && visible;
      btn.hidden = false;

      async function loop(start) {
        const id = ++run;
        for (let i = start; ; i = (i + 1) % convos.length) {
          const c = convos[i];
          body.classList.add('is-clearing');
          await wait(350);
          if (id !== run) return;
          body.innerHTML = '';
          const stamp = document.createElement('p');
          stamp.className = 'stamp';
          stamp.textContent = c.stamp;
          body.appendChild(stamp);
          body.classList.remove('is-clearing');
          body.dataset.at = i;
          const done = await play(body, c.msgs.map((m) => m.cloneNode(true)), live(id));
          if (!done) return;
          await wait(3800);
          if (!live(id)()) return;
        }
      }
      const resume = () => { if (!paused && !hovered && visible) loop(Number(body.dataset.at || 0)); };
      const halt = () => { run++; body.classList.remove('is-clearing'); };

      btn.addEventListener('click', () => {
        paused = !paused;
        btn.setAttribute('aria-pressed', String(paused));
        btn.setAttribute('aria-label', paused ? 'Play the conversation' : 'Pause the conversation');
        paused ? halt() : resume();
      });
      phone.addEventListener('mouseenter', () => { hovered = true; halt(); });
      phone.addEventListener('mouseleave', () => { hovered = false; resume(); });
      new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        visible ? resume() : halt();
      }, { threshold: 0.3 }).observe(phone);
      // replay the first conversation as if it were being sent now, then the rest in turn
      body.dataset.at = 0;
      loop(0);
    }

    // 2. feature chats: each one sends its messages once, when it scrolls into view
    const chats = document.querySelectorAll('.log__chat[data-play]');
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        reveal([...e.target.querySelectorAll('.msg')]);
      }
    }, { threshold: 0.6 });
    chats.forEach((c) => io.observe(c));

    // 3. the strip of questions: a pause button for anything that keeps moving
    const asks = document.querySelector('.asks');
    const ab = asks && asks.querySelector('.asks__pause');
    if (ab) ab.addEventListener('click', () => {
      const p = asks.classList.toggle('is-paused');
      ab.setAttribute('aria-pressed', String(p));
      ab.textContent = p ? 'Play' : 'Pause';
    });
  });
})();
