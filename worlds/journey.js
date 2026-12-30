// The journey: turns the page's own scrolling into one smooth position and hands it to whatever is on screen.
// Scrolling is never taken over. The page scrolls as normal, and the pictures ease after it.
(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const span = (v, a, b) => clamp((v - a) / (b - a));
  const ease = {
    out: t => 1 - (1 - t) ** 3,
    inOut: t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
    smooth: t => t * t * (3 - 2 * t),
  };
  // a damped spring, steady at any frame rate
  const spring = (k = 120, d = 18, x = 0) => ({
    x, v: 0, to: x,
    step(dt) { for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) { const h = Math.min(left, 0.008); this.v += (k * (this.to - this.x) - d * this.v) * h; this.x += this.v * h; } return this.x; },
    set(v) { this.x = this.to = v; this.v = 0; },
    get still() { return Math.abs(this.to - this.x) < 0.0005 && Math.abs(this.v) < 0.0005; },
  });

  // where things happen, in screen heights scrolled
  const AT = {
    sink: 1.45, open: 1.3, inside: 2.0, rest: 2.15, end: 3.45,      // down to Unmarked, and through it
    web: [3.45, 4.35, 5.65], periodic: [5.65, 6.5, 7.8], snow: [7.8, 8.7, 10.2], hunch: [10.2, 11.1, 12.3], matches: [12.3, 13.2, 14.4],   // starts to arrive, has arrived, starts to leave
    last: 14.4,
  };
  const ORDER = ["home", "unmarked", "web", "periodic", "snow", "hunch", "matches"];

  const root = document.documentElement, probe = document.getElementById("stage"), track = document.getElementById("track");
  const J = {
    reduced, clamp, span, ease, spring, AT,
    w: 0, h: 0, s: 0, raw: 0, time: 0,
    pointer: { x: 0, y: 0, u: 0, v: 0, type: "", last: -1e9, moves: 0 },
    world: "home", parts: [], entered: false,
    add(part) { this.parts.push(part); },
    go(screens) { scrollTo({ top: screens * J.h, behavior: "instant" }); },      // stops.js replaces this with proper travel
    // each world's own keyboard focus brings that world into view
    setWorld(name) { if (name === J.world) return; J.world = name; document.body.dataset.world = name; dispatchEvent(new CustomEvent("world", { detail: name })); },
  };
  window.Journey = J;
  document.body.dataset.world = "home";

  function size() {
    const w = probe.clientWidth, h = probe.clientHeight;        // the tallest the screen gets, so a phone's address bar never causes a jump
    if (w === J.w && h === J.h) return;
    const keep = J.h ? scrollY / J.h : 0;
    J.w = w; J.h = h;
    track.style.height = (AT.last + 1) * h + "px";
    for (const p of J.parts) p.size && p.size();
    if (keep) scrollTo({ top: keep * h, behavior: "instant" });
  }
  J.size = size;
  addEventListener("resize", size);

  addEventListener("pointermove", e => {
    const p = J.pointer; p.x = e.clientX; p.y = e.clientY; p.u = e.clientX / J.w * 2 - 1; p.v = e.clientY / J.h * 2 - 1; p.type = e.pointerType; p.last = performance.now(); p.moves++;
  }, { passive: true });
  addEventListener("pointerdown", e => { J.pointer.type = e.pointerType; }, { passive: true, capture: true });
  document.addEventListener("pointerleave", () => { J.pointer.u = J.pointer.v = 0; J.pointer.last = -1e9; });

  let last = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    J.time = now / 1000; J.raw = clamp(scrollY / J.h, 0, AT.last);
    const gap = J.raw - J.s;
    J.s = reduced || Math.abs(gap) < 0.0004 ? J.raw : J.s + gap * (1 - Math.exp(-dt * (J.pointer.type === "touch" ? 18 : 10)));
    for (const p of J.parts) p.frame(dt, now);
    J.room();
  }
  // one full-screen world after the first: when it shows, how far in and out it is, and keyboard focus that brings it into view
  J.stage = (el, name, { early = 0, late = 1 } = {}) => {
    const [a, b, c] = AT[name], next = ORDER[ORDER.indexOf(name) + 1], d = next ? AT[next][1] : AT.last + 9;
    el.addEventListener("focusin", e => { if (e.target.matches(":focus-visible") && (J.raw < b - 0.1 || J.raw > c + 0.2)) J.go(b + 0.15); });
    return () => {
      const s = J.s, on = s > a + early && s < c + (d - c) * late, st = { on, arrive: span(s, a, b), leave: next ? span(s, c, d) : 0, hold: span(s, b, c) };
      el.classList.toggle("on", on); el.classList.toggle("live", J.world === name); if (!on) el.style.opacity = ""; return st;
    };
  };
  // whose room is it? The page's controls and cursor dress for it
  J.room = () => { const s = J.s; if (s < AT.end) return; let w = "unmarked"; for (const n of ORDER.slice(2)) if (s > AT[n][0] + (AT[n][1] - AT[n][0]) * 0.55) w = n; J.setWorld(w); };
  // where the visitor is pointing, or a slow wander of its own when nobody is
  J.aim = (t, wide = 0.6) => { const p = J.pointer; return p.type === "mouse" && performance.now() - p.last < 5000 ? { u: clamp(p.u, -1, 1), v: clamp(p.v, -1, 1), real: true } : { u: Math.sin(t * 0.43) * wide, v: Math.sin(t * 0.31 + 1) * wide * 0.6, real: false }; };
  J.start = () => { size(); requestAnimationFrame(tick); };
})();
