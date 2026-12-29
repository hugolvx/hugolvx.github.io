// hugolv.tech landscape: the flat one, drawn on a 2D canvas and drifting sideways. index.html talks to it through window.Flat.
(() => {
  function create(canvas, hooks) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches, ach = hooks.ach || (() => {});
  let mfx = { level: 0, pulse: 0 }, hidden = false;

  const cv = canvas;
  const ctx = cv.getContext("2d", { alpha: false });
  const sky = document.createElement("canvas");
  const sctx = sky.getContext("2d");
  const nsky = document.createElement("canvas");
  const nctx = nsky.getContext("2d");
  let W, H, horizon, stars, clouds;
  let lift = 0, raf = 0;                      // lift: how far the camera has sunk towards the ground (worlds/journey.js scrolls it)
  const LIFT = [0.16, 0.24, 0.38, 0.58, 0.95], SKYLIFT = 0.1, NEARLIFT = 1.25;   // nearer things rise faster

  // deterministic noise so the landscape is endless and never repeats exactly
  const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const noise = x => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return hash(i) * (1 - u) + hash(i + 1) * u;
  };
  const fbm = (x, oct = 4) => {
    let v = 0, a = 0.5, f = 1;
    for (let o = 0; o < oct; o++) { v += a * noise(x * f + o * 17.3); a *= 0.5; f *= 2.03; }
    return v;
  };
  const ridge = x => {
    let v = 0, a = 0.55, f = 1;
    for (let o = 0; o < 4; o++) { v += a * (1 - Math.abs(noise(x * f + o * 9.1) * 2 - 1)); a *= 0.5; f *= 2.1; }
    return v;
  };

  // landscape layers, far -> near. speed = how fast it slides past
  const layers = [
    { speed: 0.035, color: "#8d5f86", y: x => horizon - ridge(x * 0.0018) * H * 0.26 + H * 0.02 },
    { speed: 0.08,  color: "#5e3d68", y: x => horizon - fbm(x * 0.0032 + 40) * H * 0.16 + H * 0.035, haze: true },
    { speed: 0.18,  color: "#3a2647", y: x => horizon + H * 0.05 - fbm(x * 0.0026 + 90) * H * 0.09, trees: { cell: 16, size: 0.035, density: 0.55 }, marks: "far" },
    { speed: 0.36,  color: "#23172e", y: x => horizon + H * 0.12 - fbm(x * 0.0035 + 150) * H * 0.07, trees: { cell: 26, size: 0.06, density: 0.5 }, marks: "near" },
    { speed: 0.75,  color: "#130c1b", y: x => horizon + H * 0.23 - fbm(x * 0.0022 + 210) * H * 0.035, grass: 10, poles: true },
  ];

  // night colours for each layer (the scene blends towards these as it gets dark)
  const NIGHT = ["#2c2f5c", "#20234a", "#161a39", "#0e1029", "#07071a"];
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  for (let i = 0; i < layers.length; i++) { layers[i].day = rgb(layers[i].color); layers[i].night = rgb(NIGHT[i]); }
  const mix = (a, b, k) => `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)},${Math.round(a[2] + (b[2] - a[2]) * k)})`;
  const turnK = n => Math.min(1, Math.abs(1 - 2 * n) * 1.8);     // light and shade fade out while the sun hands over to the moon, so they never flip sides
  const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  // dusk holds, fades to night, night holds, back to dusk. Seconds since entering.
  // quick: a short dusk, night arrives about 15s in and lasts a minute, then a brief sunset before it all comes round again
  const CYCLE = 95;
  const nightAt = s => {
    const c = s % CYCLE;
    if (c < 6) return 0;
    if (c < 18) return smooth((c - 6) / 12);
    if (c < 78) return 1;
    return 1 - smooth((c - 78) / 17);
  };

  // pre-rendered sprites: crescent moon, soft glow, lit window
  const sprite = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); return c; };
  const moonImg = sprite(640, 640, m => {
    m.scale(4, 4);
    const g = m.createRadialGradient(80, 80, 0, 80, 80, 80);
    g.addColorStop(0, "rgba(220,230,255,0.35)"); g.addColorStop(0.3, "rgba(200,215,255,0.12)"); g.addColorStop(1, "rgba(200,215,255,0)");
    m.fillStyle = g; m.fillRect(0, 0, 160, 160);
    m.fillStyle = "rgba(150,165,215,0.16)"; m.beginPath(); m.arc(80, 80, 21.6, 0, 6.283); m.fill();      // the dark side, just visible
    const d = sprite(640, 640, k => {
      k.scale(4, 4);
      k.fillStyle = "#f6f3ff"; k.beginPath(); k.arc(80, 80, 22, 0, 6.283); k.fill();
      k.globalCompositeOperation = "source-atop";
      for (let i = 0; i < 26; i++) {                  // craters
        const a = 1.6 + hash(i + 3) * 2.6, q = 12 + hash(i + 40) * 9.5, cr = 0.6 + hash(i + 80) * 2.4;
        k.fillStyle = `rgba(120,125,165,${(0.12 + hash(i + 9) * 0.16).toFixed(2)})`;
        k.beginPath(); k.arc(80 + Math.cos(a) * q, 80 + Math.sin(a) * q, cr, 0, 6.283); k.fill();
      }
      k.globalCompositeOperation = "destination-out"; k.fillStyle = "#000"; k.shadowColor = "#000"; k.shadowBlur = 9;
      k.beginPath(); k.arc(92, 72, 20, 0, 6.283); k.fill();
    });
    m.shadowColor = "rgba(230,235,255,0.9)"; m.shadowBlur = 50;
    m.drawImage(d, 0, 0, 160, 160);
  });
  const starImg = sprite(48, 48, m => {               // a bright star: a hard point in a soft halo, with faint spikes
    const g = m.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.09, "rgba(245,248,255,0.95)"); g.addColorStop(0.2, "rgba(190,210,255,0.28)"); g.addColorStop(1, "rgba(170,190,255,0)");
    m.fillStyle = g; m.fillRect(0, 0, 48, 48);
    for (const [w, h] of [[23, 0.7], [0.7, 23]]) { m.fillStyle = "rgba(220,230,255,0.35)"; m.beginPath(); m.ellipse(24, 24, w, h, 0, 0, 6.283); m.fill(); }
  });
  const glowImg = sprite(128, 128, m => {
    const g = m.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,225,170,0.9)"); g.addColorStop(0.3, "rgba(255,190,140,0.35)"); g.addColorStop(1, "rgba(255,170,130,0)");
    m.fillStyle = g; m.fillRect(0, 0, 128, 128);
  });
  const winImg = sprite(32, 32, m => {
    const g = m.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,200,120,0.85)"); g.addColorStop(0.4, "rgba(255,170,90,0.3)"); g.addColorStop(1, "rgba(255,170,90,0)");
    m.fillStyle = g; m.fillRect(0, 0, 32, 32);
  });

  // Drawn at the screen's own sharpness, up to about 2.6 million pixels. Q is canvas pixels per
  // page pixel; it's lowered by itself (through ease) if the device struggles.
  let Q = 1, ease = 1;
  function buildSky() {
    const resized = W !== (cv.clientWidth || innerWidth) || H !== (cv.clientHeight || innerHeight);
    W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight;
    Q = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2600000 / (W * H))) * ease;
    horizon = H * 0.6;
    for (const c of [cv, sky, nsky]) { c.width = Math.round(W * Q); c.height = Math.round(H * Q); }
    ctx.setTransform(Q, 0, 0, Q, 0, 0);
    sctx.setTransform(Q, 0, 0, Q, 0, 0);
    nctx.setTransform(Q, 0, 0, Q, 0, 0);

    const ng = nctx.createLinearGradient(0, 0, 0, horizon + H * 0.1);
    ng.addColorStop(0, "#03041a");
    ng.addColorStop(0.45, "#0b1035");
    ng.addColorStop(0.8, "#1c2556");
    ng.addColorStop(1, "#33386a");
    nctx.fillStyle = ng; nctx.fillRect(0, 0, W, H);
    const mg = nctx.createRadialGradient(W * 0.26, H * 0.2, 0, W * 0.26, H * 0.2, Math.max(W, H) * 0.5);
    mg.addColorStop(0, "rgba(150,170,255,0.18)"); mg.addColorStop(1, "rgba(150,170,255,0)");
    nctx.fillStyle = mg; nctx.fillRect(0, 0, W, H);
    paintMilkyWay(nctx);

    const g = sctx.createLinearGradient(0, 0, 0, horizon + H * 0.1);
    g.addColorStop(0, "#1a1c4d");
    g.addColorStop(0.3, "#3b3478");
    g.addColorStop(0.55, "#8a4f8c");
    g.addColorStop(0.75, "#e0708a");
    g.addColorStop(0.9, "#ffa16a");
    g.addColorStop(1, "#ffd38c");
    sctx.fillStyle = g; sctx.fillRect(0, 0, W, H);

    const sx = W * 0.66, sy = horizon - H * 0.07;
    const glow = sctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(W, H) * 0.6);
    glow.addColorStop(0, "rgba(255,240,200,1)");
    glow.addColorStop(0.04, "rgba(255,220,160,0.9)");
    glow.addColorStop(0.12, "rgba(255,170,120,0.45)");
    glow.addColorStop(0.35, "rgba(230,110,130,0.15)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    sctx.fillStyle = glow; sctx.fillRect(0, 0, W, H);

    if (!resized) return;                       // only the sharpness changed: keep the same stars and clouds
    stars = Array.from({ length: Math.floor(W * H / 5200) }, () => ({
      x: Math.random() * W, y: Math.random() * H * 0.5,
      r: Math.random() ** 5 * 1.2 + 0.5, tint: Math.random(), p: Math.random() * 6.28, s: 0.5 + Math.random() * 1.5
    }));

    clouds = Array.from({ length: 6 }, (_, i) => makeCloud(i));
  }

  // soft beams fanning up from the low sun at dusk; the mountains drawn after them cut them off
  function drawRays(sx, sy, t, n) {
    const tt = reduced ? 0 : t, len = Math.max(W, H) * 0.55, k = (1 - n / 0.9);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.3 + Math.sin(tt * 0.07 + i * 1.7) * 0.05;
      const w = 0.02 + 0.014 * Math.sin(i * 2.3 + tt * 0.11);
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, len);
      g.addColorStop(0, `rgba(255,200,150,${(0.05 * k * (0.6 + 0.4 * Math.sin(tt * 0.5 + i * 2.1))).toFixed(3)})`); g.addColorStop(1, "rgba(255,170,130,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a - w) * len, sy + Math.sin(a - w) * len);
      ctx.lineTo(sx + Math.cos(a + w) * len, sy + Math.sin(a + w) * len);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  // the edge of each ridge catches the light: warm on the sunward side at dusk, silver near the moon at night
  function rimLight(L, li, off, n, sunX, moon) {
    const lx = n < 0.5 ? sunX : (moon ? moon.x : W * 0.26), reach = W * (0.55 - li * 0.08);
    const col = n < 0.5 ? "255,196,150" : "190,205,255", a = (n < 0.5 ? 0.55 * (1 - n * 1.6) : 0.22 * (n - 0.5) * 2) * (1 - li * 0.25);
    if (a <= 0.01) return;
    const g = ctx.createLinearGradient(lx - reach, 0, lx + reach, 0);
    g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.5, `rgba(${col},${a.toFixed(3)})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.strokeStyle = g; ctx.lineWidth = 1.6 - li * 0.3;
    ctx.beginPath();
    const x0 = Math.max(0, lx - reach), x1 = Math.min(W + 8, lx + reach);
    for (let x = x0 - (x0 % 6); x <= x1; x += 6) { const y = L.y(x + off) + 0.8; x === x0 - (x0 % 6) ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
  }

  // low mist that pools along the valleys and drifts a little slower than the land
  const mistImg = sprite(1024, 96, m => {
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * 1024, y = 50 + (Math.random() - 0.5) * 36, r = 25 + Math.random() * 90;
      for (const dx of [-1024, 0, 1024]) {                                  // drawn three times so the strip tiles
        const g = m.createRadialGradient(x + dx, y, 0, x + dx, y, r);
        g.addColorStop(0, `rgba(255,255,255,${(0.08 + Math.random() * 0.12).toFixed(3)})`); g.addColorStop(1, "rgba(255,255,255,0)");
        m.fillStyle = g; m.beginPath(); m.ellipse(x + dx, y, r, r * 0.32, 0, 0, 6.283); m.fill();
      }
    }
  });
  const mistTint = [sprite(1024, 96, m => { m.drawImage(mistImg, 0, 0); m.globalCompositeOperation = "source-in"; m.fillStyle = "#ffc2b8"; m.fillRect(0, 0, 1024, 96); }),
                    sprite(1024, 96, m => { m.drawImage(mistImg, 0, 0); m.globalCompositeOperation = "source-in"; m.fillStyle = "#b8c6ff"; m.fillRect(0, 0, 1024, 96); })];
  function drawMist(L, li, off, t, n) {
    const tt = reduced ? 0 : t, mw = Math.max(W, 1024) * 0.9, mh = H * (li === 2 ? 0.09 : 0.11);
    const base = horizon + H * (li === 2 ? 0.05 : 0.13), shift = (off * 0.85 + tt * 6 * (li - 1.5)) % mw;
    for (const [img, a] of [[mistTint[0], 1 - n], [mistTint[1], n]]) {
      if (a < 0.02) continue;
      ctx.globalAlpha = a * (li === 2 ? 0.45 : 0.6) * (1 - n * 0.35) * (0.85 + 0.15 * Math.sin(tt * 0.3 + li));
      for (let x = Math.round(-shift - mw); x < W; x += Math.round(mw)) ctx.drawImage(img, x, base - mh / 2, Math.round(mw), mh);
    }
    ctx.globalAlpha = 1;
  }

  // a faint band of the Milky Way across the night sky: a soft glow, thousands of tiny stars and dark dust lanes
  function paintMilkyWay(c) {
    const len = Math.hypot(W, H) * 1.2, bw = Math.max(W, H) * 0.11;
    c.save();
    c.beginPath(); c.rect(0, 0, W, horizon); c.clip();
    c.translate(W * 0.62, H * 0.12); c.rotate(0.42);
    for (const [k, a] of [[2.4, 0.04], [1.2, 0.06], [0.55, 0.07]]) {
      const g = c.createLinearGradient(0, -bw * k, 0, bw * k);
      g.addColorStop(0, "rgba(170,180,255,0)"); g.addColorStop(0.5, `rgba(200,195,255,${a})`); g.addColorStop(1, "rgba(170,180,255,0)");
      c.fillStyle = g; c.fillRect(-len / 2, -bw * k, len, bw * k * 2);
    }
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    for (let i = 0, n = Math.floor(W * H / 260); i < n; i++) {
      const x = (Math.random() - 0.5) * len, y = gauss() * bw * 1.1, r = Math.random() < 0.93 ? 0.6 : 1.1;
      c.fillStyle = `rgba(${225 + Math.random() * 30 | 0},${225 + Math.random() * 30 | 0},255,${(0.15 + Math.random() * 0.45) * (1 - Math.abs(y) / (bw * 1.8))})`;
      c.fillRect(x, y, r, r);
    }
    c.globalCompositeOperation = "multiply";            // dust lanes break up the glow
    for (let i = 0; i < 18; i++) {
      const x = (Math.random() - 0.5) * len, y = gauss() * bw * 0.35, rx = bw * (0.3 + Math.random() * 0.6);
      const g = c.createRadialGradient(x, y, 0, x, y, rx);
      g.addColorStop(0, "rgba(70,70,120,0.22)"); g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, rx * 0.35, 0, 0, 6.283); c.fill();
    }
    c.restore();
  }

  // northern lights: a pre-drawn curtain, sliced into strips that sway like a ribbon
  const auroraImg = (hue) => sprite(64, 256, m => {
    for (let x = 0; x < 64; x++) {                    // vertical rays of slightly different strength
      const k = 0.8 + 0.2 * Math.sin(x * 0.4);
      const g = m.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, `hsla(${hue + 60},80%,70%,0)`);
      g.addColorStop(0.45, `hsla(${hue + 40},80%,65%,${0.18 * k})`);
      g.addColorStop(0.82, `hsla(${hue},90%,62%,${0.75 * k})`);
      g.addColorStop(0.9, `hsla(${hue - 10},95%,75%,${0.9 * k})`);
      g.addColorStop(1, `hsla(${hue},90%,60%,0)`);
      m.fillStyle = g; m.fillRect(x, 0, 1, 256);
    }
  });
  const AURORA = [
    { img: auroraImg(140), y: 0.06, h: 0.3, f1: 0.0042, f2: 0.011, sp: 0.22, a: 0.55, x0: 0.18, x1: 0.95 },
    { img: auroraImg(285), y: 0.02, h: 0.24, f1: 0.0031, f2: 0.009, sp: -0.17, a: 0.28, x0: 0.4, x1: 1.05 },
  ];
  // drawn small into its own canvas (strips overwrite each other there, so no bright seams), then added to the sky in one go
  const auCv = document.createElement("canvas"), auCtx = auCv.getContext("2d");
  function drawAurora(t, n) {
    if (n < 0.05) return;
    const tt = reduced ? 0 : t, aw = Math.max(80, Math.round(W / 5)), ah = Math.max(60, Math.round(H / 4));
    if (auCv.width !== aw || auCv.height !== ah) { auCv.width = aw; auCv.height = ah; }
    auCtx.clearRect(0, 0, aw, ah);
    auCtx.globalCompositeOperation = "lighter";
    for (const A of AURORA) {
      const x0 = Math.round(aw * A.x0), x1 = Math.round(aw * A.x1);
      for (let x = x0; x < x1; x++) {
        const X = x * 5;                                                            // position in screen pixels
        const e = Math.sin(((x - x0) / (x1 - x0)) * Math.PI);
        const wave = Math.sin(X * A.f1 + tt * A.sp) * H * 0.05 + Math.sin(X * A.f2 - tt * A.sp * 2.3) * H * 0.018;
        const hh = H * A.h * (0.7 + 0.3 * Math.sin(X * 0.006 + tt * 0.4));
        auCtx.globalAlpha = A.a * e * (0.65 + 0.35 * Math.sin(X * 0.02 + tt * 0.9));
        auCtx.drawImage(A.img, 58 - Math.abs(((x * 0.6) % 116) - 58), 0, 5, 256, x, (H * A.y + wave + H * A.h - hh) / 4, 1, hh / 4);
      }
    }
    auCtx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = n;
    ctx.drawImage(auCv, 0, 0, W, H);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  }

  // clouds grown from layered noise: ragged edges, thick middles, and the sun catching them from below
  const NT = Float32Array.from({ length: 65536 }, (_, i) => hash(i * 0.731 + 5));
  const n2 = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = (i & 255) + ((j & 255) << 8), b = (i + 1 & 255) + ((j & 255) << 8), c = (i & 255) + ((j + 1 & 255) << 8), d = (i + 1 & 255) + ((j + 1 & 255) << 8);
    return (NT[a] * (1 - u) + NT[b] * u) * (1 - v) + (NT[c] * (1 - u) + NT[d] * u) * v;
  };
  const fog = (x, y) => n2(x, y) * 0.5 + n2(x * 2.1 + 7, y * 2.1) * 0.26 + n2(x * 4.3, y * 4.3 + 3) * 0.15 + n2(x * 8.9 + 1, y * 8.9) * 0.06 + n2(x * 18, y * 18) * 0.02;
  const cloudImgs = [0, 1, 2].map(k => sprite(512, 176, m => {
    const im = m.createImageData(512, 176), D = im.data, sd = k * 37 + Math.random() * 200;
    const thick = (x, y) => {                          // how much cloud there is at a point, fading to nothing at the edges
      const u = x / 512 * 2 - 1, v = (y / 176 - 0.56) * 2, env = 1 - u * u * 1.05 - (v > 0 ? v * v * 3.4 : v * v * 1.7);
      return env <= 0 ? 0 : Math.max(0, fog(x / 105 + sd, y / 40 + sd) * 1.25 - 0.92 + env * 0.62) * Math.min(1, env * 3);
    };
    for (let y = 0; y < 176; y++) for (let x = 0; x < 512; x++) {
      const d = thick(x, y); if (d <= 0) continue;
      const lit = Math.max(0, Math.min(1, 0.5 + (d - thick(x + 6, y + 14)) * 2.1)), a = 1 - Math.exp(-d * 3.4), q = (y * 512 + x) * 4;
      D[q] = 150 + 105 * lit; D[q + 1] = 92 + 104 * lit; D[q + 2] = 138 + 22 * lit; D[q + 3] = 205 * a;
    }
    m.putImageData(im, 0, 0);
  }));
  function makeCloud(i) {
    const w = (0.3 + Math.random() * 0.3) * Math.max(W, 900), h = w * 0.3;
    return { img: cloudImgs[i % 3], w, h, x: Math.random() * (W + w) - w * 0.6, y: H * (0.04 + Math.random() * 0.32), v: 4 + Math.random() * 8 };
  }

  // landmarks now and then: cottages and lakes on the near hills, windmills and a
  // a viaduct and a town on the far hills. Placed by world position, so they
  // come and go as the scene travels.
  const MARK = { near: 2600, far: 2300 };
  function markAt(kind, c) {
    const r = hash(c * 13.7 + (kind === "near" ? 5 : 77));
    if (kind === "near") return r < 0.22 ? "cottage+lake" : r < 0.42 ? "cottage" : r < 0.6 ? "lake" : null;
    return r < 0.24 ? "windmill" : r < 0.42 ? "viaduct" : r < 0.72 ? "city" : null;
  }
  function clearing(kind, wx) {
    const cell = MARK[kind], c = Math.floor(wx / cell), m = markAt(kind, c);
    if (!m || m === "lake") return false;
    const cx = c * cell + cell * 0.5, half = m === "viaduct" ? cell * 0.16 : m === "city" ? cell * 0.24 : m === "windmill" ? 60 : 80;
    return Math.abs(wx - cx) < half;
  }
  function landmarks(L, li, off, n, t) {
    const cell = MARK[L.marks], c0 = Math.floor((off - cell) / cell), c1 = Math.ceil((off + W + cell) / cell);
    for (let c = c0; c <= c1; c++) {
      const m = markAt(L.marks, c);
      if (!m) continue;
      const wx = c * cell + cell * 0.5, x = wx - off;
      if (m.includes("lake")) lake(L, wx + (m === "cottage+lake" ? 260 : 0), off, n, t);
      if (m.includes("cottage")) {
        const h = houses.get(c), s = H * 0.045, gy = L.y(wx);
        if (h && !h.down && t - h.t0 > 5) { h.down = t; explode(x, gy - s * 0.5, 0.6); ach("house"); }
        if (h && h.down) {                                      // rubble, still smouldering for a while
          ctx.fillStyle = "#0e090d"; ctx.beginPath();
          ctx.moveTo(x - s * 0.95, gy + 4); ctx.lineTo(x - s * 0.5, gy - s * 0.3); ctx.lineTo(x - s * 0.1, gy - s * 0.18);
          ctx.lineTo(x + s * 0.25, gy - s * 0.42); ctx.lineTo(x + s * 0.4, gy - s * 0.2); ctx.lineTo(x + s * 0.95, gy + 4); ctx.closePath(); ctx.fill();
          if (t - h.down < 8 && Math.random() < 0.3) emit("smoke", x + (Math.random() - 0.5) * s, gy - s * 0.3, 1, { dir: -Math.PI / 2, spread: 0.4, speed: 25, life: 3, g: -6, size: 4, col: "#3a2d35" });
          if (t - h.down < 4 && Math.random() < 0.3) emit("fire", x + (Math.random() - 0.5) * s, gy - s * 0.2, 1, { dir: -Math.PI / 2, spread: 0.5, speed: 25, life: 0.6, g: -40, size: 4 });
        } else {
          cottage(x, gy, s, h ? "#120a10" : L.color, h ? -1 : n, c);
          if (h && Math.random() < 0.85) emit("fire", x + (Math.random() - 0.5) * s * 1.4, gy - s * (0.6 + Math.random() * 0.8), 1, { dir: -Math.PI / 2, spread: 0.5, speed: 45, life: 0.8, g: -60, size: 5 });
          if (h && Math.random() < 0.2) emit("smoke", x, gy - s * 1.4, 1, { dir: -Math.PI / 2, spread: 0.3, speed: 40, life: 3.5, g: -8, size: 5, col: "#2b2026" });
        }
      }
      if (m === "windmill") {
        const mill = mills.get(c) || { a: hash(c) * 6, boost: 0 };
        mill.a += frameDt / 1000 * (0.9 + mill.boost); mill.boost *= Math.exp(-frameDt / 1000 * 0.5);
        mills.set(c, mill);
        windmill(x, L.y(wx), H * 0.07, L.color, mill.a, mill.broken);
        if (mill.broken && Math.random() < 0.15) emit("smoke", x, L.y(wx) - H * 0.07, 1, { dir: -Math.PI / 2, spread: 0.3, speed: 30, life: 3, g: -6, size: 4, col: "#2b2026" });
      }
      if (m === "viaduct") viaduct(L, wx, off, n, t, c);
      if (m === "city") city(L, wx, off, n, t, c);
    }
  }
  function lake(L, wx, off, n, t) {
    const w = H * 0.32, x = wx - off, y = L.y(wx) + H * 0.012, h = H * 0.018;
    if (x < -w || x > W + w) return;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, y, w / 2, h, 0, 0, 6.283); ctx.clip();
    // reflect the band of sky just above the horizon
    ctx.globalAlpha = 0.85;
    if (n < 1) ctx.drawImage(sky, 0, (horizon - H * 0.25) * Q, W * Q, H * 0.25 * Q, 0, y + h, W, -H * 0.25);
    if (n > 0) { ctx.globalAlpha = 0.85 * n; ctx.drawImage(nsky, 0, (horizon - H * 0.25) * Q, W * Q, H * 0.25 * Q, 0, y + h, W, -H * 0.25); }
    ctx.globalAlpha = 1;
    // the northern lights and the moon, mirrored in the water
    if (n > 0.05 && auCv.width) {
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = n * 0.7;
      ctx.drawImage(auCv, 0, (horizon - H * 0.5) / 4, auCv.width, H * 0.5 / 4, 0, y + h, W, -H * 0.3);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    }
    if (moonPos && n > 0.05 && Math.abs(moonPos.x - x) < w / 2 + 20) {
      ctx.globalCompositeOperation = "lighter";
      for (let k = 0; k < 6; k++) {                  // a broken column of light, wobbling on the ripples
        const yy = y - h * 0.8 + k * h * 0.32, wob = Math.sin(t * 2.2 + k * 1.9) * 4, ww = (14 - k * 1.6) * (0.7 + 0.3 * Math.sin(t * 3 + k));
        ctx.globalAlpha = n * (0.55 - k * 0.06);
        ctx.fillStyle = "#e8ecff";
        ctx.fillRect(moonPos.x - ww / 2 + wob, yy, ww, Math.max(1, h * 0.14));
      }
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    }
    // shimmer
    ctx.strokeStyle = n < 0.5 ? "rgba(255,225,190,0.45)" : "rgba(210,220,255,0.4)"; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const yy = y - h * 0.6 + k * h * 0.22, sh = Math.sin(t * 1.5 + k * 2.1) * w * 0.08;
      const len = w * (0.12 + hash(k * 3.3 + wx) * 0.2);
      ctx.moveTo(x - len / 2 + sh, yy); ctx.lineTo(x + len / 2 + sh, yy);
    }
    ctx.stroke();
    // ripples where it was clicked
    const tn = performance.now() / 1000;
    ctx.strokeStyle = "rgba(255,240,220,0.8)"; ctx.lineWidth = 1;
    for (const rp of ripples) {
      const rx = rp.wx - off, e = tn - rp.t0;
      if (Math.abs(rx - x) > w) continue;
      for (const lag of [0, 0.35]) {
        const ee = e - lag; if (ee <= 0) continue;
        ctx.globalAlpha = Math.max(0, 1 - ee / 1.8) * 0.8;
        ctx.beginPath(); ctx.ellipse(rx, rp.y, 6 + ee * 70, (6 + ee * 70) * 0.18, 0, 0, 6.283); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // darker rim so it sits in the ground
    ctx.globalAlpha = 0.5; ctx.strokeStyle = L.color; ctx.lineWidth = h * 0.5;
    ctx.beginPath(); ctx.ellipse(x, y, w / 2, h, 0, 0, 6.283); ctx.stroke();
    ctx.restore();
  }
  function cottage(x, y, s, col, n, c) {
    if (x < -s * 3 || x > W + s * 3) return;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.rect(x - s * 0.7, y - s * 0.75, s * 1.4, s * 0.75 + 6);
    ctx.moveTo(x - s * 0.85, y - s * 0.7); ctx.lineTo(x, y - s * 1.35); ctx.lineTo(x + s * 0.85, y - s * 0.7);
    ctx.rect(x + s * 0.35, y - s * 1.3, s * 0.18, s * 0.4);          // chimney
    ctx.fill();
    // lit window, warmer at night
    const off = n < 0, on = off ? 0 : 0.35 + 0.65 * n, wx = x - s * 0.32, wy = y - s * 0.5;
    ctx.fillStyle = off ? "rgba(20,14,30,0.9)" : `rgba(255,205,130,${(0.5 + 0.5 * on).toFixed(2)})`;
    ctx.fillRect(wx - s * 0.13, wy - s * 0.13, s * 0.26, s * 0.24);
    if (hash(c * 2.9) > 0.4) ctx.fillRect(x + s * 0.18, wy - s * 0.13, s * 0.26, s * 0.24);
    ctx.globalAlpha = on;
    ctx.drawImage(winImg, wx - s, wy - s, s * 2, s * 2);
    ctx.globalAlpha = 1;
  }
  function windmill(x, y, s, col, a0, broken) {
    if (x < -s * 2 || x > W + s * 2) return;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.22, y + 4); ctx.lineTo(x - s * 0.12, y - s); ctx.lineTo(x + s * 0.12, y - s); ctx.lineTo(x + s * 0.22, y + 4);
    ctx.closePath(); ctx.fill();
    const hx = x, hy = y - s * 0.98;
    if (broken) return;
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, s * 0.05);
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = a0 + k * Math.PI / 2, ex = hx + Math.cos(a) * s * 0.75, ey = hy + Math.sin(a) * s * 0.75;
      ctx.moveTo(hx, hy); ctx.lineTo(ex, ey);
    }
    ctx.stroke();
    ctx.lineWidth = Math.max(2.5, s * 0.1);                          // sails
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = a0 + k * Math.PI / 2, b = a + 0.18;
      ctx.moveTo(hx + Math.cos(b) * s * 0.3, hy + Math.sin(b) * s * 0.3);
      ctx.lineTo(hx + Math.cos(b) * s * 0.72, hy + Math.sin(b) * s * 0.72);
    }
    ctx.stroke();
  }
  // a small town: blocks of different heights, lit windows after dark, a radio mast
  function cityBlocks(c) {
    const span = MARK.far * 0.44, out = [];
    let x = -span / 2;
    for (let k = 0; x < span / 2; k++) {
      const w = H * (0.018 + hash(c * 31 + k) * 0.022), h = H * (0.025 + hash(c * 17 + k * 3) ** 2 * 0.09);
      out.push({ k, x, w, h, mast: hash(c * 7 + k) > 0.93 });
      x += w + H * 0.002;
    }
    return out;
  }
  function city(L, wx, off, n, t, c) {
    const span = MARK.far * 0.44;
    if (wx + span / 2 - off < -20 || wx - span / 2 - off > W + 20) return;
    const hits = towers.get(c);
    for (const b of cityBlocks(c)) {
      const bx = wx + b.x - off, gy = Math.max(L.y(wx + b.x), L.y(wx + b.x + b.w)) + 4;
      const hit = hits && hits.get(b.k), e = hit ? t - hit : 0;
      const h = hit ? b.h * Math.max(0.18, 1 - Math.min(1, e / 1.4) ** 2 * 0.82) : b.h;
      ctx.fillStyle = hit ? "#120a10" : L.color;
      if (hit && e > 1.4) {                        // rubble heap
        ctx.beginPath(); ctx.moveTo(bx - b.w * 0.15, gy); ctx.lineTo(bx + b.w * 0.3, gy - h); ctx.lineTo(bx + b.w * 0.7, gy - h * 0.7); ctx.lineTo(bx + b.w * 1.15, gy); ctx.closePath(); ctx.fill();
        if (e < 7 && Math.random() < 0.08) emit("smoke", bx + b.w / 2, gy - h, 1, { dir: -Math.PI / 2, spread: 0.3, speed: 25, life: 3, g: -6, size: 5, col: "#2b2026" });
        continue;
      }
      ctx.fillRect(bx, gy - h, b.w, h + 2);
      if (!hit) { ctx.fillStyle = n < 0.5 ? "rgba(255,170,130,0.13)" : "rgba(150,170,255,0.07)"; ctx.globalAlpha = turnK(n); ctx.fillRect(n < 0.5 ? bx + b.w * 0.72 : bx, gy - h, b.w * 0.28, h); ctx.globalAlpha = 1; ctx.fillStyle = L.color; }
      if (hit) { if (Math.random() < 0.5) emit("dust", bx + Math.random() * b.w, gy - h, 1, { speed: 40, life: 1.2, g: -10, size: 4, col: "#4a3a44" }); continue; }
      if (b.mast) {
        ctx.fillRect(bx + b.w / 2 - 0.75, gy - h - H * 0.04, 1.5, H * 0.04);
        if (Math.sin(t * 3 + c) > 0.4) { ctx.fillStyle = "#ff4a4a"; ctx.fillRect(bx + b.w / 2 - 1.5, gy - h - H * 0.042, 3, 3); }
      }
      if (n > 0.15) {                               // windows
        const warm = `rgba(255,210,140,${(0.95 * n).toFixed(2)})`, dim = `rgba(255,170,95,${(0.6 * n).toFixed(2)})`, cool = `rgba(190,220,255,${(0.8 * n).toFixed(2)})`;
        const ww = Math.max(1.5, b.w * 0.12), rows = Math.floor(h / (ww * 3)), cols = Math.max(1, Math.floor(b.w / (ww * 2.5)));
        for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
          const wh = hash(c * 97 + b.k * 13 + i * 7 + j); if (wh > 0.45) continue;
          ctx.fillStyle = wh < 0.07 ? cool : wh < 0.2 ? dim : warm;
          ctx.fillRect(bx + (j + 0.5) * b.w / cols - ww / 2, gy - h + ww * 1.5 + i * ww * 3, ww, ww * 1.3);
        }
      }
    }
  }

  function viaduct(L, wx, off, n, t, c) {
    const span = MARK.far * 0.3, a = wx - span / 2, b = wx + span / 2;
    if (b - off < -20 || a - off > W + 20) return;
    const deck = Math.min(L.y(a), L.y(b)) - H * 0.006, th = H * 0.006;
    const arches = 6, aw = span / arches;
    const gone = bridges.get(c);
    ctx.fillStyle = L.color;
    ctx.beginPath();
    for (let k = 0; k < arches; k++) if (!gone || !gone.has(k)) ctx.rect(a - off + k * aw, deck, aw, th);
    for (let k = 0; k <= arches; k++) {
      const px = a - off + k * aw, ground = L.y(a + k * aw) + 4;
      const broken = gone && gone.has(k) && gone.has(k - 1);
      ctx.rect(px - aw * 0.09, broken ? ground - (ground - deck) * 0.35 : deck, aw * 0.18, broken ? (ground - deck) * 0.35 : ground - deck);
    }
    ctx.fill();
    // arch curves between the piers
    ctx.strokeStyle = L.color; ctx.lineWidth = Math.max(1.5, th * 0.8);
    ctx.beginPath();
    for (let k = 0; k < arches; k++) {
      if (gone && gone.has(k)) continue;
      const x0 = a - off + k * aw + aw * 0.09, x1 = x0 + aw * 0.82;
      ctx.moveTo(x0, deck + th + aw * 0.28); ctx.quadraticCurveTo((x0 + x1) / 2, deck + th - aw * 0.05, x1, deck + th + aw * 0.28);
    }
    ctx.stroke();
  }

  function treeAt(L, li, c) {
    const { cell, size, density } = L.trees;
    const forest = noise(c * 0.08 + li * 50);
    if (hash(c + li * 1000) > density * forest * 1.6) return null;
    const wx = c * cell + hash(c * 3.1 + li) * cell;
    if (L.marks && clearing(L.marks, wx)) return null;
    return { wx, s: H * size * (0.6 + hash(c * 7.7 + li) * 0.7), kind: hash(c * 5.3 + li) };
  }

  /* ---------- click reactions ---------- */
  const treeHit = new Map(), mills = new Map(), lights = new Map();
  const parts = [], waves = [], ripples = [], zips = [], flashes = new Map();
  let flare = 0, frameDt = 16, sunPos = null, moonPos = null, curN = 0, shake = 0;
  const booms = [], strikes = [], fires = [], craters = [], burnList = [];
  const houses = new Map(), poles = new Map(), snapped = new Map(), bridges = new Map(), towers = new Map();
  function explode(x, y, k = 1) {
    shake = Math.max(shake, 0.7 * k);
    if (hooks.blast) hooks.blast(x / W, y / H, Math.min(1, k * 0.8));
    booms.push({ x, y, k, t0: performance.now() / 1000 });
    emit("lava", x, y, Math.round(22 * k), { speed: 260 * k, life: 1.1, g: 420, size: 5 });
    emit("debris", x, y, Math.round(14 * k), { speed: 230 * k, life: 1.6, g: 520, size: 3.5 * k, col: "#140c18" });
    emit("smoke", x, y, Math.round(9 * k), { dir: -Math.PI / 2, spread: 1.4, speed: 45, life: 3, g: -12, size: 9 * k, col: "#2b2026", stagger: 0.4 });
  }
  const eruptions = [];
  const lavaImg = sprite(32, 32, m => {
    const g = m.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,240,180,1)"); g.addColorStop(0.3, "rgba(255,120,40,0.75)"); g.addColorStop(1, "rgba(200,40,20,0)");
    m.fillStyle = g; m.fillRect(0, 0, 32, 32);
  });
  // things that pass through now and then, each one clickable
  const V = { balloon: null, deer: [], lanterns: [], bats: [], next: { balloon: 8, deer: 5, lanterns: 0, bats: 0 } };
  function updateVisitors(t, s, n) {
    const nx = V.next;
    if (sceneT > nx.balloon && !V.balloon) {
      V.balloon = { x: W + 80, y: H * (0.12 + Math.random() * 0.16), vx: -(18 + Math.random() * 14), vy: 0, burn: 0, hue: Math.random() < 0.5 ? 0 : 1, p: Math.random() * 6 };
      nx.balloon = sceneT + 35 + Math.random() * 25;
    }
    if (sceneT > nx.deer) {                       // deer stand on the near hills and scroll past with them
      const off3 = offOf(3), wx = off3 + W + 60 + Math.random() * 200;
      const herd = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < herd; i++) V.deer.push({ wx: wx + i * (30 + Math.random() * 30), run: 0, jump: -1, dir: -1, p: Math.random() * 6, s: H * (0.022 + Math.random() * 0.006) });
      nx.deer = sceneT + 14 + Math.random() * 16;
    }
    if (n > 0.35 && sceneT > nx.lanterns) {       // sky lanterns rise from the fields after dark
      const bx = W * (0.15 + Math.random() * 0.7), k = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < k; i++) {
        const lx = bx + (Math.random() - 0.5) * 160;
        V.lanterns.push({ x: lx, y: layers[4].y(lx + offOf(4)) + 12 + Math.random() * 20, vy: -(18 + Math.random() * 16), p: Math.random() * 6, s: 4 + Math.random() * 3, age: 0 });
      }
      nx.lanterns = sceneT + 9 + Math.random() * 10;
    }
    if (n > 0.5 && sceneT > (nx.ufo || 20) && !V.ufo) {
      V.ufo = { x: -60, y: H * (0.12 + Math.random() * 0.15), vx: 70 + Math.random() * 40, p: Math.random() * 6, zap: 0, flee: 0 };
      nx.ufo = sceneT + 50 + Math.random() * 40;
    }
    if (V.ufo) {
      const u = V.ufo;
      u.x += (u.vx + u.flee * 900) * s; u.y -= u.flee * 300 * s;
      if (u.zap) { u.zap -= s; if (u.zap <= 0) { u.zap = 0; u.flee = 1; } }
      if (u.x > W + 100 || u.y < -80) V.ufo = null;
    }
    if (n > 0.6 && sceneT > nx.bats) {
      const y0 = H * (0.2 + Math.random() * 0.25), k = 4 + Math.floor(Math.random() * 4);
      for (let i = 0; i < k; i++) V.bats.push({ x: -30 - i * 25 - Math.random() * 40, y: y0 + (Math.random() - 0.5) * 60, vx: 110 + Math.random() * 50, vy: 0, p: Math.random() * 6, scared: 0 });
      nx.bats = sceneT + 16 + Math.random() * 14;
    }
    const b = V.balloon;
    if (b) {
      b.burn *= Math.exp(-s * 1.2);
      if (b.popped) { b.vy += 260 * s; b.y += b.vy * s; b.x += b.vx * s * 0.5; if (Math.random() < 0.5) emit("smoke", b.x, b.y + H * 0.06, 1, { speed: 10, life: 2, g: -10, size: 5, col: "#2b2026" }); if (b.y > H) V.balloon = null; }
      else { b.vy += ((b.burn > 0.05 ? -45 : 6) - b.vy) * s * 0.8; b.x += b.vx * s; b.y = Math.max(H * 0.04, b.y + b.vy * s); }
      if (b && b.x < -120) V.balloon = null;
    }
    for (let i = V.deer.length - 1; i >= 0; i--) {
      const d = V.deer[i];
      if (d.run) d.wx += d.dir * d.run * s;
      if (d.jump >= 0) { d.jump += s * 1.6; if (d.jump > 1) d.jump = -1; }
      if (d.wx - offOf(3) < -100 || d.wx - offOf(3) > W + 600) V.deer.splice(i, 1);
    }
    for (let i = V.lanterns.length - 1; i >= 0; i--) {
      const l = V.lanterns[i];
      l.y += l.vy * s; l.x += (wind * 12 + Math.sin(t * 0.7 + l.p) * 6) * s; l.age += s;
      if (l.y < -30) V.lanterns.splice(i, 1);
    }
    for (let i = V.bats.length - 1; i >= 0; i--) {
      const bt = V.bats[i];
      bt.scared *= Math.exp(-s * 1.5);
      bt.x += bt.vx * s * (1 + bt.scared * 1.5);
      bt.y += (Math.sin(t * 5 + bt.p) * 50 + bt.vy) * s; bt.vy *= 0.96;
      if (bt.x > W + 60 || bt.y < -60) V.bats.splice(i, 1);
    }
  }
  function drawBalloon(t, n) {
    const b = V.balloon;
    if (!b) return;
    const x = b.x, y = b.y + Math.sin(t * 0.8 + b.p) * 4, r = H * 0.035;
    if (b.popped) {                                 // just the basket, tumbling
      ctx.save(); ctx.translate(x, y + r * 1.9); ctx.rotate((t - b.popped) * 3);
      ctx.fillStyle = "#2a1c26"; ctx.fillRect(-r * 0.28, -r * 0.2, r * 0.56, r * 0.4); ctx.restore();
      return;
    }
    const lit = 0.55 - n * 0.35;
    const cols = b.hue ? ["#e7a25c", "#b85a4c"] : ["#d6736b", "#7b4f8f"];
    ctx.globalAlpha = 0.95;
    for (let k = 0; k < 4; k++) {                  // striped envelope
      ctx.fillStyle = cols[k % 2];
      ctx.beginPath(); ctx.ellipse(x, y, r * (1 - k * 0.25), r * 1.15, 0, 0, 6.283); ctx.fill();
    }
    ctx.fillStyle = `rgba(10,6,20,${(1 - lit).toFixed(2)})`;   // shade it for dusk and night
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.15, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(30,20,35,0.8)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x - r * 0.55, y + r * 0.95); ctx.lineTo(x - r * 0.25, y + r * 1.7); ctx.moveTo(x + r * 0.55, y + r * 0.95); ctx.lineTo(x + r * 0.25, y + r * 1.7); ctx.stroke();
    ctx.fillStyle = "#2a1c26"; ctx.fillRect(x - r * 0.28, y + r * 1.7, r * 0.56, r * 0.4);
    const fl = 0.25 + b.burn;                      // burner
    ctx.globalAlpha = Math.min(1, fl); const gs = r * (0.6 + b.burn * 1.6);
    ctx.drawImage(lavaImg, x - gs, y + r * 1.45 - gs, gs * 2, gs * 2);
    ctx.globalAlpha = 1;
  }
  function drawDeer(L, off, t) {
    ctx.fillStyle = L.color; ctx.strokeStyle = L.color; ctx.lineCap = "round";
    for (const d of V.deer) {
      const s = d.s, x = d.wx - off;
      if (x < -60 || x > W + 60) continue;
      const gy = L.y(d.wx), hop = d.jump >= 0 ? Math.sin(d.jump * Math.PI) * s * 2.2 : 0, y = gy - s * 0.95 - hop;
      const graze = !d.run && Math.sin(t * 0.6 + d.p) > 0.3, f = d.dir;
      ctx.beginPath(); ctx.ellipse(x, y, s * 0.7, s * 0.3, 0, 0, 6.283); ctx.fill();
      const nx = x + f * s * 0.55, ny = y - s * 0.15, hx = nx + f * s * 0.25, hy = graze ? gy - s * 0.1 : y - s * 0.75;
      ctx.lineWidth = s * 0.18; ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(hx + f * s * 0.1, hy, s * 0.17, s * 0.1, f * 0.4, 0, 6.283); ctx.fill();
      ctx.lineWidth = s * 0.06; ctx.beginPath();   // antlers
      ctx.moveTo(hx, hy - s * 0.05); ctx.lineTo(hx - f * s * 0.1, hy - s * 0.4); ctx.lineTo(hx - f * s * 0.25, hy - s * 0.5);
      ctx.moveTo(hx - f * s * 0.06, hy - s * 0.25); ctx.lineTo(hx + f * s * 0.08, hy - s * 0.42); ctx.stroke();
      ctx.lineWidth = s * 0.09; ctx.beginPath();   // legs, galloping when running
      const g = d.run ? Math.sin(t * 16 + d.p) * s * 0.3 : 0, tuck = hop ? s * 0.25 : 0;
      for (const [lx, ph] of [[-0.45, 1], [-0.3, -1], [0.35, -1], [0.5, 1]]) {
        ctx.moveTo(x + lx * s, y + s * 0.15); ctx.lineTo(x + lx * s + g * ph + (hop ? -f * tuck : 0), y + s * 0.95 - tuck);
      }
      ctx.stroke();
    }
  }
  function drawLanterns(t) {
    for (const l of V.lanterns) {
      const fl = 0.8 + Math.sin(t * 9 + l.p) * 0.1, s = l.s;
      ctx.globalAlpha = fl * Math.min(1, l.y / (H * 0.3), l.age / 1.5);
      ctx.drawImage(winImg, l.x - s * 3, l.y - s * 3, s * 6, s * 6);
      ctx.fillStyle = "rgba(255,190,110,0.95)";
      ctx.beginPath(); ctx.moveTo(l.x - s * 0.6, l.y - s); ctx.lineTo(l.x + s * 0.6, l.y - s); ctx.lineTo(l.x + s * 0.45, l.y + s); ctx.lineTo(l.x - s * 0.45, l.y + s); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawUfo(t) {
    const u = V.ufo;
    if (!u) return;
    const x = u.x, y = u.y + Math.sin(t * 2 + u.p) * 5, r = H * 0.03;
    if (u.zap > 0) {                                // the beam
      const gy = layers[3].y(x + offOf(3));
      ctx.globalAlpha = 0.35 + Math.random() * 0.2; ctx.fillStyle = "rgba(170,255,210,1)";
      ctx.beginPath(); ctx.moveTo(x - r * 0.3, y + r * 0.2); ctx.lineTo(x + r * 0.3, y + r * 0.2); ctx.lineTo(x + r * 1.2, gy); ctx.lineTo(x - r * 1.2, gy); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      if (Math.random() < 0.5) emit("spark", x + (Math.random() - 0.5) * r * 2, gy, 2, { speed: 140, life: 0.6, g: 200, size: 4 });
    }
    ctx.fillStyle = "#1a1726"; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.28, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(170,230,255,0.6)"; ctx.beginPath(); ctx.ellipse(x, y - r * 0.2, r * 0.42, r * 0.35, 0, Math.PI, 0); ctx.fill();
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = Math.sin(t * 8 + k) > 0 ? "#9fffd0" : "#ffd27a";
      ctx.fillRect(x - r * 0.7 + k * r * 0.35 - 1.5, y - 1.5, 3, 3);
    }
  }
  function drawBats(t, n) {
    if (!V.bats.length) return;
    ctx.strokeStyle = `rgba(8,6,16,${(0.6 + 0.3 * n).toFixed(2)})`; ctx.lineWidth = 1.8; ctx.lineCap = "round";
    ctx.beginPath();
    for (const b of V.bats) {
      const f = Math.sin(t * 24 + b.p) * 5;
      ctx.moveTo(b.x - 8, b.y - f); ctx.quadraticCurveTo(b.x - 3, b.y + 2, b.x, b.y); ctx.quadraticCurveTo(b.x + 3, b.y + 2, b.x + 8, b.y - f);
    }
    ctx.stroke();
  }
  function pokeVisitors(x, y, t) {
    if (train && train.boxes && !train.dead) {
      for (const [x0, y0, x1, y1] of train.boxes) {
        if (x > x0 - 6 && x < x1 + 6 && y > y0 - 8 && y < y1 + 6) {
          for (const [a0, b0, a1, b1] of train.boxes) explode((a0 + a1) / 2, (b0 + b1) / 2, 0.55);
          train.dead = true; return true;
        }
      }
    }
    const u = V.ufo;
    if (u && !u.zap && !u.flee && Math.abs(x - u.x) < H * 0.035 && Math.abs(y - u.y) < H * 0.025) {
      u.zap = 1.1; u.vx = 0; ach("ufo");
      const gx = u.x, gy = layers[3].y(gx + offOf(3));
      setTimeout(() => { explode(gx, gy, 1.3); craters.push({ wx: gx + offOf(3), t0: performance.now() / 1000 }); }, 500);
      return true;
    }
    for (let i = V.lanterns.length - 1; i >= 0; i--) {
      const l = V.lanterns[i];
      if (Math.hypot(x - l.x, y - l.y) < l.s * 3) {
        emit("spark", l.x, l.y, 22, { speed: 150, life: 1.1, g: 90, size: 5 });
        V.lanterns.splice(i, 1); ach("lantern"); return true;
      }
    }
    let hitBat = false;
    for (const b of V.bats) if (Math.hypot(x - b.x, y - b.y) < 45) { hitBat = true; break; }
    if (hitBat) { ach("bats"); for (const b of V.bats) { b.scared = 1; b.vy = (b.y < y ? -1 : 1) * 160; } return true; }
    const b = V.balloon;
    if (b) {
      const r = H * 0.035, by = b.y + Math.sin(t * 0.8 + b.p) * 4;
      if (((x - b.x) / r) ** 2 + ((y - by) / (r * 1.15)) ** 2 < 1.3 || (Math.abs(x - b.x) < r * 0.4 && y > by + r && y < by + r * 2.2)) {
        if (b.popped) return true;
        b.popped = t; b.vy = 0; ach("balloon");                     // the envelope bursts, the basket drops
        emit("debris", b.x, by, 26, { speed: 200, life: 1.8, g: 300, size: 4, col: b.hue ? "#e7a25c" : "#d6736b" });
        emit("fire", b.x, by, 18, { speed: 140, life: 0.8, size: 6 });
        booms.push({ x: b.x, y: by, k: 0.6, t0: t });
        return true;
      }
    }
    const off3 = offOf(3);
    for (const d of V.deer) {
      const dx = d.wx - off3, gy = layers[3].y(d.wx);
      if (Math.abs(x - dx) < d.s * 1.2 && y > gy - d.s * 2.2 && y < gy + 4) {
        for (const o of V.deer) { if (Math.abs(o.wx - d.wx) < 200) { o.jump = 0; o.run = 260 + Math.random() * 80; o.dir = x < dx ? 1 : -1; } }
        emit("dust", dx, gy, 8, { speed: 30, life: 1, g: -6, size: 3, col: "#b99aa8" });
        ach("deer");
        return true;
      }
    }
    return false;
  }

  // ordnance: meteors, missiles, bombs and the life bomb
  const shells = [], zones = [];
  const greenImg = sprite(64, 64, m => {
    const g = m.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(235,255,225,1)"); g.addColorStop(0.3, "rgba(120,255,140,0.6)"); g.addColorStop(1, "rgba(60,220,90,0)");
    m.fillStyle = g; m.fillRect(0, 0, 64, 64);
  });
  function useTool(kind, x, y) {
    const t = performance.now() / 1000;
    if (kind === "meteor") { ach("meteor"); strikes.push({ x0: x + H * 0.25, y0: -40, x1: x, y1: y, t0: t, wx: null, R: H * 0.11 }); return; }
    if (kind === "missile") {
      const x0 = x < W / 2 ? W + 30 : -30;
      shells.push({ kind, x0, y0: H + 30, x1: x, y1: y, t0: t, dur: 0.6 + Math.hypot(x - x0, y - H) / 1400 });
      return;
    }
    shells.push({ kind, x, y: -30, vy: 0, y1: y, t0: t });     // bombs fall from the top of the screen
  }
  function updateShells(t, s) {
    for (let i = shells.length - 1; i >= 0; i--) {
      const sh = shells[i];
      if (sh.kind === "missile") {
        const p = Math.min(1, (t - sh.t0) / sh.dur), cx = (sh.x0 + sh.x1) / 2, cy = Math.min(sh.y0, sh.y1) - H * 0.35;
        const x = (1 - p) ** 2 * sh.x0 + 2 * p * (1 - p) * cx + p * p * sh.x1, y = (1 - p) ** 2 * sh.y0 + 2 * p * (1 - p) * cy + p * p * sh.y1;
        const dx = 2 * (1 - p) * (cx - sh.x0) + 2 * p * (sh.x1 - cx), dy = 2 * (1 - p) * (cy - sh.y0) + 2 * p * (sh.y1 - cy), a = Math.atan2(dy, dx);
        emit("smoke", x, y, 1, { speed: 8, life: 1.6, g: -6, size: 4, col: "#c9c0cc" });
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.fillStyle = "#e8e2ea"; ctx.fillRect(-12, -2.5, 16, 5);
        ctx.beginPath(); ctx.moveTo(4, -2.5); ctx.lineTo(9, 0); ctx.lineTo(4, 2.5); ctx.fill();
        ctx.fillStyle = "#5a4f66"; ctx.beginPath(); ctx.moveTo(-12, -2.5); ctx.lineTo(-15, -6); ctx.lineTo(-9, -2.5); ctx.moveTo(-12, 2.5); ctx.lineTo(-15, 6); ctx.lineTo(-9, 2.5); ctx.fill();
        ctx.drawImage(lavaImg, -24, -6, 12, 12);
        ctx.restore();
        if (p >= 1) { explode(sh.x1, sh.y1, 1.2); blast(sh.x1, sh.y1, H * 0.1); shells.splice(i, 1); }
        continue;
      }
      if (sh.kind === "nuke") {                    // slow, heavy and finned, with a whistle of sparks
        sh.vy = Math.min(sh.vy + 420 * s, 520); sh.y += sh.vy * s;
        ctx.save(); ctx.translate(sh.x, sh.y);
        ctx.fillStyle = "#3b3546"; ctx.beginPath(); ctx.ellipse(0, 0, 11, 22, 0, 0, 6.283); ctx.fill();
        ctx.fillStyle = "#ffd84a"; ctx.fillRect(-11, -4, 22, 5);
        ctx.fillStyle = "#2a2433"; ctx.beginPath(); ctx.moveTo(-11, -14); ctx.lineTo(-17, -30); ctx.lineTo(17, -30); ctx.lineTo(11, -14); ctx.fill();
        ctx.restore();
        if (Math.random() < 0.5) emit("spark", sh.x, sh.y - 28, 1, { dir: -Math.PI / 2, spread: 0.5, speed: 60, life: 0.5, size: 3 });
        if (sh.y >= sh.y1 - 16) { nuke(sh.x, sh.y1, t); shells.splice(i, 1); }
        continue;
      }
      sh.vy += 900 * s; sh.y += sh.vy * s;
      const life = sh.kind === "life";
      ctx.fillStyle = life ? "#2f8f45" : "#141018";
      ctx.beginPath(); ctx.arc(sh.x, sh.y, 9, 0, 6.283); ctx.fill();
      ctx.strokeStyle = life ? "#bfffc8" : "#8a7d6a"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sh.x + 5, sh.y - 7); ctx.lineTo(sh.x + 9, sh.y - 13); ctx.stroke();
      ctx.drawImage(life ? greenImg : lavaImg, sh.x + 3, sh.y - 19, 12, 12);
      if (sh.y >= sh.y1) {
        if (life) rewild(sh.x, sh.y1, t);
        else { explode(sh.x, sh.y1, 2); blast(sh.x, sh.y1, H * 0.17); }
        shells.splice(i, 1);
      }
    }
  }
  // everything inside the radius gets wrecked
  function blast(x, y, R) {
    const t = performance.now() / 1000;
    for (const li of [2, 3]) {
      const L = layers[li], off = offOf(li), cell = L.trees.cell;
      for (let c = Math.floor((x - R + off) / cell); c <= Math.ceil((x + R + off) / cell); c++) {
        const T = treeAt(L, li, c); if (!T) continue;
        const tx = T.wx - off, ty = L.y(T.wx) - T.s * 0.7, key = li + ":" + c;
        if (!treeHit.has(key) && Math.hypot(tx - x, ty - y) < R) { treeHit.set(key, { t0: t + Math.random() * 0.3, dir: tx < x ? -1 : 1, wx: T.wx, li }); ach("tree"); }
      }
    }
    const L3 = layers[3], off3 = offOf(3), L2 = layers[2], off2 = offOf(2);
    for (let cc = Math.floor((x - R + off3) / MARK.near) - 1; cc <= Math.floor((x + R + off3) / MARK.near) + 1; cc++) {
      const m = markAt("near", cc); if (!m || !m.includes("cottage")) continue;
      const wx = cc * MARK.near + MARK.near * 0.5, cx = wx - off3;
      if (Math.hypot(cx - x, L3.y(wx) - y) < R && !(houses.get(cc) || {}).down) { houses.set(cc, { t0: t, down: t }); ach("house"); }
    }
    for (let cc = Math.floor((x - R + off2) / MARK.far) - 1; cc <= Math.floor((x + R + off2) / MARK.far) + 1; cc++) {
      const m = markAt("far", cc); if (!m) continue;
      const wx = cc * MARK.far + MARK.far * 0.5, cx = wx - off2;
      if (m === "city") {
        const hits = towers.get(cc) || new Map();
        for (const b of cityBlocks(cc)) { const bx = cx + b.x + b.w / 2, gy = L2.y(wx + b.x) - b.h / 2; if (!hits.has(b.k) && Math.hypot(bx - x, gy - y) < R) { hits.set(b.k, t + Math.random() * 0.4); ach("building"); } }
        towers.set(cc, hits);
      }
      if (m === "windmill" && Math.hypot(cx - x, L2.y(wx) - H * 0.05 - y) < R) { const mill = mills.get(cc) || { a: 0, boost: 0 }; if (!mill.broken) { mill.broken = true; ach("mill"); } mills.set(cc, mill); }
      if (m === "viaduct") {
        const span = MARK.far * 0.3, a = wx - span / 2;
        for (let k = 0; k < 6; k++) { const ax = a + (k + 0.5) * span / 6 - off2; if (Math.hypot(ax - x, L2.y(wx) - y) < R) { const g = bridges.get(cc) || new Set(); g.add(k); bridges.set(cc, g); ach("bridge"); } }
      }
    }
    const L4 = layers[4], off4 = offOf(4);
    for (let cc = Math.floor((x - R + off4) / 620); cc <= Math.ceil((x + R + off4) / 620); cc++) {
      const px = cc * 620 - off4, base = L4.y(cc * 620);
      if (Math.abs(px - x) < R && y > base - H * 0.25 - R && !poles.has(cc)) { poles.set(cc, { t0: t, dir: px < x ? -1 : 1 }); ach("power"); }
    }
    if (y >= L4.y(x + off4) - R * 0.5) fires.push({ wx: x + off4, t0: t });
    const b = V.balloon; if (b && !b.popped && Math.hypot(b.x - x, b.y - y) < R * 1.2) { b.popped = t; ach("balloon"); }
    for (const d of V.deer) { const dx = d.wx - off3; if (Math.abs(dx - x) < R * 2) { d.jump = 0; d.run = 300; d.dir = dx < x ? -1 : 1; } }
  }
  // the big one: a white-out, a shockwave across the whole screen, a huge blast and a mushroom cloud
  const nukes = [];
  const puffSprite = c => sprite(64, 64, m => {
    const g = m.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${c},0.9)`); g.addColorStop(0.45, `rgba(${c},0.55)`); g.addColorStop(0.8, `rgba(${c},0.12)`); g.addColorStop(1, `rgba(${c},0)`);
    m.fillStyle = g; m.fillRect(0, 0, 64, 64);
  });
  const puffCache = {};
  const smokeDark = puffSprite("78,62,70"), smokeLight = puffSprite("128,108,114"), fireImg = puffSprite("255,160,80");
  function nuke(x, y, t) {
    ach("nuke");
    // the cloud is built from soft puffs: a rolling cap, a column and a skirt that spreads along the ground
    const R = Math.random, puffs = [];
    for (let j = 0; j < 46; j++) puffs.push({ part: "cap", a: R() * 6.283, d: 0.25 + R() * 0.75, r: 0.32 + R() * 0.3, ph: R() * 6.3, v: R() });
    for (let j = 0; j < 26; j++) puffs.push({ part: "stem", h: j / 25, j: (R() - 0.5) * 2, r: 0.5 + R() * 0.35, ph: R() * 6.3, v: R() });
    for (let j = 0; j < 22; j++) puffs.push({ part: "skirt", side: j % 2 ? 1 : -1, d: R(), r: 0.5 + R() * 0.5, ph: R() * 6.3, v: R() });
    puffs.sort((p, q) => (p.part === "cap" ? 2 + Math.sin(p.a) : p.part === "stem" ? 1 : 0) - (q.part === "cap" ? 2 + Math.sin(q.a) : q.part === "stem" ? 1 : 0));
    nukes.push({ wx: x + offOf(2), x, y, t0: t, puffs });
    shake = 3; flare = 1;
    explode(x, y, 4);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283, d = H * (0.12 + Math.random() * 0.25); setTimeout(() => explode(x + Math.cos(a) * d * 1.6, y + Math.sin(a) * d * 0.4, 1.2), 150 + k * 90); }
    blast(x, y, H * 0.6);
    const off4 = offOf(4);
    waves.push({ x4: x + off4, xf: x + cam * 13, t0: t });
    for (let k = -4; k <= 4; k++) fires.push({ wx: x + off4 + k * W * 0.12, t0: t + Math.abs(k) * 0.08 });
    for (const li of [0, 1]) {                    // mountains in reach blow their tops
      const L = layers[li], off = offOf(li);
      for (let dx = -H * 0.7; dx <= H * 0.7; dx += H * 0.35) eruptions.push({ li, wx: x + dx + off, t0: t, k: 1 });
    }
    for (const b of V.bats) { b.scared = 1; b.vy = -200; }
    const u = V.ufo; if (u) { u.zap = 1.1; u.vx = (u.x < x ? -1 : 1) * 600; }
  }
  function drawNukes(t) {
    for (let i = nukes.length - 1; i >= 0; i--) {
      const k = nukes[i], e = t - k.t0, x = k.wx - offOf(2), y = k.y;
      if (e > 14) { nukes.splice(i, 1); continue; }
      if (e < 0.9) {                              // white-out
        ctx.fillStyle = `rgba(255,250,235,${(1 - e / 0.9).toFixed(3)})`; ctx.fillRect(0, 0, W, H);
      }
      if (e < 1.6) {                              // shockwave
        const r = (e / 1.6) * Math.max(W, H) * 1.2;
        ctx.strokeStyle = `rgba(255,240,210,${(0.8 * (1 - e / 1.6)).toFixed(3)})`; ctx.lineWidth = 6 + e * 10;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.45, 0, 0, 6.283); ctx.stroke();
      }
      const rise = Math.min(1, e / 4), ease = 1 - Math.pow(1 - rise, 3), fade = e < 8 ? 1 : Math.max(0, 1 - (e - 8) / 6);
      const top = y - H * 0.5 * ease, capR = H * (0.05 + 0.11 * ease) * (1 + Math.max(0, e - 4) * 0.025), heat = Math.max(0, 1 - e / 5);
      const base = Math.max(0, 1 - e / 2.5);       // the fireball at the base fades first
      if (base > 0) { const fs = H * 0.22 * (0.6 + e * 0.4); ctx.globalAlpha = base; ctx.drawImage(glowImg, x - fs, y - fs * 0.8, fs * 2, fs * 2); }
      for (const p of k.puffs) {
        let px, py, pr, lift;                     // lift: 0 at the bottom of the cloud, 1 at the top (lit from below)
        if (p.part === "cap") {                   // a torus rolling outwards and over
          const a = p.a + e * 0.35, rx = capR * p.d, ry = capR * 0.42 * p.d;
          px = x + Math.cos(a) * rx; py = top + Math.sin(a) * ry * 0.6 - Math.cos(a * 2 + p.ph) * capR * 0.12 * p.d;
          pr = capR * p.r * (0.8 + ease * 0.4); lift = 0.6 - Math.sin(a) * 0.3;
        } else if (p.part === "stem") {
          const hh = p.h * ease, wob = Math.sin(e * 1.3 + p.ph) * capR * 0.06;
          py = y - (y - top) * hh; px = x + p.j * capR * (0.12 + (1 - hh) * 0.18) + wob;
          pr = capR * p.r * (0.28 + (1 - hh) * 0.25); lift = hh * 0.5;
        } else {                                  // base surge along the ground
          const spread = Math.min(1, e / 3) * H * 0.45 * (0.3 + p.d * 0.7);
          px = x + p.side * spread; py = y - capR * 0.08 * (1 - p.d) + Math.sin(p.ph + e) * 3;
          pr = H * 0.05 * p.r * (0.6 + Math.min(1, e / 3)); lift = 0;
        }
        const wisp = 0.75 + Math.sin(e * 0.8 + p.ph) * 0.1;
        ctx.globalAlpha = fade * wisp * (p.part === "skirt" ? 0.6 * Math.max(0, 1 - e / 10) : 0.85);
        ctx.drawImage(p.v < 0.5 ? smokeDark : smokeLight, px - pr, py - pr, pr * 2, pr * 2);
        const glow = heat * (1 - lift) * (p.part === "skirt" ? 0.5 : 0.9);   // underlit by the fire
        if (glow > 0.02) { ctx.globalAlpha = fade * glow; ctx.drawImage(fireImg, px - pr, py - pr, pr * 2, pr * 2); }
      }
      ctx.globalAlpha = 1;
      if (e > 2 && e < 12 && Math.random() < 0.3) emit("dust", Math.random() * W, -10, 1, { dir: Math.PI / 2, spread: 0.3, speed: 30, life: 6, g: 8, size: 2.5, col: "#6a5a62" });   // ash
    }
  }

  // the life bomb: puts back whatever was wrecked nearby and leaves a vivid patch full of life
  // Life flows along the ground it lands on: easily downhill and along valleys,
  // slowly uphill, so the patch takes the shape of the land.
  function spreadOf(li, wx0) {
    const L = layers[li], step = 6, budget = H * 0.3, out = [];
    for (const dir of [-1, 1]) {
      let cost = 0, d = 0, y0 = L.y(wx0);
      while (d < H * 0.75) {
        const y1 = L.y(wx0 + dir * (d + step)), rise = y0 - y1;     // screen y grows downwards
        cost += rise > 0 ? step + rise * 5 : Math.max(1.2, step + rise * 1.6);
        if (cost > budget) break;
        d += step; y0 = y1;
      }
      out.push(Math.max(d, H * 0.05));
    }
    return out;                                                    // [left, right]
  }
  function rewild(x, y, t) {
    let li = 4;                                                    // the slope it landed on
    for (let k = 4; k >= 0; k--) if (y >= layers[k].y(x + offOf(k)) - 4) { li = k; break; }
    const offL = offOf(li), wx0 = x + offL, gy = layers[li].y(wx0);
    const [dl, dr] = spreadOf(li, wx0), band = H * 0.11;
    const R = Math.max(dl, dr);
    booms.push({ x, y: gy, k: 1.2, t0: t, green: true });
    emit("leaf", x, gy, 40, { speed: 220, life: 2.2, g: 60, size: 3, col: "#6fe27f" });
    const inR = (sx, sy) => sx > x - dl && sx < x + dr && sy > layers[li].y(sx + offL) - band;
    for (const [k, st] of treeHit) { const L = layers[st.li]; if (inR(st.wx - offOf(st.li), L.y(st.wx))) treeHit.delete(k); }
    const off3 = offOf(3), off2 = offOf(2), off4 = offOf(4);
    for (const k of [...houses.keys()]) { const wx = k * MARK.near + MARK.near * 0.5; if (inR(wx - off3, layers[3].y(wx))) houses.delete(k); }
    for (const [k, m] of mills) { const wx = k * MARK.far + MARK.far * 0.5; if (inR(wx - off2, layers[2].y(wx))) { m.broken = false; m.boost = 0; } }
    for (const k of [...bridges.keys()]) { const wx = k * MARK.far + MARK.far * 0.5; if (inR(wx - off2, layers[2].y(wx))) bridges.delete(k); }
    for (const [k, hits] of towers) { const wx = k * MARK.far + MARK.far * 0.5; if (Math.abs(wx - off2 - x) < R + MARK.far * 0.22) for (const b of cityBlocks(k)) if (inR(wx + b.x - off2, layers[2].y(wx))) hits.delete(b.k); }
    for (const m of [poles, snapped]) for (const k of [...m.keys()]) { const px = k * 620 - off4; if (px > x - dl - 310 && px < x + dr + 310 && li >= 3) m.delete(k); }
    for (let i = craters.length - 1; i >= 0; i--) if (inR(craters[i].wx - off3, layers[3].y(craters[i].wx))) craters.splice(i, 1);
    for (let i = fires.length - 1; i >= 0; i--) { const fx = fires[i].wx - off4; if (fx > x - dl && fx < x + dr) fires.splice(i, 1); }
    for (let i = eruptions.length - 1; i >= 0; i--) if (inR(eruptions[i].wx - offOf(eruptions[i].li), layers[eruptions[i].li].y(eruptions[i].wx))) eruptions.splice(i, 1);
    zones.push({ li, wx: wx0, dl, dr, band, t0: t, bugs: Array.from({ length: 7 }, () => ({ p: Math.random() * 6.3, q: Math.random() * 6.3, col: ["#ff7ab8", "#ffd84a", "#ffffff", "#9fd0ff", "#c792ff"][Math.floor(Math.random() * 5)] })) });
    if (zones.length > 3) zones.shift();
    ach("life");
  }
  const VCOL = ["#8fb8e6", "#7cc79a", "#58b866", "#46a553", "#338f40"], TCOL = [null, null, "#2f8a40", "#277a36", "#1f662b"];
  const FLOW = ["#ff5d8f", "#ffd23f", "#ffffff", "#b47bff", "#ff8a3d"];
  // drawn straight after the slope it landed on, so it scrolls with that slope
  // and anything nearer still passes in front of it
  function drawZones(t, li) {
    for (let zi = zones.length - 1; zi >= 0; zi--) {
      const z = zones[zi];
      if (z.li !== li) continue;
      const L = layers[li], off = offOf(li), sx = z.wx - off, e = t - z.t0;
      if (sx + z.dr < -60) { zones.splice(zi, 1); continue; }
      if (sx - z.dl > W + 60) continue;
      const g = 1 - Math.pow(1 - Math.min(1, e / 1.6), 3), gl = z.dl * g, gr = z.dr * g, gy = L.y(z.wx);
      const edge = [];
      for (let x = sx - gl; x <= sx + gr + 4; x += 4) {
        const xx = Math.min(x, sx + gr), u = xx < sx ? (sx - xx) / gl : (xx - sx) / gr, tap = Math.sqrt(Math.max(0, 1 - u * u));
        edge.push([xx, L.y(xx + off), tap * (1 + Math.sin((xx + off) * 0.05 + z.t0) * 0.12)]);
      }
      const depth = H * 0.16 + Math.max(0, H - gy) * 0.05;
      ctx.save();
      ctx.beginPath();
      edge.forEach(([x, y, k], i) => i ? ctx.lineTo(x, y - z.band * k) : ctx.moveTo(x, y - z.band * k));
      for (let i = edge.length - 1; i >= 0; i--) { const [x, y, k] = edge[i]; ctx.lineTo(x, y + depth * k); }
      ctx.closePath(); ctx.clip();
      const x0 = sx - gl - 10, x1 = sx + gr + 10;
      ctx.beginPath(); ctx.moveTo(x0, H);
      for (let x = Math.floor(x0 / 6) * 6; x <= x1 + 6; x += 6) ctx.lineTo(x, L.y(x + off));
      ctx.lineTo(x1 + 6, H); ctx.closePath();
      const green = rgb(VCOL[li]).map((v, i) => Math.round(v * (0.86 - 0.3 * curN) + (i === 2 ? 14 * curN : 0))), gg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, a] of [[0, 1], [0.45, 0.9], [0.75, 0.42], [1, 0]]) gg.addColorStop(at, `rgba(${green},${a})`);
      ctx.save(); ctx.translate(sx + (gr - gl) / 2, gy); ctx.scale(Math.max(1, (gl + gr) / 2), depth); ctx.fillStyle = gg; ctx.fill(); ctx.restore();      // lush in the middle, thinning out into the field
      if (L.trees) {
        const cell = L.trees.cell;
        ctx.fillStyle = TCOL[li]; ctx.beginPath();
        for (let c = Math.floor((x0 - 60 + off) / cell); c <= Math.ceil((x1 + 60 + off) / cell); c++) {
          const T = treeAt(L, li, c); if (T) tree(T.wx - off, L.y(T.wx), T.s, T.kind);
        }
        ctx.fill();
      }
      for (let wx = Math.floor((x0 + off) / 11) * 11; wx < x1 + off; wx += 11) {   // flowers in the grass
        const h = hash(wx * 0.37 + li); if (h > 0.4) continue;
        const fx = wx - off, fy = L.y(wx) + 3 + hash(wx * 1.3) * (li === 4 ? 30 : li === 3 ? 14 : 8);
        ctx.fillStyle = FLOW[Math.floor(h * 12.5) % FLOW.length];
        ctx.beginPath(); ctx.arc(fx, fy, li === 4 ? 2.6 : li === 3 ? 1.8 : 1.3, 0, 6.283); ctx.fill();
      }
      for (const b of z.bugs) {                     // butterflies
        const bx = sx - gl * 0.8 + (Math.cos(t * 0.55 + b.p) * 0.5 + 0.5) * (gl + gr) * 0.8, by = L.y(bx + off) - z.band * 0.5 + Math.sin(t * 0.9 + b.q) * z.band * 0.4, f = Math.abs(Math.sin(t * 14 + b.p)) * 5 + 1;
        ctx.fillStyle = b.col;
        ctx.beginPath(); ctx.ellipse(bx - 3, by, f, 4, -0.4, 0, 6.283); ctx.ellipse(bx + 3, by, f, 4, 0.4, 0, 6.283); ctx.fill();
      }
      ctx.restore();
      if (Math.random() < 0.08) { const lx = sx - gl + Math.random() * (gl + gr); emit("leaf", lx, L.y(lx + off) - Math.random() * z.band, 1, { speed: 20, life: 2, g: 20, size: 2.5, col: "#8cf09a" }); }
    }
  }

  // crater glow and lava running down both slopes
  function drawEruptions(L, li, off, t) {
    for (const e of eruptions) {
      if (e.li !== li) continue;
      const age = t - e.t0, x = e.wx - off, y = L.y(e.wx), fade = Math.max(0, 1 - age / 7);
      if (fade <= 0 || x < -300 || x > W + 300) continue;
      const gs = H * 0.08 * (1 + Math.sin(t * 9) * 0.08);
      ctx.globalAlpha = fade; ctx.drawImage(lavaImg, x - gs, y - gs, gs * 2, gs * 2);
      const len = Math.min(age * 55, H * 0.25);
      ctx.strokeStyle = `rgba(255,${Math.round(110 + 60 * fade)},40,${(0.9 * fade).toFixed(2)})`; ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(x, y + 1);
        for (let d = 5; d <= len; d += 5) { const wx = e.wx + side * d * 0.7; ctx.lineTo(wx - off + Math.sin(d * 0.2 + side) * 2, L.y(wx) + 2); }
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (age < 2.6 && parts.length < 420) {                       // keeps spitting for a moment
        if (Math.random() < 0.6) emit("lava", x, y, 1, { dir: -Math.PI / 2, spread: 0.8, speed: 260, life: 1.6, g: 300, size: 5 });
        if (Math.random() < 0.25) emit("smoke", x, y, 1, { dir: -Math.PI / 2, spread: 0.4, speed: 55, life: 4, g: -8, size: 8, col: "#2a1d27" });
      }
    }
  }
  // a clicked tree catches fire, shudders, topples and burns away
  function treeAngle(st, t) {
    const e = t - st.t0;
    if (e < 1.1) return Math.sin(e * 30) * 0.05 * st.dir;
    const p = Math.min(1, (e - 1.1) / 0.8);
    return st.dir * 1.5 * p * p;
  }
  function emit(kind, x, y, n, o = {}) {
    for (let i = 0; i < n && parts.length < 450; i++) {
      const a = (o.dir ?? -Math.PI / 2) + (Math.random() - 0.5) * (o.spread ?? 6.283);
      const sp = (o.speed ?? 120) * (0.4 + Math.random() * 0.8);
      parts.push({ kind, x: x + (Math.random() - 0.5) * (o.jx || 0), y: y + (Math.random() - 0.5) * (o.jy || 0),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: (o.life ?? 1) * (0.6 + Math.random() * 0.6),
        g: o.g ?? 0, size: (o.size ?? 3) * (0.6 + Math.random() * 0.8), rot: Math.random() * 6.283,
        vr: (Math.random() - 0.5) * 8, col: o.col || "#fff", delay: (o.delay || 0) + (o.stagger || 0) * Math.random() });
    }
  }
  function drawParts(dt) {
    const s = dt / 1000;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if (p.delay > 0) { p.delay -= s; continue; }
      p.life += s;
      if (p.life > p.max) { parts.splice(i, 1); continue; }
      const k = 1 - p.life / p.max;
      if (p.kind === "ring") {
        ctx.globalAlpha = k * 0.5; ctx.strokeStyle = p.col; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size + p.life * 110, (p.size + p.life * 110) * 0.35, 0, 0, 6.283); ctx.stroke();
        continue;
      }
      p.vy += p.g * s; p.x += p.vx * s; p.y += p.vy * s; p.rot += p.vr * s;
      if (p.kind === "leaf") { p.vx += (wind * 40 - p.vx) * s * 1.5; if (p.vy > 55) p.vy = 55; }
      if (p.kind === "fire") {
        ctx.globalAlpha = Math.min(1, k * 1.5) * (0.75 + Math.random() * 0.25);
        const r = p.size * (0.5 + k * 0.8);
        ctx.drawImage(lavaImg, p.x - r, p.y - r, r * 2, r * 2);
      } else if (p.kind === "debris") {
        ctx.globalAlpha = Math.min(1, k * 2); ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size, p.size * 0.6, p.rot, 0, 6.283); ctx.fill();
      } else if (p.kind === "lava") {
        ctx.globalAlpha = Math.min(1, k * 1.6);
        const r = p.size * (0.7 + k * 0.6);
        ctx.drawImage(lavaImg, p.x - r, p.y - r, r * 2, r * 2);
      } else if (p.kind === "spark" || p.kind === "ember") {
        ctx.globalAlpha = Math.min(1, k * 1.4);
        const r = p.size * (0.6 + k);
        ctx.drawImage(fly, p.x - r, p.y - r, r * 2, r * 2);
        if (p.kind === "spark") { ctx.fillStyle = "#fff6d8"; ctx.fillRect(p.x - 0.8, p.y - 0.8, 1.6, 1.6); }
      } else if (p.kind === "leaf") {
        ctx.globalAlpha = Math.min(1, k * 2); ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size, p.size * 0.45, p.rot, 0, 6.283); ctx.fill();
      } else if (p.kind === "drop") {
        ctx.globalAlpha = k * 0.7; ctx.strokeStyle = "rgba(205,220,255,1)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
      } else if (p.kind === "meteor") {
        ctx.globalAlpha = k; ctx.strokeStyle = "rgba(255,250,235,1)"; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.14, p.y - p.vy * 0.14); ctx.stroke();
        ctx.drawImage(fly, p.x - 6, p.y - 6, 12, 12);
      } else if (p.kind === "smoke") {            // soft puffs that swell and thin out
        const img = puffCache[p.col] || (puffCache[p.col] = puffSprite(rgb(p.col).join(",")));
        ctx.globalAlpha = k * 0.5 * Math.min(1, p.life * 4);
        const r = p.size * (1.5 + (1 - k) * 3);
        ctx.drawImage(img, p.x - r, p.y - r, r * 2, r * 2);
      } else {                                   // dust
        ctx.globalAlpha = k * 0.4; ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + (1 - k) * 2.2), 0, 6.283); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  const offOf = li => cam * layers[li].speed * 10 + parX * layers[li].speed * 70;
  const leafCol = () => curN < 0.5 ? "#c98a6a" : "#7f86b8";
  function wave(d, e) {                        // a ring of wind running out through the grass
    if (e > 2.5) return 0;
    const r = e * 380, k = Math.exp(-((Math.abs(d) - r) ** 2) / 3200) * Math.exp(-e * 1.2);
    return Math.sign(d) * k;
  }

  function poke(x, y) {
    const t = performance.now() / 1000;
    if (pokeVisitors(x, y, t)) return;
    // fireflies
    for (const f of flies) {
      if (f.sx !== undefined && Math.hypot(f.sx - x, f.sy - y) < 24) {
        f.flash = 1;
        emit("spark", f.sx, f.sy, 14, { speed: 110, life: 0.8, g: 60, size: 5 });
        return;
      }
    }
    // wires and poles on the near field
    const L4 = layers[4], off4 = offOf(4), gap = 620;
    const c = Math.floor((x + off4) / gap);
    for (const cc of [c, c + 1]) {
      const px = cc * gap - off4, base = L4.y(cc * gap) + 4, top = base - H * 0.2;
      if (Math.abs(x - px) < 16 && y > top - 6 && y < base) {
        emit("spark", px, top + 8, 40, { speed: 260, life: 1, g: 420, size: 5 });
        if (!poles.has(cc)) { poles.set(cc, { t0: t, dir: x < px ? 1 : -1 }); shake = Math.max(shake, 0.4); ach("power"); }
        return;
      }
    }
    {
      const ax = c * gap - off4, bx = ax + gap, ay = L4.y(c * gap) + 4 - H * 0.2 + 8, by = L4.y((c + 1) * gap) + 4 - H * 0.2 + 8;
      for (const d of [-12, 12]) {
        const u = (x - ax - d) / (bx - ax);
        if (u < 0 || u > 1) continue;
        const wy = (1 - u) ** 2 * ay + 2 * u * (1 - u) * (ay + H * 0.045) + u * u * by;
        if (Math.abs(y - wy) < 12) {
          emit("spark", x, wy, 30, { speed: 200, life: 0.9, g: 420, size: 4.5 });
          flashes.set(c, t);
          zips.push({ c, d, u, dir: 1 }, { c, d, u, dir: -1 });
          if (!snapped.has(c)) ach("power");
          snapped.set(c, { t0: t, u });                // the line snaps where it was clicked
          return;
        }
      }
    }
    // the near field: a gust through the grass, fireflies scatter, embers rise
    if (y >= L4.y(x + off4) - 6) {
      fires.push({ wx: x + off4, t0: t }); ach("grass");
      if (fires.length > 6) fires.shift();
      waves.push({ x4: x + off4, xf: x + cam * 13, t0: t });
      if (waves.length > 5) waves.shift();
      for (const f of flies) {
        if (f.sx === undefined) continue;
        const dx = f.sx - x, dy = f.sy - y, d = Math.hypot(dx, dy);
        if (d < 260) { const k = (260 - d) / 260 * 420 / (d || 1); f.vx += dx * k; f.vy += dy * k; f.flash = Math.max(f.flash || 0, 0.6); }
      }
      emit("fire", x, y, 14, { dir: -Math.PI / 2, spread: 1.2, speed: 60, life: 0.9, g: -50, size: 6, jx: 30 });
      return;
    }
    // near hills: cottages, lakes, trees
    const L3 = layers[3], off3 = offOf(3);
    const hitTree = (L, li, off, wide) => {
      const cell = L.trees.cell, c0 = Math.floor((x + off - 80) / cell), c1 = Math.ceil((x + off + 80) / cell);
      let best = null, bd = 1e9;
      for (let cc = c0; cc <= c1; cc++) {
        const T = treeAt(L, li, cc);
        if (!T) continue;
        const tx = T.wx - off, ty = L.y(T.wx), key = li + ":" + cc, st = treeHit.get(key);
        if (st) continue;
        const inside = Math.abs(x - tx) < T.s * 0.6 + wide && y > ty - T.s * 1.7 - wide && y < ty + 6 + wide;
        const d = Math.abs(x - tx) + Math.abs(y - (ty - T.s * 0.8)) * 0.5;
        if (inside && d < bd) { bd = d; best = { key, tx, ty, T, li }; }
      }
      if (!best) return false;
      const dir = x < best.tx ? 1 : -1;
      treeHit.set(best.key, { t0: t, dir, wx: best.T.wx, li }); ach("tree");
      emit("spark", x, y, 12, { speed: 120, life: 0.6, g: 200, size: 4 });
      return true;
    };
    for (const cc of [Math.floor((x + off3) / MARK.near), Math.floor((x + off3) / MARK.near) - 1, Math.floor((x + off3) / MARK.near) + 1]) {
      const m = markAt("near", cc);
      if (!m) continue;
      const wx = cc * MARK.near + MARK.near * 0.5, cx = wx - off3, cy = L3.y(wx), s = H * 0.045;
      if (m.includes("cottage") && Math.abs(x - cx) < s * 0.95 && y > cy - s * 1.45 && y < cy + 6) {
        const h = houses.get(cc);
        if (!h) houses.set(cc, { t0: t });                     // first click: it catches fire
        else if (!h.down) { h.down = t; explode(cx, cy - s * 0.5, 0.8); ach("house"); }   // again: it collapses
        return;
      }
      if (m.includes("lake")) {
        const lwx = wx + (m === "cottage+lake" ? 260 : 0), lx = lwx - off3, ly = L3.y(lwx) + H * 0.012;
        if (Math.abs(x - lx) < H * 0.16 && Math.abs(y - ly) < H * 0.03) {
          ripples.push({ wx: x + off3, y: ly, t0: t });
          if (ripples.length > 6) ripples.shift();
          emit("drop", x, ly, 8, { dir: -Math.PI / 2, spread: 1.2, speed: 90, life: 0.6, g: 300 });
          return;
        }
      }
    }
    if (hitTree(L3, 3, off3, 0)) return;
    if (y >= L3.y(x + off3)) { if (!hitTree(L3, 3, off3, 40)) emit("dust", x, y, 8, { speed: 30, life: 1.2, g: -6, size: 3, col: "#b99aa8" }); return; }
    // far hills: windmills, the viaduct, trees
    const L2 = layers[2], off2 = offOf(2);
    for (const cc of [Math.floor((x + off2) / MARK.far), Math.floor((x + off2) / MARK.far) - 1, Math.floor((x + off2) / MARK.far) + 1]) {
      const m = markAt("far", cc);
      if (!m) continue;
      const wx = cc * MARK.far + MARK.far * 0.5, cx = wx - off2, gy = L2.y(wx), s = H * 0.07;
      if (m === "windmill" && Math.abs(x - cx) < s * 0.85 && y > gy - s * 1.8 && y < gy + 6) {
        const mill = mills.get(cc) || { a: 0, boost: 0 };
        if (mill.broken) return;
        mill.boost += 9; mills.set(cc, mill);
        emit("spark", cx, gy - s, 6, { speed: 90, life: 0.6, g: 200, size: 3 });
        if (mill.boost > 20) {                         // spun too hard: the sails fly off
          mill.broken = true; ach("mill");
          for (let k = 0; k < 4; k++) emit("debris", cx, gy - s * 0.98, 3, { dir: mill.a + k * Math.PI / 2, spread: 0.4, speed: 260, life: 2.2, g: 380, size: s * 0.12, col: L2.color });
          explode(cx, gy - s, 0.5);
        }
        return;
      }
      if (m === "city") {
        const span = MARK.far * 0.44;
        if (x > cx - span / 2 && x < cx + span / 2) {
          for (const b of cityBlocks(cc)) {
            const bx = cx + b.x, gy2 = Math.max(L2.y(wx + b.x), L2.y(wx + b.x + b.w)) + 4;
            if (x >= bx - 2 && x <= bx + b.w + 2 && y >= gy2 - b.h - 6 && y <= gy2 + 4) {
              const hits = towers.get(cc) || new Map();
              if (!hits.has(b.k)) {
                hits.set(b.k, t); towers.set(cc, hits); ach("building");
                explode(bx + b.w / 2, gy2 - b.h * 0.6, 0.7);
                // neighbours sometimes go down with it
                for (const nb of [b.k - 1, b.k + 1]) if (Math.random() < 0.45 && !hits.has(nb)) setTimeout(() => hits.set(nb, performance.now() / 1000), 350 + Math.random() * 300);
              }
              return;
            }
          }
        }
      }
      if (m === "viaduct") {
        const span = MARK.far * 0.3, a = wx - span / 2 - off2, deck = Math.min(L2.y(wx - span / 2), L2.y(wx + span / 2)) - H * 0.006;
        if (x > a && x < a + span && y > deck - H * 0.03 && y < deck + H * 0.08) {
          const gone = bridges.get(cc) || new Set();
          gone.add(Math.max(0, Math.min(5, Math.floor((x - a) / (span / 6))))); bridges.set(cc, gone); ach("bridge");
          if (train && train.c === cc && train.boxes && train.boxes.length && !train.dead) {
            for (const [a0, b0, a1, b1] of train.boxes) explode((a0 + a1) / 2, (b0 + b1) / 2, 0.55);
            train.dead = true;
          }
          explode(x, deck, 0.9);
          return;
        }
      }
    }
    if (hitTree(L2, 2, off2, 0)) return;
    if (y >= L2.y(x + off2)) { if (!hitTree(L2, 2, off2, 30)) emit("dust", x, y, 8, { speed: 25, life: 1.2, g: -5, size: 3, col: "#b99aa8" }); return; }
    // mountains: an echo ring and a little rockfall
    for (const li of [1, 0]) {
      const L = layers[li], off = offOf(li);
      if (y < L.y(x + off)) continue;
      let px = x, py = L.y(x + off);              // erupt from the nearest summit
      for (let sx = x - 110; sx <= x + 110; sx += 4) { const yy = L.y(sx + off); if (yy < py) { py = yy; px = sx; } }
      eruptions.push({ li, wx: px + off, t0: t, k: li === 0 ? 0.8 : 1 }); ach("volcano");
      if (eruptions.length > 4) eruptions.shift();
      shake = 1;
      emit("lava", px, py, 46, { dir: -Math.PI / 2, spread: 1.1, speed: 340, life: 2, g: 300, size: 6 });
      emit("smoke", px, py, 12, { dir: -Math.PI / 2, spread: 0.5, speed: 60, life: 4, g: -10, size: 8, col: "#2a1d27", stagger: 0.6 });
      return;
    }
    // sky: birds, sun, moon, clouds, otherwise a shooting star
    if (birds && x > birds.x - 20 && x < birds.x + birds.n * 22 + 20 && Math.abs(y - birds.y - 20) < 45) { birds.scared = t; return; }
    if (sunPos && curN < 0.9 && Math.hypot(x - sunPos.x, y - sunPos.y) < sunPos.r * 3) { flare = 1; emit("spark", sunPos.x, sunPos.y, 16, { speed: 160, life: 1, size: 5 }); return; }
    if (moonPos && curN > 0.1 && Math.hypot(x - moonPos.x, y - moonPos.y) < moonPos.r) { flare = 1; emit("ember", moonPos.x, moonPos.y, 14, { speed: 90, life: 1.6, size: 4 }); return; }
    for (const cl of clouds) {
      if (x > cl.x + cl.w * 0.12 && x < cl.x + cl.w * 0.88 && y > cl.y + cl.h * 0.25 && y < cl.y + cl.h * 0.8) {
        cl.push = 160;
        emit("smoke", x, y, 14, { dir: Math.PI, spread: 1.2, speed: 90, life: 1.6, size: 6, col: "#f3d6d6", jy: 20 });
        return;
      }
    }
    // empty sky: call down a meteor that hits the hills
    const tx = x - H * 0.25, L3b = layers[3];
    ach("meteor");
    strikes.push({ x0: x + H * 0.1, y0: y - H * 0.08, x1: tx, y1: L3b.y(tx + offOf(3)), t0: t, wx: tx + offOf(3) });
  }
  function drawStrikes(t) {
    for (let i = strikes.length - 1; i >= 0; i--) {
      const s = strikes[i], p = (t - s.t0) / 0.55;
      if (p >= 1) {
        explode(s.x1, s.y1, 1.4);
        if (s.R) blast(s.x1, s.y1, s.R);
        if (s.wx !== null) { craters.push({ wx: s.wx, t0: t }); if (craters.length > 6) craters.shift(); }
        strikes.splice(i, 1); continue;
      }
      const x = s.x0 + (s.x1 - s.x0) * p, y = s.y0 + (s.y1 - s.y0) * p;
      ctx.strokeStyle = "rgba(255,230,190,0.9)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (s.x1 - s.x0) * 0.25, y - (s.y1 - s.y0) * 0.25); ctx.stroke();
      ctx.drawImage(lavaImg, x - 16, y - 16, 32, 32);
      if (Math.random() < 0.8) emit("fire", x, y, 1, { speed: 20, life: 0.5, size: 5 });
    }
    for (let i = booms.length - 1; i >= 0; i--) {
      const b = booms[i], e = t - b.t0;
      if (e > 0.5) { booms.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - e / 0.5; const r = H * 0.12 * b.k * (0.6 + e * 2);
      ctx.drawImage(b.green ? greenImg : glowImg, b.x - r, b.y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }
  }
  function drawCraters(L, off, t) {
    for (const c of craters) {
      const x = c.wx - off, y = L.y(c.wx), e = t - c.t0;
      if (x < -100 || x > W + 100) continue;
      ctx.fillStyle = "#070407"; ctx.beginPath(); ctx.ellipse(x, y + 3, H * 0.04, H * 0.012, 0, 0, 6.283); ctx.fill();
      if (e < 6) { ctx.globalAlpha = Math.max(0, 1 - e / 6) * 0.8; const g = H * 0.05; ctx.drawImage(lavaImg, x - g, y - g * 0.5, g * 2, g); ctx.globalAlpha = 1; }
      if (e < 5 && Math.random() < 0.25) emit("smoke", x, y, 1, { dir: -Math.PI / 2, spread: 0.4, speed: 30, life: 3, g: -8, size: 6, col: "#2b2026" });
    }
  }
  const calm = () => { parts.length = 0; eruptions.length = 0; zips.length = 0; waves.length = 0; ripples.length = 0; flashes.clear(); flare = 0; shake = 0; strikes.length = 0; booms.length = 0; fires.length = 0; shells.length = 0; nukes.length = 0; };
  // trees as silhouettes. The outline depends only on the tree's own numbers, so it never flickers as it moves
  function tree(x, y, s, kind) {
    const v = kind * 97.3 % 1;
    if (kind < 0.55) {            // conifer: tiers of drooping boughs, wider towards the ground
      const N = s < 26 ? 4 : 6, wide = 0.42 + v * 0.16, tall = 1.5 + v * 0.35, X = [], Y = [];
      for (let i = 1; i <= N; i++) {
        const q = i / N, w = s * wide * (0.16 + q * 0.84), yy = y - s * tall * (1 - q * 0.9);
        X.push(w * (0.9 + 0.2 * ((v * 31 * i) % 1)), w * 0.52); Y.push(yy + s * 0.05, yy - s * 0.015);
      }
      ctx.moveTo(x, y - s * tall);
      for (let i = 0; i < X.length; i++) ctx.lineTo(x + X[i], Y[i]);
      ctx.lineTo(x + s * 0.06, Y[Y.length - 1]); ctx.lineTo(x + s * 0.06, y + 3); ctx.lineTo(x - s * 0.06, y + 3); ctx.lineTo(x - s * 0.06, Y[Y.length - 1]);
      for (let i = X.length - 1; i >= 0; i--) ctx.lineTo(x - X[i] * (0.92 + 0.16 * v), Y[i]);
      ctx.closePath();
    } else {                       // broad tree: a trunk under a crown of overlapping clumps
      for (const [dx, dy, r] of CROWN) {
        const rr = s * r * (0.9 + 0.2 * v), cx = x + s * dx * (v < 0.5 ? 1 : -1), cy = y - s * dy;
        ctx.moveTo(cx + rr, cy); ctx.arc(cx, cy, rr, 0, 6.283);
      }
      ctx.moveTo(x - s * 0.05, y - s * 0.6); ctx.lineTo(x + s * 0.05, y - s * 0.6); ctx.lineTo(x + s * 0.09, y + 3); ctx.lineTo(x - s * 0.09, y + 3); ctx.closePath();
    }
  }
  const CROWN = [[0, 0.78, 0.40], [-0.3, 0.68, 0.26], [0.31, 0.72, 0.27], [0.13, 1.08, 0.29], [-0.17, 1.03, 0.25], [0.43, 0.56, 0.16], [-0.44, 0.56, 0.15]];
  // the side of a tree that faces the light: a few boughs or clumps picked out
  function treeLight(x, y, s, kind, side) {
    const v = kind * 97.3 % 1;
    if (kind < 0.55) {
      const N = s < 26 ? 4 : 6, wide = 0.42 + v * 0.16, tall = 1.5 + v * 0.35;
      for (let i = 1; i <= N; i++) {
        const q = i / N, w = s * wide * (0.16 + q * 0.84), yy = y - s * tall * (1 - q * 0.9), up = s * tall * 0.9 / N;
        ctx.moveTo(x + side * w * 0.10, yy - up * 0.72); ctx.lineTo(x + side * w * 0.86, yy + s * 0.03); ctx.lineTo(x + side * w * 0.34, yy - s * 0.02); ctx.closePath();
      }
    } else for (const [dx, dy, r] of CROWN) {
      const flip = v < 0.5 ? 1 : -1, cx = x + s * dx * flip + side * s * r * 0.24, cy = y - s * dy - s * r * 0.24, rr = s * r * 0.62;
      ctx.moveTo(cx + rr, cy); ctx.arc(cx, cy, rr, 0, 6.283);
    }
  }

  // mountains: every peak has a side in shadow, with a jagged edge running down from the top, and the high ones carry snow
  function facets(L, li, off, n, side) {
    const st = 10, i0 = Math.floor(off / st) - 40, i1 = Math.ceil((off + W) / st) + 40, big = li === 0;
    const ys = []; for (let i = i0; i <= i1; i++) ys.push(L.y(i * st));
    const dark = new Path2D(), snow = new Path2D();
    for (let k = 3; k < ys.length - 3; k++) {
      if (!(ys[k] <= ys[k - 1] && ys[k] < ys[k + 1] && ys[k] < ys[k - 3] - 1 && ys[k] < ys[k + 3] - 1)) continue;
      const id = i0 + k, px = id * st - off, py = ys[k], dir = -side;
      let e = k; while (ys[e + dir] !== undefined && ys[e + dir] > ys[e] - 0.4 && Math.abs(e - k) < 34) e += dir;    // down to the next dip
      if (Math.abs(e - k) < 6) continue;
      dark.moveTo(px, py + 1);
      for (let q = k; q !== e + dir; q += dir) dark.lineTo((i0 + q) * st - off, ys[q] + 1);
      const ex = (i0 + e) * st - off, drop = Math.max(ys[e] - py, H * 0.03) * 1.7;
      for (let z = 7; z > 0; z--) {                    // the zigzag back up to the peak
        const q = z / 7, sway = (hash(id * 3.1 + z) - 0.5) * 0.5 + (z % 2 ? 0.12 : -0.12);
        dark.lineTo(px + (ex - px) * q * (0.34 + sway * 0.5), py + drop * q);
      }
      dark.closePath();
      const high = (horizon - py) / H;
      if (big && high > 0.115) {
        const cap = Math.min(H * 0.045, (high - 0.10) * H * 0.55), at = x => { const f = (x + off) / st - i0, a = Math.floor(f); return ys[a] + (ys[a + 1] - ys[a]) * (f - a); };
        const wl = cap * 2.3, M = 11;
        snow.moveTo(px, py + 0.5);
        for (let z = 1; z <= M; z++) { const x = px + wl * z / M; snow.lineTo(x, at(x) + 0.5); }
        for (let z = M; z >= -M; z--) { const x = px + wl * z / M, f = 1 - Math.abs(z) / M; snow.lineTo(x, at(x) + 0.5 + cap * f ** 0.8 * (z % 2 ? 0.62 : 1) * (0.45 + 0.75 * hash(id * 1.7 + z))); }
        for (let z = -M; z < 0; z++) { const x = px + wl * z / M; snow.lineTo(x, at(x) + 0.5); }
        snow.closePath();
      }
    }
    if (big) { ctx.fillStyle = `rgba(${Math.round(255 - 59 * n)},${Math.round(214 - 6 * n)},${Math.round(205 + 50 * n)},0.4)`; ctx.fill(snow); }
    const g = ctx.createLinearGradient(0, horizon - H * (big ? 0.24 : 0.13), 0, horizon + H * (big ? 0 : 0.03)), tone = `${Math.round(42 - 32 * n)},${Math.round(18 - 4 * n)},${Math.round(66 - 14 * n)}`;
    g.addColorStop(0, `rgba(${tone},${big ? 0.34 : 0.24})`); g.addColorStop(1, `rgba(${tone},0)`);         // the shadow melts into the haze lower down
    ctx.fillStyle = g; ctx.globalAlpha = turnK(n); ctx.fill(dark); ctx.globalAlpha = 1;
  }
  // ground texture for the nearer hills: soft patches and tufts, laid over the plain colour and moving with the land
  const turf = [2, 3, 4].map(li => sprite(1024, 256, m => {
    for (let i = 0; i < 1500; i++) {
      const y = (i / 1500) ** 1.25 * 256, k = 0.35 + y / 256, x = Math.random() * 1024, w = (5 + Math.random() * 26) * k, up = Math.random() < 0.5;
      m.fillStyle = up ? `rgba(255,205,190,${(0.006 + Math.random() * 0.016).toFixed(3)})` : `rgba(0,0,10,${(0.02 + Math.random() * 0.05).toFixed(3)})`;
      for (const d of [-1024, 0, 1024]) { m.beginPath(); m.ellipse(x + d, y, w * 1.6, w * 0.22 + 0.8, 0, 0, 6.283); m.fill(); }
    }
    m.globalCompositeOperation = "destination-in";
    const g = m.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.08, "#000"); g.addColorStop(1, "#000"); m.fillStyle = g; m.fillRect(0, 0, 1024, 256);
  }));

  const fly = document.createElement("canvas");
  fly.width = fly.height = 32;
  { const f = fly.getContext("2d"), g = f.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,240,185,1)"); g.addColorStop(0.35, "rgba(255,225,150,0.5)"); g.addColorStop(1, "rgba(255,225,150,0)");
    f.fillStyle = g; f.fillRect(0, 0, 32, 32); }

  let cam = 0, last = performance.now(), wind = 0, birds = null, nextBirds = 3000;
  let sceneT = hooks.startAt || 0, train = null, parX = 0, parTX = 0, nextStar = 6;
  const flies = Array.from({ length: 16 }, () => ({ wx: Math.random() * 3000, y: Math.random(), p: Math.random() * 6.28, a: Math.random() * 6.28 }));

  const lit = [];                                     // trees standing in this layer, for the light on them
  let running = false, slow = 0;
  function frame(now) {
    const raw = now - last, dt = Math.min(50, raw); last = now;
    if (running && raw < 200) {
      const busy = parts.length > 120 || nukes.length;    // a big bang is allowed to stutter without blurring everything after it
      if (!busy) slow = slow * 0.97 + (raw > 24 ? 1 : 0) * 0.03;     // share of slow frames lately
      if (slow > 0.6 && Q > 0.7) { ease *= 0.75; slow = 0; buildSky(); }
    }
    const t = now / 1000;
    cam += dt * 0.06;        // travel speed
    if (running) sceneT += dt / 1000;
    parX += (parTX - parX) * Math.min(1, dt / 400);       // eased, so the scene drifts rather than snaps
    // a shooting star now and then after dark
    if (running && sceneT > nextStar) {
      nextStar = sceneT + 5 + Math.random() * 9;
      if (nightAt(sceneT) > 0.5) emit("meteor", W * (0.3 + Math.random() * 0.7), H * (0.04 + Math.random() * 0.2), 1, { dir: 2.6, spread: 0.3, speed: 520, life: 0.8 });
    }
    frameDt = dt; flare *= 0.93;
    shake *= 0.9;
    const shk = shake > 0.02 ? shake * 9 : 0;
    const shx = (Math.random() - 0.5) * shk * Q, shy = (Math.random() - 0.5) * shk * Q;
    const plane = k => ctx.setTransform(Q, 0, 0, Q, shx, shy - lift * k * H * Q);
    plane(SKYLIFT);
    while (eruptions.length && t - eruptions[0].t0 > 7) eruptions.shift();
    if (running) updateVisitors(t, dt / 1000, nightAt(sceneT));
    for (const [k, st] of treeHit) if (st.wx - offOf(st.li) < -400) treeHit.delete(k);
    while (waves.length && t - waves[0].t0 > 2.5) waves.shift();
    { const o4 = offOf(4) / 620; for (const m of [poles, snapped]) for (const k of m.keys()) if (k < o4 - 3) m.delete(k); }
    for (const m of [houses, mills, bridges, towers]) if (m.size > 30) m.clear();
    while (craters.length && t - craters[0].t0 > 60) craters.shift();
    while (ripples.length && t - ripples[0].t0 > 2.2) ripples.shift();
    wind = Math.sin(t * 0.5) * 0.5 + Math.sin(t * 1.3) * 0.2;
    const n = nightAt(sceneT); curN = n;

    mfx = hooks.music ? hooks.music() : mfx;      // how loud the song is, and a kick on the bass

    if (n < 1) ctx.drawImage(sky, 0, 0, W, H);
    if (n > 0) { ctx.globalAlpha = n; ctx.drawImage(nsky, 0, 0, W, H); ctx.globalAlpha = 1; }

    // stars: faint at dusk, bright at night
    ctx.fillStyle = "#fff";
    const starLim = H * (0.32 + 0.18 * n), starK = 0.45 + 0.75 * n;
    for (const s of stars) {
      if (s.y > starLim) continue;
      ctx.globalAlpha = Math.min(1, (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.s + s.p))) * (1 - s.y / starLim) * starK);
      const r = s.r + n * 0.3;
      if (r > 1.45) { const q = r * (2.6 + 1.6 * n); ctx.drawImage(starImg, s.x - q, s.y - q, q * 2, q * 2); }
      else { ctx.fillStyle = s.tint < 0.2 ? "#ffd9b8" : s.tint > 0.75 ? "#c3d2ff" : "#fff"; ctx.fillRect(s.x, s.y, r, r); }
    }
    ctx.globalAlpha = 1;
    drawAurora(t, n);

    // sun sets behind the hills, moon rises
    const sx = W * 0.66, sy = horizon - H * 0.07 + n * H * 0.3;
    const sunR = Math.min(W, H) * 0.035;
    if (n < 0.98) {
      ctx.globalAlpha = 0.45 * (1 - n) + mfx.level * 0.35 + mfx.pulse * 0.25;     // glow breathes with the song
      const gs = sunR * (7 + mfx.level * 4);
      ctx.drawImage(glowImg, sx - gs, sy - gs, gs * 2, gs * 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(255,245,215,0.95)";
      ctx.beginPath(); ctx.arc(sx, sy, sunR, 0, 6.283); ctx.fill();
      if (flare > 0.02 && n < 0.9) { ctx.globalAlpha = flare; const fs = sunR * (6 + 10 * flare); ctx.drawImage(glowImg, sx - fs, sy - fs, fs * 2, fs * 2); ctx.globalAlpha = 1; }
    }
    sunPos = n < 0.98 ? { x: sx, y: sy, r: sunR } : null;
    if (n < 0.9) drawRays(sx, sy, t, n);
    if (n > 0.02) {
      const ms = Math.min(W, H) * (0.26 + mfx.level * 0.03);
      const mx2 = W * 0.26, my2 = H * 0.2 + (1 - n) * H * 0.45;
      ctx.globalAlpha = n;
      ctx.drawImage(moonImg, mx2 - ms / 2, my2 - ms / 2, ms, ms);
      if (flare > 0.02 && n > 0.1) { ctx.globalAlpha = flare * n * 0.8; const fs = ms * (0.4 + flare * 0.5); ctx.drawImage(moonImg, mx2 - fs, my2 - fs, fs * 2, fs * 2); }
      ctx.globalAlpha = 1;
      moonPos = { x: mx2, y: my2, r: ms * 0.2 };
    } else moonPos = null;

    // clouds drift (dim at night)
    ctx.globalAlpha = 0.85 - 0.62 * n;
    for (const c of clouds) {
      c.x -= (c.v + 6 + (c.push || 0)) * dt / 1000;
      if (c.push) c.push *= 0.985;
      if (c.x < -c.w) { c.x = W + Math.random() * 200; c.y = H * (0.04 + Math.random() * 0.32); }
      ctx.drawImage(c.img, c.x, c.y, c.w, c.h);
    }
    ctx.globalAlpha = 1;

    drawBalloon(t, n);
    drawUfo(t);

    // birds now and then
    nextBirds -= dt;
    if (!birds && nextBirds < 0) {
      birds = { x: W + 40, y: H * (0.15 + Math.random() * 0.2), n: 3 + Math.floor(Math.random() * 5) };
      nextBirds = 9000 + Math.random() * 9000;
    }
    if (birds) {
      birds.x -= dt * (birds.scared ? 0.2 : 0.06);
      if (birds.scared) birds.y -= dt * 0.05;
      ctx.strokeStyle = "rgba(30,20,40,0.8)"; ctx.lineWidth = 1.4; ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < birds.n; i++) {
        const bx = birds.x + i * 22 + (i % 2) * 6, by = birds.y + Math.abs(i - birds.n / 2) * 9 + Math.sin(t * 2 + i) * 3;
        const f = Math.sin(t * (birds.scared ? 22 : 9) + i * 1.7) * 4;
        ctx.moveTo(bx - 6, by - f); ctx.quadraticCurveTo(bx - 2, by - 1, bx, by);
        ctx.quadraticCurveTo(bx + 2, by - 1, bx + 6, by - f);
      }
      ctx.stroke();
      if (birds.x < -200) birds = null;
    }

    // landscape layers
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      const off = offOf(li);
      plane(LIFT[li]);
      if (li === 4 && V.lanterns.length) drawLanterns(t);   // they rise from behind the near field
      L.color = mix(L.day, L.night, n);
      ctx.fillStyle = L.color;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W + 4; x += 4) ctx.lineTo(x, L.y(x + off));
      ctx.lineTo(W + 4, H); ctx.closePath();
      { // each hill is a little lighter along the top, where the sky reaches it, and hazy or dark lower down
        const top = horizon + H * [-0.2, -0.1, 0, 0.08, 0.2][li], c = L.day.map((d, k) => d + (L.night[k] - d) * n);
        const f = (k, add) => `rgb(${c.map((v, i) => Math.round(Math.max(0, Math.min(255, v * k + add[i])))).join()})`;
        const air = [34 - 28 * n, 14 - 5 * n, 8 + 14 * n], none = [0, 0, 0], g = ctx.createLinearGradient(0, top, 0, li < 2 ? horizon + H * 0.06 : H);
        if (li < 2) { g.addColorStop(0, f(0.9, none)); g.addColorStop(1, f(1.08, air)); }
        else { g.addColorStop(0, f(1.12, air.map(v => v * 0.25))); g.addColorStop(0.35, f(1, none)); g.addColorStop(1, f(0.65, none)); }
        ctx.fillStyle = g;
      }

      if (L.trees) {
        const { cell, size, density } = L.trees;
        const c0 = Math.floor((off - 60) / cell), c1 = Math.ceil((off + W + 60) / cell);
        for (let c = c0; c <= c1; c++) {
          const T = treeAt(L, li, c);
          if (!T) continue;
          const sx2 = T.wx - off, ty = L.y(T.wx), st = treeHit.get(li + ":" + c);
          if (st) { if (!st.gone) burnList.push({ x: sx2, y: ty, T, st }); continue; }   // drawn on their own, charred
          tree(sx2, ty, T.s, T.kind); lit.push([sx2, ty, T.s, T.kind]);
        }
      }
      ctx.fill();
      const side = (n < 0.5 ? sx : W * 0.26) > W * 0.45 ? 1 : -1;       // which way the light comes from
      if (li < 2) facets(L, li, off, n, side);
      else {
        const im = turf[li - 2], tw = 1024 * (0.7 + li * 0.15), y0 = Math.round(horizon + H * [0, 0, -0.02, 0.06, 0.2][li]);
        for (let x = -(((off % tw) + tw) % tw); x < W; x += tw) ctx.drawImage(im, x, y0 + H * 0.02, tw + 0.5, H - y0);
      }
      if (L.trees) {                    // light on the trees, warm at dusk and faint blue at night
        ctx.fillStyle = n < 0.5 ? `rgba(255,140,150,${(0.10 * (1 - n)).toFixed(3)})` : "rgba(150,170,255,0.05)";
        ctx.globalAlpha = turnK(n); ctx.beginPath();
        for (const q of lit) treeLight(q[0], q[1], q[2], q[3], q[0] < (n < 0.5 ? sx : W * 0.26) ? 1 : -1);
        ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = L.color; lit.length = 0;
      if (burnList.length) {                     // burning trees: black, on fire, then gone
        for (const b of burnList) {
          const e = t - b.st.t0, a = treeAngle(b.st, t), fade = e < 2.6 ? 1 : Math.max(0, 1 - (e - 2.6) / 1.2);
          if (fade <= 0) { b.st.gone = true; continue; }
          ctx.globalAlpha = fade; ctx.fillStyle = "#0c0709";
          ctx.save(); ctx.translate(b.x, b.y + 2); ctx.rotate(a); ctx.translate(-b.x, -b.y - 2);
          ctx.beginPath(); tree(b.x, b.y, b.T.s, b.T.kind); ctx.fill();
          ctx.restore();
          ctx.globalAlpha = 1;
          if (e < 3.2 && Math.random() < 0.7) {
            const h = b.T.s * (0.3 + Math.random() * 1.1), ang = a - Math.PI / 2;
            emit("fire", b.x + Math.cos(ang) * h + (Math.random() - 0.5) * b.T.s * 0.5, b.y + Math.sin(ang) * h, 1, { dir: -Math.PI / 2, spread: 0.6, speed: 40, life: 0.7, g: -50, size: 4 + b.T.s * 0.08 });
          }
          if (e > 1.85 && e < 1.95) emit("dust", b.x + b.st.dir * b.T.s, b.y, 6, { speed: 40, life: 1, g: -8, size: 4, col: "#4a3a44" });
        }
        burnList.length = 0;
        ctx.fillStyle = L.color;
      }
      if (zones.length) { drawZones(t, li); ctx.fillStyle = L.color; }
      if (li < 3) rimLight(L, li, off, n, sx, moonPos);
      if (li === 2 || li === 3) drawMist(L, li, off, t, n);
      if (li < 2 && eruptions.length) drawEruptions(L, li, off, t);
      if (L.marks) landmarks(L, li, off, n, t);
      if (li === 3 && V.deer.length) drawDeer(L, off, t);
      if (li === 3 && craters.length) drawCraters(L, off, t);

      // haze after the mid mountains for depth (pink at dusk, blue mist at night)
      if (L.haze) {
        const hz = ctx.createLinearGradient(0, horizon - H * 0.06, 0, horizon + H * 0.12);
        const hc = n < 0.5 ? "255,150,140" : "120,140,220", ha = 0.28 * (n < 0.5 ? 1 - n * 1.4 : (n - 0.5) * 0.9);
        hz.addColorStop(0, `rgba(${hc},0)`);
        hz.addColorStop(0.5, `rgba(${hc},${Math.max(0, ha).toFixed(3)})`);
        hz.addColorStop(1, `rgba(${hc},0)`);
        ctx.fillStyle = hz; ctx.fillRect(0, horizon - H * 0.06, W, H * 0.18);
      }

      if (L.grass && fires.length) {                // grass fires: spread out both ways, scorch, burn out
        for (const f of fires) {
          const e = t - f.t0, rr = Math.min(e * 70, 260), x = f.wx - off;
          if (e < 0 || e > 9 || x < -400 || x > W + 400) continue;
          ctx.globalAlpha = Math.min(1, e) * Math.max(0, 1 - e / 9) * 0.55; ctx.fillStyle = "#050305";
          ctx.beginPath(); ctx.ellipse(x, L.y(f.wx) + 6, rr + 10, 10, 0, 0, 6.283); ctx.fill();
          ctx.globalAlpha = 1;
          if (e < 6) for (let k = 0; k < 3; k++) {
            const fx = f.wx + (Math.random() < 0.5 ? -1 : 1) * rr * (0.75 + Math.random() * 0.25);
            emit("fire", fx - off, L.y(fx) + 2, 1, { dir: -Math.PI / 2, spread: 0.5, speed: 50, life: 0.8, g: -50, size: 5 + Math.random() * 3 });
          }
          if (e < 7 && Math.random() < 0.15) emit("smoke", x + (Math.random() - 0.5) * rr * 2, L.y(f.wx) - 5, 1, { dir: -Math.PI / 2, spread: 0.4, speed: 30, life: 3.5, g: -8, size: 7, col: "#2b2026" });
        }
        if (t - fires[0].t0 > 10) fires.shift();
      }
      if (L.grass) {
        for (const row of [0, 1]) {                 // a paler row behind, catching the light, then the dark one
        ctx.strokeStyle = row ? L.color : mix(L.day.map((v, i) => v + [62, 34, 40][i]), L.night.map((v, i) => v + [18, 22, 40][i]), n); ctx.lineWidth = row ? 1.4 : 1.1;
        ctx.beginPath();
        const cell = row ? 5 : 6.5, c0 = Math.floor(off / cell), c1 = Math.ceil((off + W) / cell);
        for (let c = c0; c <= c1; c++) {
          const wx = c * cell, x = wx - off, y = L.y(wx) + 1;
          const h = L.grass * (0.4 + hash(c * 1.3 + row * 50) * 1.2) * (row ? 1 : 1.35);
          let g = 0; for (const wv of waves) g += wave(wx - wv.x4, t - wv.t0);
          const sw = (wind + Math.sin(t * 2 + c * 0.3) * 0.3) * h * 0.5 - h * 0.2 + g * h * 0.9;
          ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw * 0.3, y - h * 0.5, x + sw, y - h);
        }
        ctx.stroke();
        }
      }

      // telegraph poles + wires: really sells the sense of moving
      if (L.poles) {
        const gap = 620, c0 = Math.floor((off - gap) / gap), c1 = Math.ceil((off + W + gap) / gap);
        const tops = [];
        ctx.strokeStyle = L.color; ctx.lineWidth = 3;
        ctx.beginPath();
        for (let c = c0; c <= c1; c++) {
          const wx = c * gap, x = wx - off, base = L.y(wx) + 4, top = base - H * 0.2, pb = poles.get(c);
          if (pb) {                                     // snapped pole: topples over
            const a = pb.dir * 1.25 * Math.min(1, ((t - pb.t0) / 0.7) ** 2), len = H * 0.2;
            const ex = x + Math.sin(a) * len, ey = base - Math.cos(a) * len;
            ctx.moveTo(x, base); ctx.lineTo(ex, ey);
            tops.push([ex, ey, c, true]);
            continue;
          }
          ctx.moveTo(x, base); ctx.lineTo(x, top);
          ctx.moveTo(x - 14, top + 8); ctx.lineTo(x + 14, top + 8);
          tops.push([x, top + 8, c]);
        }
        ctx.stroke();
        ctx.lineWidth = 0.9; ctx.strokeStyle = "rgba(19,12,27,0.75)";
        ctx.beginPath();
        const dangle = [];
        for (let i = 0; i < tops.length - 1; i++) {
          const [ax, ay, ca, fa] = tops[i], [bx, by, cb, fb] = tops[i + 1], sn = snapped.get(ca);
          if (fa || fb || sn) {                         // broken span: both ends hang down to the ground
            const u = sn ? sn.u : 0.5, g = L.y(ca * gap + gap * u) + 2;
            for (const d of [-12, 12]) {
              if (!fa) { ctx.moveTo(ax + d, ay); ctx.quadraticCurveTo(ax + d + (bx - ax) * u * 0.4, ay + H * 0.02, ax + d + (bx - ax) * u * 0.55, g); dangle.push([ax + d + (bx - ax) * u * 0.55, g]); }
              if (!fb) { ctx.moveTo(bx + d, by); ctx.quadraticCurveTo(bx + d - (bx - ax) * (1 - u) * 0.4, by + H * 0.02, bx + d - (bx - ax) * (1 - u) * 0.55, g); dangle.push([bx + d - (bx - ax) * (1 - u) * 0.55, g]); }
            }
            continue;
          }
          for (const d of [-12, 12]) {
            ctx.moveTo(ax + d, ay); ctx.quadraticCurveTo((ax + bx) / 2 + d, ay + H * 0.045, bx + d, by);
          }
        }
        ctx.stroke();
        for (const [dx, dy] of dangle) if (Math.random() < 0.04) emit("spark", dx, dy, 3, { speed: 90, life: 0.4, g: 300, size: 3 });
        // clicked spans glow for a moment, and a spark runs along the wire
        const tn = performance.now() / 1000;
        for (let i = 0; i < tops.length - 1; i++) {
          const ft = flashes.get(tops[i][2]);
          if (ft === undefined) continue;
          const e = tn - ft;
          if (e > 0.6) { flashes.delete(tops[i][2]); continue; }
          const [ax, ay] = tops[i], [bx, by] = tops[i + 1];
          ctx.strokeStyle = `rgba(255,220,160,${(0.8 * (1 - e / 0.6)).toFixed(2)})`; ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (const d of [-12, 12]) { ctx.moveTo(ax + d, ay); ctx.quadraticCurveTo((ax + bx) / 2 + d, ay + H * 0.045, bx + d, by); }
          ctx.stroke();
        }
        for (let i = zips.length - 1; i >= 0; i--) {
          const z = zips[i], k = tops.findIndex(q => q[2] === z.c);
          z.u += z.dir * frameDt / 1000 * 1.6;
          if (k < 0 || k >= tops.length - 1 || z.u < 0 || z.u > 1) {
            if (k >= 0 && k < tops.length - 1) { const [ex, ey] = tops[k + (z.u > 1 ? 1 : 0)]; emit("spark", ex + z.d, ey, 6, { speed: 120, life: 0.5, g: 400, size: 3.5 }); }
            zips.splice(i, 1); continue;
          }
          const [ax, ay] = tops[k], [bx, by] = tops[k + 1], u = z.u;
          const zx = ax + z.d + (bx - ax) * u, zy = (1 - u) ** 2 * ay + 2 * u * (1 - u) * (ay + H * 0.045) + u * u * by;
          ctx.globalAlpha = 1; ctx.drawImage(fly, zx - 9, zy - 9, 18, 18);
          if (Math.random() < 0.3) emit("spark", zx, zy, 1, { speed: 50, life: 0.4, g: 300, size: 2.5 });
        }
      }
    }

    // fireflies over the near field
    for (const f of flies) {
      f.a += (Math.random() - 0.5) * 0.15;
      f.wx += Math.cos(f.a) * 0.3;
      const ds = dt / 1000;
      f.ox = ((f.ox || 0) + (f.vx || 0) * ds) * 0.995; f.oy = ((f.oy || 0) + (f.vy || 0) * ds) * 0.995;
      f.vx = (f.vx || 0) * 0.94; f.vy = (f.vy || 0) * 0.94; f.flash = (f.flash || 0) * 0.95;
      let x = ((f.wx - cam * 5) % (W + 100) + (W + 100)) % (W + 100) - 50 + f.ox;
      const y = horizon + H * 0.2 + f.y * H * 0.18 + Math.sin(t + f.p) * 6 + f.oy;
      f.sx = x; f.sy = y;
      const gl = Math.max(0.5 + 0.5 * Math.sin(t * 2.2 + f.p), f.flash), r = 2 + gl * 9 + mfx.pulse * 7 + f.flash * 8;
      ctx.globalAlpha = Math.min(1, (0.6 + 0.4 * n) * gl + mfx.pulse * 0.5);
      ctx.drawImage(fly, x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;

    updateShells(t, dt / 1000);
    if (nukes.length) drawNukes(t);
    drawStrikes(t);
    drawBats(t, n);
    drawParts(dt);

    // foreground grass rushing past
    plane(NEARLIFT);
    ctx.fillStyle = "#07040b";
    ctx.beginPath();
    const off = cam * 13 + parX * 60, cell = 8;
    const c0 = Math.floor(off / cell) - 2, c1 = Math.ceil((off + W) / cell) + 2;
    for (let c = c0; c <= c1; c++) {
      const x = c * cell - off + hash(c * 2.7) * 4, y = H + 4;
      const h = H * 0.05 + hash(c * 9.1) * H * 0.1 * (0.5 + noise(c * 0.05));
      let g = 0; for (const wv of waves) g += wave(c * cell - wv.xf, t - wv.t0);
      const sw = (wind * 0.8 + Math.sin(t * 1.7 + c * 0.2) * 0.25) * h * 0.4 - h * 0.15 + g * h * 0.6;
      const b = 1.7 + hash(c * 4.3) * 1.5, tx = x + sw, ty = y - h;
      ctx.moveTo(x - b, y); ctx.quadraticCurveTo(x + sw * 0.3 - b * 0.7, y - h * 0.5, tx, ty); ctx.quadraticCurveTo(x + sw * 0.3 + b * 0.7, y - h * 0.5, x + b, y);
      if (hash(c * 6.1) > 0.86) {                       // a seed head
        const a = Math.atan2(h * 0.5, sw * 0.7), l = 7 + h * 0.07;
        ctx.moveTo(tx + 2, ty); ctx.ellipse(tx, ty, l, 2.1, -a, 0, 6.283);
      }
    }
    ctx.fill();
    if (lift > 0) ctx.fillRect(-20, H - 1, W + 40, H * 1.4);        // and the earth it grows in

    if (running && !reduced) raf = requestAnimationFrame(frame);
  }

  addEventListener("resize", () => {
    if (cv.clientWidth === W && cv.clientHeight === H) return;     // a phone hiding its address bar is not a new size
    buildSky(); if (!running && !hidden) frame(performance.now()); });
  buildSky();
  frame(performance.now());          // one still frame behind the entry screen
  return {
    start() { if (running || reduced) return; hidden = false; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; hidden = true; cancelAnimationFrame(raf); },
    get lift() { return lift; }, set lift(v) { lift = v; },
    get running() { return running; },
    click(x, y, tool) { if (tool && tool !== "poke") useTool(tool, x, y); else poke(x, y); },
    mouse(x) { parTX = x; },
    calm,
    get sceneT() { return sceneT; }, set sceneT(v) { sceneT = v; },
  };
  }
  window.Flat = { create };
})();
