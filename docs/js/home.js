import { addr, graph, IDS, isAddress, read } from "./chain.js";
import { GRAPH, RECORDED_ON } from "./recorded.js";
import { mountLab } from "./lab-ui.js";
import { OrbitView } from "./orbit-view.js";
import { trust } from "./rules.js";
import { $, esc, gauge, hopText, offline, who } from "./ui.js";

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;
const cap = s => s[0].toUpperCase() + s.slice(1);

// ---- hero: the deployed contract, or the recorded run when testnet can't be reached ----
const hero = new OrbitView($("orbit"), { theme: "sun", fit: 1.02 });
const paint = g => hero.set(g.nodes.slice(0, 60).map(n => ({ id: n.id, label: cap(who(n.id)), hops: n.hops, bot: /^bot/.test(who(n.id)) })), g.nodes.flatMap(n => n.vouchers.map(v => [v, n.id])));
async function loadHero() {
  try { const g = await graph(IDS.trust, 50); paint(g); $("source").className = "source live"; $("source").textContent = `Live from Stellar testnet: ${g.trusted} trusted of ${g.members} test accounts`; }
  catch { paint(GRAPH); $("source").className = "source rec"; $("source").textContent = `Recorded on Stellar testnet, ${RECORDED_ON}`; }
}
const verdict = (h, text) => { $("verdict").innerHTML = `${gauge(h)}<span><b>${hopText(h)}</b>${text}</span>`; };
async function check(first) {
  const a = $("q").value.trim();
  if (!isAddress(a)) { $("verdict").textContent = "That isn’t a full Stellar address. It starts with G or C and has 56 characters."; return; }
  $("verdict").textContent = "Reading the contract…";
  const say = (h, v, tail) => verdict(h, (first ? "This is Bob, a test account. " : "") + (v.length ? `Vouched for by ${v.map(x => esc(cap(who(x)))).join(", ")}.` : "Nobody has vouched for this address.") + (tail ?? "") + ` <a href="app.html#a=${esc(a)}">See more</a>`);
  try { const [h, v] = await Promise.all([read(IDS.trust, "hops", addr(a)), read(IDS.trust, "vouchers", addr(a))]); say(Number(h), v); }
  catch (e) { const n = GRAPH.nodes.find(x => x.id === a); if (n) say(n.hops, n.vouchers, ` Recorded ${RECORDED_ON}.`); else $("verdict").textContent = offline(e) ? "Stellar testnet can’t be reached right now. Try again in a minute." : "The contract didn’t answer. Try again in a minute."; }
}
$("check").onsubmit = e => { e.preventDefault(); check(false); };
loadHero(); check(true);

// ---- run a canvas painter only while it's on screen ----
function onScreen(canvas, paintFrame) {
  const c = canvas.getContext("2d"); let on = false, t0 = null, w, h;
  const size = () => { const d = Math.min(devicePixelRatio || 1, 2); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * d; canvas.height = h * d; c.setTransform(d, 0, 0, d, 0, 0); if (still) paintFrame(c, w, h, 1e3); };
  new ResizeObserver(size).observe(canvas); size();
  const tick = now => { if (!on) return; t0 ??= now; c.clearRect(0, 0, w, h); paintFrame(c, w, h, (now - t0) / 1000); requestAnimationFrame(tick); };
  if (!still) new IntersectionObserver(([e]) => { if (e.isIntersecting && !on) { on = true; requestAnimationFrame(tick); } else if (!e.isIntersecting) on = false; }, { threshold: 0.15 }).observe(canvas);
}
const ease = x => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

// ---- 1,880 endpoints; about 1,200 of them fall into one account ----
const N = 1880, SAME = 1200, rnd = Array.from({ length: N }, (_, i) => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); });
const order = rnd.map((r, i) => [r, i]).sort((a, b) => a[0] - b[0]).map(x => x[1]), rank = []; order.forEach((i, k) => (rank[i] = k));
onScreen($("dots"), (c, w, h, t) => {
  const cols = Math.ceil(Math.sqrt((N * w) / h)), gap = w / cols, s = Math.min(4, gap * 0.52), k = still ? 1 : (t % 11);
  const cx = w * 0.7, cy = h * 0.5;
  for (let i = 0; i < N; i++) {
    const x = (i % cols) * gap + gap / 2, y = Math.floor(i / cols) * gap + gap / 2, same = rank[i] < SAME;
    if (!same) { c.fillStyle = "#15123F"; c.beginPath(); c.arc(x, y, s / 2, 0, TAU); c.fill(); continue; }
    const p = still ? 1 : ease((k - 1.6 - rnd[i] * 1.6) / 1.3) * (1 - ease((k - 9.4) / 1.2)), a = rank[i] * 2.39996, r = 2.35 * Math.sqrt(rank[i]);
    c.fillStyle = p > 0.02 ? "#E5372B" : "#15123F"; c.beginPath(); c.arc(x + (cx + Math.cos(a) * r - x) * p, y + (cy + Math.sin(a) * r - y) * p, s / 2, 0, TAU); c.fill();
  }
});

