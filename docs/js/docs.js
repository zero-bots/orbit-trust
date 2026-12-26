// Docs page: code blocks (tabs, colours, copy), a live contract console, the rules playground and the table of contents.
import { addr, IDS, isAddress, NAMES, read } from "./chain.js";
import { OrbitView } from "./orbit-view.js";
import { trust } from "./rules.js";
import { $, esc, hopText, offline } from "./ui.js";

// ---- code blocks ----
const WORDS = "npx|use|pub|fn|let|if|else|for|of|in|impl|trait|struct|enum|import|export|from|const|await|async|return|new|throw|function|cd|git|bash|cargo|stellar|node|npm|rustup|python3|true|false";
const TOKEN = new RegExp(`(//[^\\n]*|(?<=^|\\s)#(?![!\\[])[^\\n]*)|("[^"\\n]*"|'[^'\\n]*')|(?<!-)\\b(${WORDS})\\b(?![-\\w])|([A-Za-z_]\\w*)(?=\\()`, "gm");
const paint = code => {
  let out = "", last = 0;
  for (const m of code.matchAll(TOKEN)) { out += esc(code.slice(last, m.index)) + `<span class="${m[1] ? "c" : m[2] ? "s" : m[3] ? "k" : "f"}">${esc(m[0])}</span>`; last = m.index + m[0].length; }
  return out + esc(code.slice(last));
};
document.querySelectorAll(".code").forEach(box => {
  const pres = [...box.querySelectorAll("pre")], head = document.createElement("header"); let cur = 0;
  pres.forEach((p, i) => { p.tabIndex = 0; p.raw = p.textContent; p.innerHTML = `<code>${paint(p.raw)}</code>`; const b = document.createElement("button"); b.type = "button"; b.textContent = p.dataset.lang; b.onclick = () => show(i); head.append(b); });
  const copy = document.createElement("button"); copy.type = "button"; copy.className = "copy"; copy.textContent = "Copy"; head.append(copy);
  copy.onclick = async () => { await navigator.clipboard.writeText(pres[cur].raw); copy.textContent = "Copied"; setTimeout(() => (copy.textContent = "Copy"), 1600); };
  const show = i => { cur = i; pres.forEach((p, k) => (p.hidden = k !== i)); [...head.children].slice(0, pres.length).forEach((b, k) => b.setAttribute("aria-pressed", k === i)); };
  box.prepend(head); show(0);
});

// ---- live console ----
$("t-go").onclick = async () => {
  const fn = $("t-fn").value, a = $("t-a").value.trim(), out = $("t-out");
  if (!isAddress(a)) { out.textContent = "That isn’t a full Stellar address. It starts with G or C and has 56 characters."; return; }
  out.textContent = "Reading the contract…"; const t0 = performance.now();
  try {
    const r = await read(IDS.trust, fn, addr(a)), ms = Math.round(performance.now() - t0);
    const means = fn === "hops" ? hopText(Number(r)) : fn === "is_trusted" ? (r ? "Trusted" : "Not trusted") : `${r.length} account${r.length === 1 ? "" : "s"}`;
    out.textContent = `${fn}(${NAMES[a] ?? a.slice(0, 4) + "…" + a.slice(-4)}) = ${Array.isArray(r) ? "[" + r.map(x => `\n  ${x}`).join(",") + (r.length ? "\n]" : "]") : r}\n${means}. Answered by testnet in ${ms} ms.`;
  } catch (e) { out.textContent = offline(e) ? "Stellar testnet can’t be reached right now. Try again in a minute." : "The contract refused: " + (e.message ?? e); }
};

// ---- playground ----
const PEOPLE = ["Ana", "Ben", "Cai", "Dev", "Eli", "Bot 1", "Bot 2", "Bot 3"], SEEDS = ["Ana", "Ben"];
const PAIRS = [["Ana", "Cai"], ["Ben", "Cai"], ["Ana", "Dev"], ["Cai", "Dev"], ["Cai", "Eli"], ["Dev", "Eli"], ["Bot 1", "Bot 2"], ["Bot 2", "Bot 3"], ["Bot 3", "Bot 1"], ["Eli", "Bot 1"], ["Dev", "Bot 1"]];
const START = [0, 1, 6, 7, 8], view = new OrbitView($("play"), { theme: "sky" }); let on = new Set(START), before;
const list = names => (names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names.at(-1));
function play() {
  const edges = [...on].map(i => PAIRS[i]), h = trust(PEOPLE, SEEDS, edges);
  view.set(PEOPLE.map(n => ({ id: n, label: n, hops: h[n], bot: n.startsWith("Bot") })), edges);
  $("chips").innerHTML = PAIRS.map(([a, b], i) => `<button type="button" data-i="${i}" aria-pressed="${on.has(i)}">${a} vouches for ${b}</button>`).join("");
  const up = before ? PEOPLE.filter(n => before[n] < 0 && h[n] >= 0) : [], down = before ? PEOPLE.filter(n => before[n] >= 0 && h[n] < 0) : [];
  $("play-say").textContent = up.length ? `${list(up)} ${up.length > 1 ? "are" : "is"} now trusted.` : down.length ? `${list(down)} dropped out.` : before ? "Nobody’s status changed." : `Ana and Ben are seeds. Cai has two vouches, so Cai is trusted.`;
  before = h;
}
$("chips").onclick = e => { const i = e.target.dataset?.i; if (i == null) return; const k = Number(i); on.has(k) ? on.delete(k) : on.add(k); play(); $("chips").querySelector(`[data-i="${k}"]`).focus({ preventScroll: true }); };
$("play-reset").onclick = () => { on = new Set(START); before = null; play(); };
play();

