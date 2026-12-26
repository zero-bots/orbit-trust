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

// ---- table of contents ----
const links = [...document.querySelectorAll("#toc a")], sections = links.map(a => document.querySelector(a.hash));
const spy = () => { let k = 0; sections.forEach((s, i) => { if (s.getBoundingClientRect().top < 180) k = i; }); if (scrollY + innerHeight > document.body.scrollHeight - 40) k = links.length - 1; if (links[k].classList.contains("on")) return; links.forEach((a, i) => a.classList.toggle("on", i === k)); const t = $("toc"), l = links[k]; t.scrollTo(t.scrollWidth > t.clientWidth ? { left: l.offsetLeft - 60 } : { top: l.offsetTop - t.clientHeight / 2 }); };
addEventListener("scroll", spy, { passive: true }); spy();