// ---- look-alike address: same ends, different middle ----
const A = "GDK7", Z = "4WQN", ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", mid = () => Array.from({ length: 12 }, () => ABC[Math.floor(Math.random() * 32)]).join("");
$("twin-a").innerHTML = `<mark>${A}</mark>PZR3HVYE2MCL<mark>${Z}</mark>`;
let flips = 0; const fake = m => { $("twin-b").innerHTML = `<mark>${A}</mark><i>${m}</i><mark>${Z}</mark>`; };
fake("T6XJ5QBSAN9F".replace("9", "7")); if (!still) setInterval(() => { flips = (flips + 1) % 46; if (flips < 16) fake(mid()); }, 90);

// ---- how it works: five small scenes, computed with the contract's rules ----
const SCENES = [
  { t: "It starts with a few people", d: "Seeds are the accounts everyone agrees to trust first. An admin picks them, 50 at most.", n: ["Ana", "Ben"], s: ["Ana", "Ben"], e: [] },
  { t: "Two vouches bring someone in", d: "Cai is a stranger until two trusted accounts vouch. One is never enough.", n: ["Ana", "Ben", "Cai"], s: ["Ana", "Ben"], e: [["Ana", "Cai"], ["Ben", "Cai"]] },
  { t: "Trust reaches four hops, no further", d: "Each account has three vouches to give, so they’re worth thinking about. Every hop moves people one ring out.", n: ["Ana", "Ben", "Cai", "Dev", "Eli", "Fay"], s: ["Ana", "Ben"], e: [["Ana", "Cai"], ["Ben", "Cai"], ["Ana", "Dev"], ["Cai", "Dev"], ["Cai", "Eli"], ["Dev", "Eli"], ["Dev", "Fay"], ["Eli", "Fay"]] },
  { t: "Take back a vouch and it ripples", d: "Ben stops vouching for Cai. Cai drops out, and so does everyone whose trust depended on Cai.", n: ["Ana", "Ben", "Cai", "Dev", "Eli", "Fay"], s: ["Ana", "Ben"], e: [["Ana", "Cai"], ["Ana", "Dev"], ["Cai", "Dev"], ["Cai", "Eli"], ["Dev", "Eli"], ["Dev", "Fay"], ["Eli", "Fay"]] },
  { t: "Bots can only vouch for each other", d: "A ring of bots can be any size. With no two trusted vouchers, no bot gets in.", n: ["Ana", "Ben", "Cai", "Bot 1", "Bot 2", "Bot 3", "Bot 4", "Bot 5"], s: ["Ana", "Ben"], e: [["Ana", "Cai"], ["Ben", "Cai"], ...[1, 2, 3, 4, 5].flatMap(i => [1, 2].map(j => [`Bot ${i}`, `Bot ${((i + j - 1) % 5) + 1}`]))] },
];
const how = new OrbitView($("how-orbit"), { theme: "sky" }), steps = $("steps"); let cur = 0, timer, held = still;
steps.innerHTML = SCENES.map(s => `<li><button aria-pressed="false"><b>${s.t}</b><span><span>${s.d}</span></span></button></li>`).join("");
const buttons = [...steps.querySelectorAll("button")];
function scene(i) { cur = i; const s = SCENES[i], h = trust(s.n, s.s, s.e); buttons.forEach((b, k) => b.setAttribute("aria-pressed", k === i)); how.set(s.n.map(n => ({ id: n, label: n, hops: h[n], bot: n.startsWith("Bot") })), s.e); clearTimeout(timer); if (!held && howOn) timer = setTimeout(() => scene((i + 1) % SCENES.length), 6000); }
let howOn = false; buttons.forEach((b, i) => (b.onclick = () => { held = true; steps.classList.add("held"); scene(i); }));
scene(0); new IntersectionObserver(([e]) => { howOn = e.isIntersecting; howOn ? scene(cur) : clearTimeout(timer); }, { threshold: 0.35 }).observe(steps);

