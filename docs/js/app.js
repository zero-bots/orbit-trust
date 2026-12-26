import { addr, contractError, ERRORS, graph, IDS, isAccount, isAddress, NAMES, NET, read, server, short, txLink, u32 } from "./chain.js";
import { mountAgent } from "./agent.js";
import { check, mountCheck } from "./check.js";
import { mountLab } from "./lab-ui.js";
import { OrbitView } from "./orbit-view.js";
import { mountPay, openPay, receipt, signBox } from "./pay.js";
import { planet } from "./planet.js";
import { qr } from "./qr.js";
import { EVENTS, GRAPH, RECORDED_ON } from "./recorded.js";
import { trust } from "./rules.js";
import { $, cap, copy, esc, hopText, name, offline, OUT, twin, who, xlm } from "./ui.js";
import { call, onSigner, signer } from "./wallet.js";

const S = globalThis.StellarSdk;
const byName = Object.fromEntries(Object.entries(NAMES).map(([a, n]) => [n, a]));
let known = GRAPH.nodes.map(n => ({ id: n.id, hops: n.hops })), view;

// ---- tabs: the hash is the tab. a=address (a result), r=address,amount,note (a payment link), t=hash (a receipt), v=address (an invite) ----
const TABS = ["check", "batch", "pay", "agent", "web", "lab", "you"], HOME = { a: "check", r: "pay", t: "pay", v: "you" }, opened = {};
function route() {
  const h = location.hash.slice(1), [, k, arg] = h.match(/^([artv])=(.*)$/) ?? [], tab = k ? HOME[k] : TABS.includes(h) ? h : "check", nav = tab === "batch" ? "check" : tab;
  TABS.forEach(t => { $("v-" + t).hidden = t !== tab; });
  document.querySelectorAll(".tab").forEach(t => (t.hash === "#" + nav ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current")));
  if (!opened[tab]) { opened[tab] = true; ({ web: loadWeb, lab: () => mountLab($("lab-root")), you: loadPoll, agent: mountAgent, pay: mountPay })[tab]?.(); }
  if (k === "a" && isAddress(arg)) { $("q").value = arg; check(arg, known.map(n => n.id)); }
  if (tab === "pay") k === "t" ? receipt(arg) : openPay(k === "r" ? arg : null);
  if (k === "v" && isAccount(arg)) { $("to").value = arg; $("status").textContent = `${short(arg)} asks you to vouch. Do it only if you know this person. Choose an account to start.`; }
  scrollTo(0, 0);
}
addEventListener("hashchange", route);
const ask = mountCheck();
document.querySelectorAll("[data-try]").forEach(b => (b.onclick = () => ask(byName[b.dataset.try])));

// ---- check a list ----
$("sample").onclick = () => { $("many").value = Object.keys(NAMES).join("\n"); };
$("run").onclick = async () => {
  const found = [...new Set($("many").value.toUpperCase().match(/\b[GC][A-Z2-7]{55}\b/g) ?? [])], list = found.filter(isAddress).slice(0, 200), broken = found.length - found.filter(isAddress).length, max = Number($("reach").value);
  if (!list.length) { $("many-status").textContent = "No Stellar addresses found. Each one starts with G or C and has 56 characters."; return; }
  $("run").disabled = true; const rows = []; let i = 0, down = false;
  const work = async () => { while (i < list.length && !down) { const k = i++; try { rows[k] = { a: list[k], h: Number(await read(IDS.trust, "hops", addr(list[k]))) }; } catch { down = true; } $("many-status").textContent = `Checked ${rows.filter(Boolean).length} of ${list.length}`; } };
  await Promise.all([work(), work(), work(), work()]); $("run").disabled = false;
  if (down) { $("many-status").textContent = `${OUT} No result is shown, because a partial list could be mistaken for a full one.`; $("many-out").hidden = true; return; }
  const ok = rows.filter(r => r.h >= 0 && r.h <= max), all = [...list, ...known.map(n => n.id)]; rows.forEach(r => (r.twin = twin(r.a, all)));
  $("many-status").textContent = found.length > 200 + broken ? "Only the first 200 addresses were checked." : broken ? `${broken} entr${broken > 1 ? "ies look" : "y looks"} like an address but fail${broken > 1 ? "" : "s"} the checksum, so skipped.` : "";
  $("many-out").hidden = false;
  $("many-out").innerHTML = `<div class="sumline"><span><b>${ok.length}</b>pass</span><span><b>${rows.length - ok.length}</b>don’t pass</span><span><b>${rows.filter(r => r.twin).length}</b>look-alikes</span></div><ul class="people">${rows.map(r => `<li>${planet(r.a, 42)}<div class="grow"><b>${esc(name(r.a))}</b><small>${hopText(r.h)}${r.twin ? ". Looks like " + esc(short(r.twin)) + " but isn’t" : ""}</small><span class="mono">${esc(r.a)}</span></div><b>${ok.includes(r) ? "Pass" : "No"}</b></li>`).join("")}</ul><div class="row"><button class="btn solid small" id="csv">Download CSV</button><button class="btn small" id="good">Copy the ones that pass</button></div>`;
  $("csv").onclick = () => { const u = URL.createObjectURL(new Blob(["address,hops,passes,looks_like\n" + rows.map(r => [r.a, r.h, ok.includes(r), r.twin ?? ""].join(",")).join("\n")], { type: "text/csv" })); Object.assign(document.createElement("a"), { href: u, download: "orbit-trust-check.csv" }).click(); URL.revokeObjectURL(u); };
  $("good").onclick = async e => { await navigator.clipboard.writeText(ok.map(r => r.a).join("\n")); e.target.textContent = "Copied"; };
};

// ---- the web ----
async function loadWeb() {
  view ??= new OrbitView($("graph"), { theme: "sky" });
  let g, live = true; try { g = await graph(); } catch { g = GRAPH; live = false; }
  known = g.nodes; const edges = g.nodes.flatMap(n => n.vouchers.map(v => [v, n.id])), draw = (hops, list) => view.set(g.nodes.map(n => ({ id: n.id, label: name(n.id), hops: hops[n.id], bot: /^bot/.test(who(n.id)) })), list);
  const now = Object.fromEntries(g.nodes.map(n => [n.id, n.hops])); draw(now, edges); preview(g, edges, now, draw);
  $("web-sum").textContent = `${g.trusted} of ${g.members} accounts are trusted. The named ones are test accounts from our scripted run, not real users.`;
  $("web-src").className = "source " + (live ? "live" : "rec"); $("web-src").textContent = live ? "Live from " + NET.name : `Recorded on Stellar testnet, ${RECORDED_ON}`;
  $("members").innerHTML = [...g.nodes].sort((a, b) => (a.hops < 0) - (b.hops < 0) || a.hops - b.hops).map(n => `<li>${planet(n.id, 42)}<div class="grow"><b>${esc(name(n.id))}</b><small>${hopText(n.hops)}</small></div>${n.hops > 0 ? `<button class="link" data-if="${esc(n.id)}">What if</button>` : ""}<a href="#a=${esc(n.id)}">Check</a></li>`).join("");
  loadEvents();
}
/** What if someone took a vouch back, how the recorded web grew, and the web as a picture. All of it is drawn here, nothing is sent. */
function preview(g, edges, now, draw) {
  const ids = g.nodes.map(n => n.id), seeds = ids.filter(a => now[a] === 0), say = $("if-say"), first = say.textContent; let playing = 0;
  const reset = () => { playing++; draw(now, edges); say.textContent = first; $("replay").textContent = "Replay how it grew"; };
  $("members").onclick = e => {
    const a = e.target.dataset.if; if (!a) return; playing++;
    if (e.target.textContent === "Undo") { e.target.textContent = "What if"; return reset(); }
    $("members").querySelectorAll("[data-if]").forEach(b => (b.textContent = "What if")); e.target.textContent = "Undo";
    const from = g.nodes.find(n => n.id === a).vouchers.find(v => now[v] >= 0), left = edges.filter(([x, y]) => !(x === from && y === a)), h = trust(ids, seeds, left), out = ids.filter(x => now[x] >= 0 && h[x] < 0);
    draw(h, left); say.innerHTML = `<b>If ${esc(name(from))} took back the vouch for ${esc(name(a))}:</b> ${out.length ? `${out.map(x => esc(name(x))).join(" and ")} would no longer be trusted.` : "nobody would fall out, because enough other vouches remain."}`;
  };
  $("replay").onclick = async () => {
    if ($("replay").textContent === "Stop") return reset(); const mine = ++playing; $("replay").textContent = "Stop"; let list = []; draw(trust(ids, seeds, []), []);
    for (const ev of EVENTS) {
      const m = ev.ok && ev.text.match(/^(\w+) (vouches for|unvouches) (\w+)/); if (!m) continue; const id = s => byName[s.replace(/bot(\d)/, "bot $1")], pair = [id(m[1]), id(m[3])];
      await new Promise(f => setTimeout(f, 1300)); if (mine !== playing) return;
      list = m[2] === "unvouches" ? list.filter(([x, y]) => x !== pair[0] || y !== pair[1]) : [...list, pair]; draw(trust(ids, seeds, list), list); say.textContent = `${RECORDED_ON}: ${cap(ev.text.replace(/bot(\d)/g, "bot $1"))}.`;
    }
    await new Promise(f => setTimeout(f, 2500)); if (mine === playing) reset();
  };
  $("poster").onclick = () => {
    const c = Object.assign(document.createElement("canvas"), { width: 1200, height: 1200 }), x = c.getContext("2d"), src = $("graph"); x.fillStyle = "#C9D4FF"; x.fillRect(0, 0, 1200, 1200);
    const side = Math.min(src.width, src.height); x.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 100, 150, 1000, 1000);
    x.fillStyle = "#15123F"; x.textAlign = "center"; x.font = '700 62px "Space Grotesk"'; x.fillText("The web of trust", 600, 120); x.font = '500 28px "Space Grotesk"'; x.fillText("orbit.zerobots.network", 600, 1160);
    Object.assign(document.createElement("a"), { href: c.toDataURL("image/png"), download: "orbit-trust-web.png" }).click();
  };
}
const line = (text, bad, right) => `<li><i class="dot ${bad ? "refused" : ""}" style="margin:0"></i><div class="grow">${text}</div>${right}</li>`;
function describe(ev) {
  const t = ev.topic.map(x => S.scValToNative(x)), d = S.scValToNative(ev.value) ?? {}, a = t[1] && name(t[1]);
  switch (t[0]) {
    case "vouched": return `${a} vouched for ${name(d.to)}`;
    case "unvouched": return `${a} took back a vouch for ${name(d.to)}`;
    case "trusted": return `${a} became trusted, ${d.hops} hop${d.hops === 1 ? "" : "s"} from a seed`;
    case "untrusted": return `${a} is no longer trusted`;
    case "claimed": return `${a} claimed ${Number(d.amount) / 1e7} test XLM`;
    case "paid": return `Trust Pay sent ${xlm(d.amount)} test XLM to ${name(t[2])}`;
    case "spent": return `An agent paid ${xlm(d.amount)} test XLM to ${a}${d.hops < 0 ? ", a stranger its owner approved" : ""}`;
    case "approved": return `An owner approved one payment to ${a}`;
    case "changed": return `An owner ${d.state.paused ? "paused an agent wallet" : "updated an agent wallet"}`;
    case "voted": return `${a} voted`;
    case "withdrawn": return `The admin withdrew ${Number(d.amount) / 1e7} test XLM`;
    default: return cap(String(t[0]).replace("_", " "));
  }
}
async function loadEvents() {
  let all = [];
  try {
    const { oldestLedger, latestLedger } = await server.getHealth(), filters = [{ type: "contract", contractIds: Object.values(IDS) }]; let cursor;
    for (let i = 0; i < 15; i++) { // the RPC scans at most 10,000 ledgers per call
      const r = await server.getEvents(cursor ? { cursor, filters, limit: 100 } : { startLedger: oldestLedger + 1, filters, limit: 100 });
      all = all.concat(r.events).slice(-100); cursor = r.cursor;
      if (r.events.length < 100 && Number(BigInt(cursor.split("-")[0]) >> 32n) >= latestLedger) break;
    }
  } catch { all = []; }
  const link = h => `<a href="${NET.explorer}/tx/${h}" target="_blank" rel="noopener">View</a>`;
  if (all.length) { $("act-src").textContent = "Live events from the last days."; $("events").innerHTML = all.reverse().map(e => line(esc(describe(e)), /untrusted/.test(e.topic[0]?.toString()), link(esc(e.txHash)))).join(""); return; }
  $("act-src").textContent = `No recent events on the network, which only keeps about a week. This is our scripted run of ${RECORDED_ON}.`;
  $("events").innerHTML = EVENTS.map(e => line(esc(cap(e.text)) + (e.ok ? "" : ": refused"), !e.ok, e.tx ? link(e.tx) : `<small>error #${e.code}</small>`)).join("");
}

// ---- your account ----
async function loadPoll() {
  try { const [q, o, r] = await Promise.all(["question", "options", "results"].map(f => read(IDS.poll, f))); $("question").textContent = `${q} So far: ${o.map((x, i) => `${x} ${r[i]}`).join(", ")}.`; $("opt").innerHTML = o.map((x, i) => `<option value="${i}">${esc(x)}</option>`).join(""); } catch { $("question").textContent = OUT; }
}
async function loadMe() {
  const me = signer.address, [h, given, got] = await Promise.all([read(IDS.trust, "hops", addr(me)).then(Number), read(IDS.trust, "vouched_for", addr(me)), read(IDS.trust, "vouchers", addr(me))]);
  const hs = await Promise.all(got.map(v => read(IDS.trust, "hops", addr(v)).then(Number))), good = Math.min(2, hs.filter(x => x >= 0 && x < 4).length);
  $("me").innerHTML = `<div class="result ${h < 0 ? "no" : h ? "ok" : "seed"}" style="margin:0">${planet(me, 120)}<div><h2>${hopText(h)}</h2><p>${h < 0 ? "Ask two trusted people to vouch for you." : "Contracts that use Orbit Trust will accept you."} You’ve used ${given.length} of 3 vouches.</p>${h === 0 ? "" : `<div class="meter"><i class="${good > 0 ? "on" : ""}"></i><i class="${good > 1 ? "on" : ""}"></i><span>${good} of 2 trusted vouches</span></div>`}<p class="mono">${esc(me)}</p></div></div>`;
  const url = `${location.origin}${location.pathname}#v=${me}`; $("invite").innerHTML = `<div class="card">${qr(url)}<div><b>Vouch for me</b><p class="mono">${short(me)}</p>${planet(me, 64)}</div></div><div class="row"><button class="btn small solid" id="inv">Copy the link</button></div>`; $("inv").onclick = e => copy(url, e.target, "Link copied");
}
signBox($("y-sign"));
onSigner(async () => { $("connect-box").hidden = true; $("mine").hidden = false; if (!location.hash.startsWith("#v=")) $("status").textContent = ""; try { await loadMe(); } catch { $("status").textContent = OUT; } });
async function act(c, fn, args, doing, done) {
  $("status").textContent = `${doing}${signer.kind === "varial" ? " Confirm it in your wallet." : ""}`;
  try { const { hash } = await call(IDS[c], fn, ...args); $("status").innerHTML = `${done} <a href="${txLink(hash)}" target="_blank" rel="noopener">View the transaction</a>`; loadMe(); loadPoll(); opened.web = false; } catch (e) { const n = contractError(e); $("status").textContent = n ? `Refused by the contract: ${ERRORS[c][n] ?? "error #" + n}.` : offline(e) ? OUT : "It didn’t go through: " + (e.message || e); }
}
const target = () => { const t = $("to").value.trim(); if (isAccount(t)) return t; $("status").textContent = "Enter the full address of the person, starting with G."; }, mine = () => addr(signer.address);
$("vouch").onclick = () => { const t = target(); t && act("trust", "vouch", [mine(), addr(t)], `Vouching for ${short(t)}.`, `You vouched for ${short(t)}.`); };
$("unvouch").onclick = () => { const t = target(); t && act("trust", "unvouch", [mine(), addr(t)], `Taking back your vouch for ${short(t)}.`, `You took back your vouch for ${short(t)}.`); };
$("vote").onclick = () => act("poll", "vote", [mine(), u32(Number($("opt").value))], "Voting.", "Your vote is on chain.");
$("claim").onclick = () => act("airdrop", "claim", [mine()], "Claiming.", "You claimed 1 test XLM.");
route();
