// Stops: finding the projects and getting between them. A line of dots down the right edge, a cue on the first screen,
// an address for each world (hugolv.tech/#hunch), and travel that never drags you through every world on the way.
(() => {
  const J = window.Journey, { ease, clamp } = J, name = document.querySelector("main");
  const STOPS = [["home", "", "Hugo LV", 0], ["unmarked", "unmarked", "Unmarked", 2.3], ["web", "web", "Teammate Web", 4.5], ["periodic", "periodic", "Periodic", 6.7], ["snow", "snowflake", "Snowflake", 9.3], ["hunch", "hunch", "Hunch", 11.4], ["matches", "outofmatches", "Out of Matches", 13.8]];

  /* ---------- travel: a short way is glided, a long way is cut behind a curtain ---------- */
  const veil = document.createElement("div"); veil.id = "veil"; document.body.appendChild(veil);
  let trip = 0;
  const put = s => scrollTo({ top: s * J.h, behavior: "instant" }), snap = s => { put(s); J.s = J.raw = clamp(scrollY / J.h, 0, J.AT.last); };
  const stop = () => { trip++; veil.classList.remove("on"); };
  for (const e of ["wheel", "touchstart", "keydown"]) addEventListener(e, () => { if (!veil.classList.contains("on")) stop(); }, { passive: true, capture: true });      // the visitor's own scrolling always wins
  J.go = to => {
    stop(); const me = trip, from = scrollY / J.h, far = Math.abs(to - from);
    if (J.reduced) { snap(to); return; }
    if (far > 3) { veil.classList.add("on"); setTimeout(() => { if (me !== trip) return; snap(to); setTimeout(() => { if (me === trip) veil.classList.remove("on"); }, 90); }, 280); return; }
    const t0 = performance.now(), ms = 500 + far * 750;
    (function glide() { if (me !== trip) return; const k = clamp((performance.now() - t0) / ms); put(from + (to - from) * ease.smooth(k)); if (k < 1) requestAnimationFrame(glide); })();
  };

  /* ---------- the dots ---------- */
  const nav = document.createElement("nav"); nav.id = "stops"; nav.setAttribute("aria-label", "Projects");
  nav.innerHTML = STOPS.map(([, id, label]) => `<a href="#${id}" aria-label="${label}"><i></i><span aria-hidden="true">${label}</span></a>`).join("");
  document.getElementById("worlds").before(nav);
  const dots = [...nav.children];
  dots.forEach((a, i) => a.addEventListener("click", e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); J.go(STOPS[i][3]); }));
  document.getElementById("cue").addEventListener("click", () => J.go(STOPS[1][3]));

  /* ---------- addresses ---------- */
  history.scrollRestoration = "manual";                // the address says where you were, and works before the page has been entered
  const wanted = () => STOPS.find(s => s[1] && s[1] === location.hash.slice(1).toLowerCase());
  const mark = world => dots.forEach((a, i) => STOPS[i][0] === world ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
  mark("home");
  addEventListener("world", e => {
    mark(e.detail); if (!J.entered) return;
    const id = STOPS.find(s => s[0] === e.detail)[1]; try { history.replaceState(null, "", location.pathname + location.search + (id ? "#" + id : "")); } catch {}
  });
  addEventListener("hashchange", () => { const s = wanted(); if (s && J.entered) J.go(s[3]); });
  J.land = () => { const s = wanted(); if (s) snap(s[3]); };      // called once, as the entry screen clears
})();