// ---- the bounded farm: 3 + 4 + 6 bots, then nobody ----
onScreen($("farm"), (c, w, h, t) => {
  const k = still ? 9 : t % 12, layers = [[2, "Two colluders"], [3, "3 bots"], [4, "4 more"], [6, "6 more"], [9, "Everyone after that"]], S = Math.min(1, w / 520);
  const X = (n, i) => w * 0.5 + (i - (n - 1) / 2) * Math.min(w / 10.500, 58), Y = l => 48 + ((h - 48 - 48) * l) / 4;
  c.lineCap = "round";
  layers.forEach(([n], l) => { if (!l || l === 4) return; const p = ease((k - l * 1.15) / 0.8); if (!p) return; const pn = layers[l - 1][0]; for (let i = 0; i < n; i++) for (const j of [0, 1]) { const q = Math.min(pn - 1, Math.max(0, Math.round((i / Math.max(1, n - 1)) * (pn - 2)) + j)); c.strokeStyle = "rgba(255,218,31,.6)"; c.lineWidth = 2; const x1 = X(pn, q), y1 = Y(l - 1) + 14, x2 = X(n, i), y2 = Y(l) - 16; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 + (x2 - x1) * p, y1 + (y2 - y1) * p); c.stroke(); } });
  const wall = ease((k - 4.700) / 0.5), wy = (Y(3) + Y(4)) / 2 + 3; c.strokeStyle = "#FF8D82"; c.lineWidth = 4; c.setLineDash([2, 11]); c.beginPath(); c.moveTo(w * 0.5 - w * 0.47 * wall, wy); c.lineTo(w * 0.5 + w * 0.47 * wall, wy); if (wall) c.stroke(); c.setLineDash([]);
  layers.forEach(([n], l) => { const p = l ? ease((k - l * 1.15 - 0.5) / 0.5) : 1; for (let i = 0; i < n; i++) { const push = l === 4 && !still ? Math.max(0, Math.sin(k * 2.2 + i * 1.7)) * 9 * (k > 5.6) : 0, x = X(n, i), y = Y(l) - push, r = 13 * S; c.globalAlpha = p;
    if (l === 0) { c.fillStyle = "#A9B9FF"; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } else { c.fillStyle = l === 4 ? "#FF6A5C" : "#FFDA1F"; c.beginPath(); for (let m = 0; m < 6; m++) { const a = m * (TAU / 6) + i, q = r * (0.86 + 0.2 * ((m * 7) % 3) / 2); m ? c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); } c.globalAlpha = 1; } });
  c.fillStyle = "#fff"; c.font = `500 ${Math.round(14 + 3 * S)}px "Space Grotesk"`; c.textAlign = "center"; layers.forEach(([, s], l) => { c.globalAlpha = l ? ease((k - l * 1.15 - 0.5) / 0.5) : 1; if (l === 0) c.fillText(s, w * 0.5, Y(0) - 24); else if (l === 4) c.fillText(s + " stays out", w * 0.5, Y(4) + 34); else { c.textAlign = "left"; c.fillText(s, X(layers[l][0], layers[l][0] - 1) + 26, Y(l) + 5); c.textAlign = "center"; } c.globalAlpha = 1; });
});
$("tests").innerHTML = [["Bot rings of any size", "Four bots with every possible vouch: none trusted."], ["A farm with one friend inside", "30 bots and one trusted person who spends all three vouches on them: none trusted."], ["Filling a real person’s list", "Bots can’t lock anyone out. A trusted vouch replaces a bot’s."], ["An agent told to overspend", "Agent Wallet holds every limit through 2,000 random moves."], ["Paying a bot", "Trust Pay refuses, and the payer’s balance doesn’t change."], ["One bad name in a batch", "Nobody in the batch is paid."]]
  .map(([b, s], i) => `<li style="--i:${i}"><svg width="28" height="28" viewBox="0 0 28 28"><circle cx="14" cy="14" r="13" fill="#FFDA1F"/><path d="M8 14.500l4 4 8-9" fill="none" stroke="#15123F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><div><b>${b}</b><span>${s}</span></div></li>`).join("");
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { $("proof-in").classList.add("seen"); o.disconnect(); } }, { threshold: 0.2 }).observe($("tests"));

mountLab($("lab-root"));

// ---- header and hop marker follow the colour of the section behind them ----
const secs = [...document.querySelectorAll("[data-hop]")], marks = [...$("hops").children];
const BG = ["255,218,31", "255,243,191", "221,228,255", "169,185,255", "70,49,214", "13,10,46"];
function follow() {
  const at = y => secs.reduce((k, s, i) => (s.getBoundingClientRect().top <= y ? i : k), 0), top = at(60), mid = at(innerHeight / 2);
  $("top").classList.toggle("dark", top > 3); $("top").style.background = scrollY > 10 ? `rgba(${BG[top]},.92)` : "transparent";
  $("hops").classList.toggle("light", mid > 3); marks.forEach((m, i) => m.classList.toggle("on", i === mid));
}
addEventListener("scroll", follow, { passive: true }); addEventListener("resize", follow); follow();
