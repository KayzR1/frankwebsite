// frank: the page's motion and the hero demo. Loaded in <head>; everything waits for the DOM.
// Without this file (or with reduced motion) the page shows its messages at rest.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) document.documentElement.classList.add('js');

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const typingFor = (el) => Math.min(1400, 450 + el.textContent.length * 9);

  // Sounds: an original send swoosh and receive ding, made with Web Audio (no audio files).
  // Browsers only allow sound after the visitor interacts, so these play only when someone taps a question.
  let ctx = null;
  function audio() {
    if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (A) ctx = new A(); }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freqs, { type = 'sine', dur = 0.18, gain = 0.07, slide = 0 } = {}) {
    const c = ctx; if (!c) return;
    const t0 = c.currentTime;
    freqs.forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain();
      const t = t0 + i * 0.09;
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t); o.stop(t + dur + 0.02);
    });
  }
  const sendSound = () => tone([520], { type: 'triangle', dur: 0.16, gain: 0.05, slide: 2.2 });
  const receiveSound = () => tone([880, 1320], { dur: 0.22, gain: 0.06 });

  function typingBubble() {
    const t = document.createElement('p');
    t.className = 'msg msg--frank typing';
    t.setAttribute('aria-hidden', 'true');
    t.innerHTML = '<i></i><i></i><i></i>';
    return t;
  }

  // Send messages into the phone one by one: the student's appear, frank's are typed first.
  async function play(box, msgs, isLive, sound) {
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
      if (sound) fromFrank ? receiveSound() : sendSound();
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
    const tray = document.querySelector('.try');
    if (body && tray) {
      const convos = [...phone.querySelectorAll('template.convo')].map((t) => ({
        stamp: t.dataset.stamp, q: t.dataset.q, msgs: [...t.content.querySelectorAll('.msg')],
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

      // the questions you can tap
      const chips = convos.map((c, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'try__q'; b.textContent = c.q;
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => { audio(); chosen = true; show(i, true); });
        tray.appendChild(b);
        return b;
      });
      tray.hidden = false;

      let run = 0, current = 0, chosen = false, hovered = false, visible = true;
      const mark = (i) => chips.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));

      async function show(i, sound) {
        const id = ++run;
        current = i; mark(i);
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
        const live = () => id === run && visible && (sound || !hovered);
        const done = await play(body, convos[i].msgs.map((m) => m.cloneNode(true)), live, sound);
        if (!done || chosen) return; // once someone picks a question, they're driving
        await wait(4200);
        if (id === run && visible && !hovered) show((i + 1) % convos.length, false);
      }

      mark(0);
      if (!reduce) {
        phone.addEventListener('mouseenter', () => { hovered = true; });
        phone.addEventListener('mouseleave', () => { hovered = false; if (!chosen) show(current, false); });
        let started = false;
        new IntersectionObserver(([e]) => {
          visible = e.isIntersecting;
          if (visible && !chosen) { show(started ? current : 0, false); started = true; }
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