// ---- the flight path: a planet that travels along the sections as you scroll ----
const links = [...document.querySelectorAll("#toc .leg a")], sections = links.map(a => document.querySelector(a.hash)), ship = $("ship"), still = matchMedia("(prefers-reduced-motion:reduce)").matches;
let stops = [], tops = [], queued = false;
const measure = () => { const x0 = ship.parentElement.getBoundingClientRect().left; stops = links.map(a => { const r = a.getBoundingClientRect(); return r.left + r.width / 2 - x0; }); tops = sections.map(s => s.getBoundingClientRect().top + scrollY - 200); fly(); };
function fly() {
  queued = false;
  const atEnd = scrollY + innerHeight > document.documentElement.scrollHeight - 40, y = scrollY;
  let k = 0; tops.forEach((t, i) => { if (t <= y) k = i; }); if (atEnd) k = links.length - 1;
  const next = Math.min(k + 1, links.length - 1), part = atEnd || next === k ? 0 : Math.min(1, Math.max(0, (y - tops[k]) / (tops[next] - tops[k])));
  ship.style.transform = `translateX(${stops[k] + (still ? 0 : (stops[next] - stops[k]) * part)}px)`;
  links.forEach((a, i) => { a.classList.toggle("on", i === k); a.classList.toggle("past", i <= k); i === k ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"); });
  $("toc").dataset.now = links[k].textContent;
}
addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(fly); } }, { passive: true });
new ResizeObserver(measure).observe(document.body); document.fonts.ready.then(measure);

// ---- find: every section, function, error and event ----
const INDEX = links.map((a, i) => ({ name: a.textContent, kind: a.closest(".leg").firstElementChild.textContent, el: sections[i] }));
for (const [id, kind] of [["api", "Function"], ["errors", "Error"], ["events", "Event"]]) document.querySelectorAll(`#${id} .tbl tr`).forEach(tr => { const cell = tr.children[id === "errors" ? 1 : 0], owner = tr.closest(".row2").querySelector("h3")?.textContent; cell?.querySelectorAll("code").forEach(c => INDEX.push({ name: c.textContent, kind: owner ? `${kind}, ${owner}` : kind, el: tr })); });
const finder = $("finder"), q = $("find-q"); let hits = [], pick = 0;
const go = h => { finder.close(); h.el.scrollIntoView({ behavior: still ? "auto" : "smooth", block: h.el.tagName === "TR" ? "center" : "start" }); if (h.el.tagName === "TR" && !still) h.el.animate([{ background: "#FFDA1F" }, { background: "transparent" }], { duration: 2200 }); };
function search() {
  const t = q.value.trim().toLowerCase(); hits = INDEX.filter(h => (t ? (h.name + " " + h.kind).toLowerCase().includes(t) : h.el.tagName === "SECTION")).slice(0, 40); pick = 0;
  $("find-list").innerHTML = hits.map((h, i) => `<li><a href="#${h.el.closest("section").id}" data-i="${i}">${esc(h.name)}<small>${esc(h.kind)}</small></a></li>`).join("") || "<li><p>Nothing here has that name. Try a shorter word.</p></li>"; mark();
}
const mark = () => $("find-list").querySelectorAll("a").forEach((a, i) => { a.classList.toggle("on", i === pick); if (i === pick) a.scrollIntoView({ block: "nearest" }); });
const openFinder = () => { q.value = ""; finder.showModal(); search(); q.focus(); };
$("find").onclick = openFinder; q.oninput = search;
q.onkeydown = e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); pick = Math.max(0, Math.min(hits.length - 1, pick + (e.key === "ArrowDown" ? 1 : -1))); mark(); } else if (e.key === "Enter" && hits[pick]) { e.preventDefault(); go(hits[pick]); } };
$("find-list").onclick = e => { const a = e.target.closest("a"); if (a) { e.preventDefault(); go(hits[a.dataset.i]); } };
finder.onclick = e => { if (e.target === finder) finder.close(); };
addEventListener("keydown", e => { if (e.key === "/" && !finder.open && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); openFinder(); } });

// ---- clips play only while you can see them ----
const clips = new IntersectionObserver(es => es.forEach(({ target: v, isIntersecting }) => { if (isIntersecting && !still) v.play().catch(() => {}); else v.pause(); }), { threshold: 0.35 });
document.querySelectorAll(".clip video").forEach(v => { if (still) v.controls = true; clips.observe(v); });
