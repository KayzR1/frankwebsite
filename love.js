// "love" — a heart-shaped ribbon of review cards (the texts students sent us), drawn in WebGL.
// The ribbon flows slowly along the heart; at the heart's top dip and bottom tip it twists edge-on.
// Scrolling the section into view flies the cards in from all over and settles them into the heart (scrolling back up undoes it).
// The mouse tilts the heart; dragging (or swiping sideways on a phone) pulls the ribbon, which glides on after you let go.
(() => {
  const root = document.querySelector('.love');
  if (!root) return;
  const canvas = root.querySelector('.love__canvas');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = canvas && canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) { root.classList.add('love--still'); return; }

  const CELLS = 11;                                         // media/reviews.jpg: 11 review screenshots on a 4 x 4 grid of 512px squares (2048px, so it can be mipmapped)
  const SEG = 10;                                           // each card bends along the curve in this many strips

  // ---- the heart curve, scaled to about 2 units wide, sampled by arc length ----
  const SAMPLES = 1600, pts = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const t = (i / SAMPLES) * Math.PI * 2;
    pts.push([16 * Math.sin(t) ** 3 / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.12]);
  }
  const cum = [0];
  for (let i = 1; i <= SAMPLES; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const P = cum[SAMPLES];
  const tipS = cum[SAMPLES / 2];                            // t = pi: the bottom point; s = 0: the top dip
  const at = (s) => {                                       // point on the curve at arc length s (wraps)
    s = ((s % P) + P) % P;
    let lo = 0, hi = SAMPLES;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const f = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f];
  };
  // outward side of the curve: the sampled heart runs clockwise, so outward is the tangent turned left
  const W = 0.42, GAP = 0.035, N = Math.floor(P / (W + GAP)), STEP = P / N;
  const half = W / 2;
  const wrapD = (a, b) => { const d = Math.abs(a - b) % P; return Math.min(d, P - d); };
  const frame = (s, time) => {                              // centre, width direction and depth of the ribbon at s
    const a = at(s - 0.004), b = at(s + 0.004), c = at(s);
    let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty, ny = tx;
    // twist edge-on at the dip and the tip, and roll gently everywhere else so it reads as a ribbon, not a sticker
    const bump = Math.exp(-((wrapD(s, 0) / (W * 0.95)) ** 2)) + Math.exp(-((wrapD(s, tipS) / (W * 0.95)) ** 2));
    const tilt = Math.min(1, bump) * Math.PI / 2 * 0.96 + 0.32 * Math.sin((s / P) * Math.PI * 6 + time * 0.5);
    const z = 0.22 * Math.sin((s / P) * Math.PI * 4 + 0.6);  // half the ribbon passes in front of the word, half behind
    return { c: [c[0], c[1], z], w: [nx * Math.cos(tilt), ny * Math.cos(tilt), Math.sin(tilt)] };
  };

  // per-card randomness for the fly-in: where it starts, how it is turned, when it leaves
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cards = Array.from({ length: N }, (_, i) => {
    const ax = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], al = Math.hypot(...ax) || 1;
    return {
      cell: i % CELLS,
      delay: rnd() * 0.45,
      off: [(rnd() - 0.5) * 4.2, (rnd() - 0.5) * 3.2 - 0.6, (rnd() - 0.6) * 3.5],
      axis: ax.map((v) => v / al), spin: (rnd() - 0.5) * Math.PI * 2.4,
    };
  });

  // ---- GL setup ----
  const vs = `attribute vec3 p; attribute vec2 uv; attribute vec3 n; attribute float cell;
    uniform mat4 mvp; varying vec2 vUv; varying float vCell; varying float vFace;
    void main(){ vUv = uv; vCell = cell; vec4 q = mvp * vec4(p,1.); vFace = n.z; gl_Position = q; }`;
  const fs = `precision mediump float; uniform sampler2D tex; uniform float word; uniform sampler2D wordTex;
    varying vec2 vUv; varying float vCell; varying float vFace;
    void main(){
      if (word > .5) { vec4 c = texture2D(wordTex, vUv); if (c.a < .5) discard; gl_FragColor = vec4(c.rgb / max(c.a,.001), 1.); return; }
      vec2 d = abs(vUv - .5) - (.5 - .11); float r = length(max(d, 0.)) - .11;            // rounded corners
      if (r > 0.) discard;
      float col = mod(vCell, 4.), row = floor(vCell / 4. + .001);
      vec2 t = vec2((col + .004 + vUv.x * .992) / 4., (row + .004 + (1. - vUv.y) * .992) / 4.);
      vec3 c = texture2D(tex, t).rgb;
      float face = abs(vFace);
      c *= mix(.42, 1., smoothstep(.0, .75, face));                                 // edge-on cards fall into shadow
      if (gl_FrontFacing) c *= .55;                                                 // the back of the ribbon is darker
      gl_FragColor = vec4(c, 1.);
    }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { root.classList.add('love--still'); return; }
  gl.useProgram(prog);
  root.classList.add('love--live');                                              // the canvas takes over drawing the word
  const loc = (n) => gl.getAttribLocation(prog, n), uni = (n) => gl.getUniformLocation(prog, n);
  const A = { p: loc('p'), uv: loc('uv'), n: loc('n'), cell: loc('cell') };

  // one interleaved buffer: x y z  u v  nx ny nz  cell  (9 floats a vertex)
  const STRIDE = 9, VPC = (SEG + 1) * 2;
  const verts = new Float32Array(N * VPC * STRIDE);
  const idx = []; for (let k = 0; k < N; k++) for (let j = 0; j < SEG; j++) { const b = k * VPC + j * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  // the word: one more quad at the back of the buffer
  const wordBase = N * VPC; const allVerts = new Float32Array(verts.length + 4 * STRIDE);
  idx.push(wordBase, wordBase + 1, wordBase + 2, wordBase + 1, wordBase + 3, wordBase + 2);
  const vbo = gl.createBuffer(), ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  const F = 4;
  gl.vertexAttribPointer(A.p, 3, gl.FLOAT, false, STRIDE * F, 0);
  gl.vertexAttribPointer(A.uv, 2, gl.FLOAT, false, STRIDE * F, 3 * F);
  gl.vertexAttribPointer(A.n, 3, gl.FLOAT, false, STRIDE * F, 5 * F);
  gl.vertexAttribPointer(A.cell, 1, gl.FLOAT, false, STRIDE * F, 8 * F);
  [A.p, A.uv, A.n, A.cell].forEach((a) => gl.enableVertexAttribArray(a));

  const texture = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([123, 175, 212, 255])); return t; };
  const reviewsTex = texture(0), wordTex = texture(1);
  gl.uniform1i(uni('tex'), 0); gl.uniform1i(uni('wordTex'), 1);
  const uWord = uni('word'), uMvp = uni('mvp');

  const img = new Image();
  img.onload = () => {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, reviewsTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);   // small text stays smooth instead of shimmering
    const af = gl.getExtension('EXT_texture_filter_anisotropic'); if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    draw();
  };
  img.src = root.dataset.src || 'media/reviews.jpg';

  // "love" set in the wordmark's type: Bricolage Grotesque 800, white
  let wordAspect = 2.6;
  const paintWord = () => {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    const size = 300, font = `800 ${size}px "Bricolage Grotesque", "Avenir Next", system-ui, sans-serif`;
    x.font = font;
    const track = -0.05 * size;                                                    // the wordmark's -0.05em letter-spacing
    const letters = ['l', 'o', 'v', 'e'];
    const widths = letters.map((l) => x.measureText(l).width);
    const total = widths.reduce((a, b) => a + b, 0) + track * (letters.length - 1);
    c.width = Math.ceil(total + size * 0.2); c.height = Math.ceil(size * 1.25);
    x.font = font; x.textBaseline = 'alphabetic';
    let px = size * 0.1;
    letters.forEach((l, i) => { x.fillStyle = '#ffffff'; x.fillText(l, px, size * 0.98); px += widths[i] + track; });
    wordAspect = c.width / c.height;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, wordTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    draw();
  };
  (document.fonts ? document.fonts.load('800 100px "Bricolage Grotesque"').catch(() => {}) : Promise.resolve()).then(paintWord);

  // ---- matrices ----
  const persp = (fov, asp, near, far) => { const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
    return [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]; };
  const mul = (a, b) => { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };
  const rotY = (a) => [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1];
  const rotX = (a) => [1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1];
  const trans = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  const rotAxis = (v, ax, ang) => { const c = Math.cos(ang), s = Math.sin(ang), d = ax[0] * v[0] + ax[1] * v[1] + ax[2] * v[2];
    return [v[0] * c + (ax[1] * v[2] - ax[2] * v[1]) * s + ax[0] * d * (1 - c),
            v[1] * c + (ax[2] * v[0] - ax[0] * v[2]) * s + ax[1] * d * (1 - c),
            v[2] * c + (ax[0] * v[1] - ax[1] * v[0]) * s + ax[2] * d * (1 - c)]; };
  const ease = (t) => 1 - (1 - t) ** 3;

  // ---- state ----
  let flow = 0, vel = 0, time = 0, progress = reduce ? 1 : 0;
  let mx = 0, my = 0, tmx = 0, tmy = 0;
  let dragging = false, lastX = 0, lastT = 0, visible = false, raf = 0, last = 0;
  const DRIFT = reduce ? 0 : 0.09;                                               // units a second the ribbon flows by itself

  const build = () => {
    for (let k = 0; k < N; k++) {
      const card = cards[k], s0 = k * STEP + flow;
      const tk = ease(Math.min(1, Math.max(0, (progress - card.delay) / 0.55)));
      // the card's own centre on the ribbon, so it can fly and spin about it
      const mid = frame(s0 + W / 2, time).c;
      for (let j = 0; j <= SEG; j++) {
        const s = s0 + (W * j) / SEG, f = frame(s, time);
        for (let side = 0; side < 2; side++) {
          const v = side ? 1 : -1;                                                // +1: the outer edge, the card's top
          let px = f.c[0] + f.w[0] * v * half, py = f.c[1] + f.w[1] * v * half, pz = f.c[2] + f.w[2] * v * half;
          if (tk < 1) {
            let l = [px - mid[0], py - mid[1], pz - mid[2]];
            l = rotAxis(l, card.axis, card.spin * (1 - tk));
            const sc = tk;
            px = mid[0] + card.off[0] * (1 - tk) + l[0] * sc;
            py = mid[1] + card.off[1] * (1 - tk) + l[1] * sc;
            pz = mid[2] + card.off[2] * (1 - tk) + l[2] * sc;
          }
          // the card's facing: the ribbon's width direction crossed with its run
          const o = ((k * VPC) + j * 2 + side) * STRIDE;
          verts[o] = px; verts[o + 1] = py; verts[o + 2] = pz;
          verts[o + 3] = j / SEG; verts[o + 4] = side;
          const nz = Math.abs(Math.cos(Math.asin(Math.max(-1, Math.min(1, f.w[2])))));
          verts[o + 5] = 0; verts[o + 6] = 0; verts[o + 7] = nz;
          verts[o + 8] = card.cell;
        }
      }
    }
    allVerts.set(verts);
    // the word sits in the heart's middle, at depth 0, so the ribbon passes in front of it and behind it
    const wh = 0.9, ww = wh * wordAspect, wy = 0.05, o = wordBase * STRIDE;
    const corners = [[-ww / 2, wy - wh / 2, 0, 1], [-ww / 2, wy + wh / 2, 0, 0], [ww / 2, wy - wh / 2, 1, 1], [ww / 2, wy + wh / 2, 1, 0]];
    corners.forEach((c, i) => { const q = o + i * STRIDE; allVerts[q] = c[0]; allVerts[q + 1] = c[1]; allVerts[q + 2] = 0; allVerts[q + 3] = c[2]; allVerts[q + 4] = c[3];
      allVerts[q + 5] = 0; allVerts[q + 6] = 0; allVerts[q + 7] = 1; allVerts[q + 8] = 0; });
  };

  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  function draw() {
    resize();
    const asp = canvas.width / (canvas.height || 1), fov = 0.62, tf = Math.tan(fov / 2);
    const fitW = 2.9, fitH = 2.7;                                               // the heart with its ribbon, plus a margin
    const dist = Math.max(fitH / 2 / tf, fitW / 2 / (tf * asp));
    const view = mul(trans(0, 0, -dist), mul(rotX(my * 0.22), rotY(mx * 0.42)));
    gl.uniformMatrix4fv(uMvp, false, new Float32Array(mul(persp(fov, asp, 0.1, 40), view)));
    build();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, allVerts, gl.DYNAMIC_DRAW);
    gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(uWord, 0); gl.drawElements(gl.TRIANGLES, N * SEG * 6, gl.UNSIGNED_SHORT, 0);
    gl.uniform1f(uWord, 1); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, N * SEG * 6 * 2);
  }

  const readScroll = () => {
    if (reduce) return;
    const r = root.getBoundingClientRect(), vh = window.innerHeight;
    progress = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.9)));               // 0 as it enters, 1 once its top is near the top of the screen
  };

  const tick = (now) => {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    time += reduce ? 0 : dt;
    if (!dragging) { vel *= Math.pow(0.04, dt); flow += (DRIFT + vel) * dt; }
    mx += (tmx - mx) * Math.min(1, dt * 4); my += (tmy - my) * Math.min(1, dt * 4);
    readScroll();
    draw();
    if (visible) raf = requestAnimationFrame(tick);
  };
  const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }, { rootMargin: '120px 0px' }).observe(root);
  addEventListener('resize', () => { if (!visible) draw(); });

  // the mouse leans the heart toward it
  root.addEventListener('pointermove', (e) => {
    const r = root.getBoundingClientRect();
    if (e.pointerType === 'mouse') { tmx = ((e.clientX - r.left) / r.width - 0.5) * 2; tmy = ((e.clientY - r.top) / r.height - 0.5) * 2; }
    if (dragging) {
      const dx = e.clientX - lastX, t = performance.now(), u = 3 / r.width;          // the ribbon follows the finger
      flow -= dx * u; vel = -(dx * u) / Math.max(0.008, (t - lastT) / 1000) * 0.6;
      lastX = e.clientX; lastT = t; start();
    }
  });
  root.addEventListener('pointerleave', () => { tmx = 0; tmy = 0; });
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastT = performance.now(); vel = 0; root.classList.add('is-dragging'); });
  const up = () => { if (dragging) { dragging = false; root.classList.remove('is-dragging'); } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);

  readScroll(); draw();
})();
