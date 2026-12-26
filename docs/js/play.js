// Two small games that teach the two things that matter: read the whole address, and look at who vouches.
import { diff } from "./planet.js";
import { OrbitView } from "./orbit-view.js";
import { MAX_HOPS, NEED, trust } from "./rules.js";
import { flag } from "./store.js";
import { $, copy, esc } from "./ui.js";

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", game = $("game"), today = new Date().toISOString().slice(0, 10);
const rng = text => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const letters = (r, n) => Array.from({ length: n }, () => ABC[Math.floor(r() * 32)]).join("");
const mix = (r, a) => a.map(x => [r(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);

/** One real address and two fakes that share its first and last characters. `same` more characters match on each side as it gets harder. */
function lookalike(r, same) {
  const real = "G" + letters(r, 55), fake = () => real.slice(0, same) + letters(r, 56 - 2 * same) + real.slice(-same), who = ["your landlord", "the coffee shop", "your designer", "your sister", "the bike shop"][Math.floor(r() * 5)];
  return { real, who, all: mix(r, [real, fake(), fake()]) };
}
/** A small web with one account in question. Built until the answer is the one we want, so both answers are equally likely. */
function web(r) {
  const names = ["Seed A", "Seed B", "Ana", "Ben", "Cai", "Dev", "Eli"], seeds = names.slice(0, 2), want = r() < 0.5;
  for (;;) {
    const edges = []; for (const b of names.slice(2)) for (const a of mix(r, names.filter(n => n !== b)).slice(0, 1 + Math.floor(r() * 2.4))) if (edges.filter(e => e[0] === a).length < 3) edges.push([a, b]);
    const h = trust(names, seeds, edges), who = names[2 + Math.floor(r() * 5)], got = edges.filter(e => e[1] === who).length;
    if (h[who] >= 0 === want && got >= (want ? 2 : 1)) return { names, h, edges, who, yes: want };
  }
}
const why = q => { const v = q.edges.filter(e => e[1] === q.who).map(e => e[0]), good = v.filter(n => q.h[n] >= 0 && q.h[n] < MAX_HOPS); return q.yes ? `${good.join(" and ")} vouch for ${q.who} and are trusted themselves. ${NEED} is enough.` : `${v.join(" and ")} vouch${v.length > 1 ? "" : "es"} for ${q.who}, but ${good.length ? `only ${good[0]} is trusted. It takes ${NEED}.` : "nobody there can be reached from a seed."}`; };

function drawWeb(q, blind) { new OrbitView(game.querySelector("canvas"), { theme: "space" }).set(q.names.map((n, i) => ({ id: n, label: n, hops: blind && i > 1 ? (n === q.who ? -1 : 1 + (i % 3)) : q.h[n] })), q.edges); }

// ---- the daily five ----
const last = () => flag("daily") || { day: "", streak: 0, marks: [] };
function daily() {
  const r = rng("orbit " + today), qs = [lookalike(r, 3), web(r), lookalike(r, 5), web(r), lookalike(r, 8)], marks = [];
  const bar = i => `<div class="bar" role="img" aria-label="Question ${i + 1} of 5">${qs.map((_, k) => `<i class="${k < marks.length ? (marks[k] ? "ok" : "no") : k === i ? "now" : ""}"></i>`).join("")}</div>`;
  const show = i => {
    if (i === 5) return finish(marks); const q = qs[i];
    const next = () => { const b = Object.assign(document.createElement("button"), { className: "btn sun", textContent: i === 4 ? "See my result" : "Next question" }); b.onclick = () => show(i + 1); game.querySelector(".after").append(b); b.focus({ preventScroll: true }); game.querySelector(".bar").outerHTML = bar(i); };
    if (q.real) {
      game.innerHTML = `${bar(i)}<h2>Which one belongs to ${q.who}?</h2><p>They gave you this address in person:</p><div class="given"><span class="mono">${q.real}</span></div><div class="pick">${q.all.map(a => `<button data-a="${a}"><span class="mono">${a}</span></button>`).join("")}</div><div class="after"></div>`;
      const t0 = performance.now(); game.querySelectorAll(".pick button").forEach(b => (b.onclick = () => { const ok = b.dataset.a === q.real; marks.push(ok); game.querySelectorAll(".pick button").forEach(x => { x.disabled = true; x.classList.add(x.dataset.a === q.real ? "right" : x === b ? "wrong" : "x"); x.firstChild.innerHTML = diff(x.dataset.a, q.real); }); game.querySelector(".after").innerHTML = `<p style="margin-bottom:16px"><b>${ok ? "Right." : "That was a look-alike."}</b> The marked characters are different. It took you ${((performance.now() - t0) / 1000).toFixed(1)} seconds to compare them. The app compares addresses for you every time.</p>`; next(); }));
    } else {
      game.innerHTML = `${bar(i)}<div class="duel"><div><h2>Is ${q.who} trusted?</h2><p>Each dot of light travels from the one who vouches. An account needs ${NEED} vouches from accounts that are trusted themselves.</p><ul style="margin:14px 0 0;padding-left:20px">${q.edges.map(([a, b]) => `<li>${a} vouches for ${b === q.who ? `<b>${b}</b>` : b}</li>`).join("")}</ul><div class="row" style="margin-top:22px"><button class="btn sun" data-v="1">Trusted</button><button class="btn" data-v="0">Not trusted</button></div><div class="after"></div></div><canvas role="img" aria-label="The web in question"></canvas></div>`;
      drawWeb(q, true); game.querySelectorAll("[data-v]").forEach(b => (b.onclick = () => { const ok = !!Number(b.dataset.v) === q.yes; marks.push(ok); game.querySelectorAll("[data-v]").forEach(x => (x.disabled = true)); drawWeb(q); game.querySelector(".after").innerHTML = `<p style="margin-bottom:16px"><b>${ok ? "Right." : "Not quite."}</b> ${why(q)}</p>`; next(); }));
    }
  };
  show(0);
}
function finish(marks) {
  const old = last(), yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10), streak = old.day === today ? old.streak : old.day === yesterday ? old.streak + 1 : 1; flag("daily", { day: today, streak, marks }); done({ streak, marks });
}
function done({ streak, marks }) {
  const n = marks.filter(Boolean).length;
  game.innerHTML = `<div class="final"><b class="big">${n} of 5</b><h2>${n === 5 ? "Nobody fools you today." : n > 2 ? "Sharp, but one mistake is enough for a scammer." : "Now you know why a machine should check."}</h2><p>${streak} day${streak > 1 ? "s" : ""} in a row. New questions at midnight UTC.</p><div class="row" style="margin-top:24px"><button class="btn sun" id="gate">Play Gatekeeper, 60 seconds</button><button class="btn" id="brag">Copy my result</button><a class="btn" href="app.html">Check a real address</a></div></div>`;
  $("brag").onclick = e => copy(`Orbit Trust daily ${today}: ${n} of 5, ${streak} day${streak > 1 ? "s" : ""} in a row. ${location.origin}${location.pathname}`, e.target); $("gate").onclick = gate;
}

// ---- gatekeeper: as many as you can in a minute ----
function gate() {
  const r = rng(String(Math.random())), end = performance.now() + 60000; let score = 0, q, over = false;
  game.innerHTML = `<div class="bar"><i class="now" id="left" style="transform-origin:left"></i><b id="pts">0 right</b></div><div class="duel"><div><h2 id="ask"></h2><p>It takes ${NEED} vouches from trusted accounts. A wrong answer costs a point.</p><ul id="list" style="margin:14px 0 0;padding-left:20px;min-height:270px"></ul><div class="row"><button class="btn sun" data-v="1">Let in</button><button class="btn" data-v="0">Keep out</button></div><p class="after" id="tell" style="min-height:58px"></p></div><canvas role="img" aria-label="The web in question"></canvas></div>`;
  const view = new OrbitView(game.querySelector("canvas"), { theme: "space" });
  const ask = () => { q = web(r); $("ask").textContent = `${q.who} is at the gate.`; $("list").innerHTML = q.edges.map(([a, b]) => `<li>${a} vouches for ${b === q.who ? `<b>${b}</b>` : b}</li>`).join(""); view.set(q.names.map((n, i) => ({ id: n, label: n, hops: i < 2 ? 0 : n === q.who ? -1 : 1 + (i % 3) })), q.edges); };
  game.querySelectorAll("[data-v]").forEach(b => (b.onclick = () => { if (over) return; const ok = !!Number(b.dataset.v) === q.yes; score = Math.max(0, score + (ok ? 1 : -1)); $("pts").textContent = `${score} right`; $("tell").innerHTML = `<b>${ok ? "Right." : "Wrong."}</b> ${esc(why(q))}`; ask(); }));
  ask(); const tick = () => { if (!$("left")) return; const k = (end - performance.now()) / 60000; if (k > 0) { $("left").style.transform = `scaleX(${k})`; return setTimeout(tick, 100); } over = true; const best = Math.max(score, flag("gate") || 0); flag("gate", best); game.innerHTML = `<div class="final"><b class="big">${score}</b><h2>${score >= best && score ? "Your best run so far." : `Your best is ${best}.`}</h2><p>The contract answers the same question with one storage read, and it never gets tired.</p><div class="row" style="margin-top:24px"><button class="btn sun" id="again">Play again</button><a class="btn" href="index.html#lab">Attack the real contract</a></div></div>`; $("again").onclick = gate; }; tick();
}
const before = last();
if (before.day === today) done(before); else { game.innerHTML = `<div class="final"><h2 style="font-size:clamp(36px,5vw,70px)">Today’s five are ready.</h2><p>It takes about two minutes. ${before.day ? `Your streak: ${before.streak}.` : ""}</p><div class="row" style="margin-top:26px"><button class="btn sun" id="go">Start</button><button class="btn" id="gate">Play Gatekeeper, 60 seconds</button></div></div>`; $("go").onclick = daily; $("gate").onclick = gate; }
