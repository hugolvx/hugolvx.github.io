// Out of Matches: the project's own 3D home page, borrowed whole. You hold the match; click a board and it burns, then takes you there.
(() => {
  const J = window.Journey, { clamp, span, ease, reduced } = J, el = document.getElementById("matches"), step = J.stage(el, "matches"), BASE = "outofmatches/";
  const BOARDS = [["stories", "Stories"], ["sources", "Sources"], ["about", "About us"]];
  el.innerHTML = `<canvas aria-hidden="true"></canvas><h2 class="sr" id="om-title">Out of Matches</h2>
    <div class="om-hit">${BOARDS.map(([k, label]) => `<a data-k="${k}" href="/${BASE}#${k}" draggable="false">Out of Matches: ${label}</a>`).join("")}</div>
    <div class="om-foot"><p>True survival stories, told in 3D.</p><a class="om-go" href="/${BASE}">Come in</a><button class="om-up" type="button">Back to the top</button></div>`;
  const $ = s => el.querySelector(s), cv = $("canvas"), hit = $(".om-hit"), links = [...hit.children], foot = $(".om-foot");
  let W = 0, H = 0, state = "", eng = null, home = null, base = null, target = null, lit = false, going = 0, finger = null, focus = null, was = false;
  const M = { x: 0, y: 0.25, sign: null };

  async function load() {
    state = "loading";
    try {
      const at = f => new URL(BASE + "js/" + f, document.baseURI).href, small = Math.min(W, H) < 620, [E, A] = await Promise.all([import(at("engine.js")), import(at("assets.js"))]);
      A.from(BASE); eng = new E.Engine(cv, small); home = await A.make("home", await A.shared(small, () => {}), eng, small);
      cv.addEventListener("webglcontextlost", e => { e.preventDefault(); fail("the graphics were taken away"); });
      home.enter(); home.match.want = 0; fit(); home.tick(0.016, M, true);
      await Promise.race([eng.r.compileAsync(home.scene, home.cam).catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
      eng.r.render(home.scene, home.cam); state = "ready"; el.classList.add("ready");
    } catch (e) { fail(e.message); }
  }
  // without 3D there is still the picture, and the way in
  function fail(why) { console.warn("Out of Matches scene:", why); state = "failed"; el.classList.remove("ready"); }
  function fit() { eng.size(W, H); home.size(W, H); for (const v of [home.base, home.target]) v.x += home.tall ? 0.09 : 0.06; base = home.base.clone(); target = home.target.clone(); }      // a little to the left, clear of the dots
  function size() { W = J.w; H = J.h; if (W && home && state !== "failed") fit(); }

  /* ---------- pointing: the match is where you are ---------- */
  const to = (x, y) => { M.x = clamp(x / W * 2 - 1, -1, 1); M.y = clamp(1 - y / H * 2, -1, 1); };
  const touch = e => { if (e.pointerType !== "mouse") { finger = performance.now(); to(e.clientX, e.clientY - 40); } };      // held a little above the fingertip, so you can see it
  el.addEventListener("pointerdown", touch, { passive: true }); el.addEventListener("pointermove", touch, { passive: true });
  addEventListener("pointermove", e => { if (J.world === "matches") document.body.classList.toggle("om-ember", !!e.target.closest?.("a, button, input, .music") && !hit.contains(e.target)); }, { passive: true });
  hit.addEventListener("click", e => {
    if (!home || state !== "ready") return; const a = e.target.closest("a");
    if (!a) { const h = home.hit(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); if (h === "E") home.men.E.react("jump"); else if (h === "I") home.men.I.react("laugh"); else if (h?.userData) h.userData.j = 1; else home.match.flare(); return; }
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); if (going) return;
    M.sign = a.dataset.k; going = setTimeout(() => { going = 0; location.href = a.href; }, reduced ? 0 : home.press(a.dataset.k));
  });
  for (const a of links) { a.addEventListener("focus", () => { if (a.matches(":focus-visible")) focus = a; }); a.addEventListener("blur", () => { if (focus === a) focus = null; }); }
  addEventListener("pageshow", e => { if (e.persisted && home) { going = 0; home.enter(); lit = true; } });      // back again: new boards
  $(".om-up").addEventListener("click", () => J.go(0));

  function frame(dt, now) {
    if (J.s > 9.4 && !state && W) load(); if (J.s > 10.2) el.classList.add("near");
    const st = step(); if (!st.on) { if (was && home) { home.match.want = 0; home.match.on = 0; lit = false; document.body.classList.remove("om-ember"); } was = false; return; } was = true;
    const q = reduced ? 1 : st.arrive, inn = ease.out(span(q, 0.7, 1));
    el.style.opacity = reduced ? st.arrive : ease.smooth(span(q, 0, 0.42)); foot.style.opacity = inn; foot.style.translate = `0 ${((1 - inn) * 30).toFixed(1)}px`;
    if (state !== "ready") return;
    // night falls on the crowd, and you come down out of the snowy sky to the two men
    const up = (1 - ease.smooth(span(q, 0.1, 1))) * 2.6; home.base.copy(base); home.target.copy(target); home.base.z += up; home.target.z += up * 1.35;
    if (q > 0.86 && !lit) { lit = true; home.match.want = 1; if (!reduced) home.match.flare(); } else if (q < 0.6 && lit && !going) { lit = false; home.match.out(); }
    const p = J.pointer, aim = J.aim(now / 1000, 0.42);
    if (focus) { const r = home.rect(focus.dataset.k); to((r[0] + r[2]) / 2, (r[1] + r[3]) / 2); M.sign = focus.dataset.k; }
    else if (finger && now - finger < 5000) M.sign = going ? M.sign : null;
    else if (p.type === "mouse" && p.moves) { to(p.x, p.y); if (!going) { const a = document.body.classList.contains("om-ember") ? null : links.find(a => a.matches(":hover")); M.sign = a ? a.dataset.k : null; } }
    else { M.x = reduced ? 0.1 : aim.u - 0.12; M.y = 0.2 - (reduced ? 0 : aim.v * 0.5); if (!going) M.sign = null; }
    if (!lit) M.sign = null;
    home.tick(dt, M, reduced); home.match.g.visible = lit || home.match.on > 0.02; eng.r.render(home.scene, home.cam); eng.pace(dt * 1000);
    for (const a of links) { const r = home.rect(a.dataset.k), h = r[3] - r[1], pad = Math.max(0, (p.type === "touch" ? 44 : 30) - h) / 2; a.style.transform = `translate(${r[0].toFixed(1)}px,${(r[1] - pad).toFixed(1)}px)`; a.style.width = (r[2] - r[0]).toFixed(1) + "px"; a.style.height = (h + pad * 2).toFixed(1) + "px"; }
  }
  J.add({ size, frame });
})();
