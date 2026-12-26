// Live checks for the 3-minute tour: does the network answer, does every contract answer, and is it the code in this repository?
import { addr, IDS, NAMES, NET, read, server, u32 } from "./chain.js";
import { OrbitView } from "./orbit-view.js";
import { trust } from "./rules.js";
import { $, esc, offline, OUT } from "./ui.js";

const bob = Object.keys(NAMES).find(a => NAMES[a] === "bob"), bot = Object.keys(NAMES).find(a => NAMES[a] === "bot 1");
const must = (ok, text) => { if (!ok) throw new Error(text); return text; };
/** A wasm file without its "contractmetav0" sections, which only name the versions of the build tools. */
function program(buffer) {
  const b = new Uint8Array(buffer), keep = [b.slice(0, 8)]; let i = 8;
  const number = () => { let n = 0, shift = 0, x; do { x = b[i++]; n |= (x & 127) << shift; shift += 7; } while (x & 128); return n; };
  while (i < b.length) { const start = i, id = b[i++], size = number(), end = i + size; let meta = false; if (id === 0) { const len = number(); meta = new TextDecoder().decode(b.slice(i, i + len)) === "contractmetav0"; } if (!meta) keep.push(b.slice(start, end)); i = end; }
  return new Blob(keep).arrayBuffer();
}
const hex = async b => [...new Uint8Array(await crypto.subtle.digest("SHA-256", await program(b)))].map(x => x.toString(16).padStart(2, "0")).join("");
const code = async (file, id) => { const [mine, theirs] = await Promise.all([fetch(`wasm/orbit_${file}.wasm`).then(r => r.arrayBuffer()).then(hex), server.getContractWasmByContractId(id).then(hex)]); if (mine !== theirs) throw new Error(`Different code: ${theirs.slice(0, 12)}…`); return `Byte for byte the program in the repository, ${mine.slice(0, 12)}…`; };
const CHECKS = [
  ["Stellar testnet", async () => { const h = await server.getHealth(); return must(h.status === "healthy", `Ledger ${h.latestLedger.toLocaleString("en")}`); }],
  ["Orbit Trust knows Bob and not the bot", async () => { const [a, b] = await Promise.all([bob, bot].map(x => read(IDS.trust, "hops", addr(x)).then(Number))); return must(a === 1 && b === -1, `Bob: ${a} hop. Bot 1: not trusted`); }, IDS.trust],
  ["Orbit Trust runs our code", () => code("trust", IDS.trust), IDS.trust],
  ["Trust Pay would pay Bob and not the bot", async () => { const [a, b] = await Promise.all([bob, bot].map(x => read(IDS.pay, "allowed", addr(x), u32(4)))); return must(a && !b, "Bob: yes. Bot 1: no"); }, IDS.pay],
  ["Trust Pay runs our code", () => code("pay", IDS.pay), IDS.pay],
  ["Agent Wallet answers with its rules", async () => { const s = await read(IDS.wallet, "state"); return must(s.trust === IDS.trust, `${s.rules.max_hops} hops, ${Number(s.rules.per_day) / 1e7} test XLM a day`); }, IDS.wallet],
  ["Agent Wallet runs our code", () => code("wallet", IDS.wallet), IDS.wallet],
];
async function run() {
  $("again").disabled = true; $("say").textContent = "Asking the network…"; let good = 0, down = false;
  $("live").innerHTML = CHECKS.map(([t], i) => `<li id="c${i}"><i class="dot wait"></i><span>${t}<small>Waiting</small></span></li>`).join("");
  await Promise.all(CHECKS.map(async ([t, f, id], i) => { const t0 = performance.now(); let ok = true, text; try { text = await f(); good++; } catch (e) { ok = false; down ||= offline(e); text = offline(e) ? "No answer" : e.message; }
    $("c" + i).innerHTML = `<i class="dot ${ok ? "" : "refused"}"></i><span>${t}<small>${esc(text)}, ${Math.round(performance.now() - t0)} ms</small></span>${id ? `<a href="${NET.explorer}/contract/${id}" target="_blank" rel="noopener">View</a>` : ""}`; }));
  $("say").textContent = good === CHECKS.length ? `All ${good} checks passed just now, from your browser.` : down ? OUT : `${good} of ${CHECKS.length} checks passed.`; $("again").disabled = false;
}
$("again").onclick = run; run();
// measured on testnet, 26 Dec 2026: fee_charged of the linked transactions
const FEES = [
  ["Vouch for someone",279519,"d2999ce658621ed81fe6636bfa7e41a531190f038c0e2a511a7dceda26ee403e"],
  ["Take a vouch back",9529,"a53c2a482f3861f76c6bdb0554369f59d95e2300d38672e653d0c4ab27f9e6ff"],
  ["Pay one person",66518,"40e8e80688d98b91eac0548744886968e20fab46e93daac13487c85992b5603d"],
  ["Pay two people at once",13855,"ee9beb2e1567311c9a38015819770fd5531729dfc0cb2bbeca380927a1c99ff4"],
  ["Agent pays",12083,"1b9a102b5a2e4e357ef3ccd5bdf4ca84d3127825c4f069aa377e7fe1a7b446f7"],
  ["Pause an agent",4631,"08b8ae43cf281a2f56f97057e9e858683fb45510662ba62a05ef343ad924b86e"],
];
const most = Math.max(...FEES.map(f => f[1]));
$("fees").innerHTML = FEES.map(([t, fee, tx]) => `<div><span>${t}</span><i style="width:${(fee / most) * 100}%"></i><a href="${NET.explorer}/tx/${tx}" target="_blank" rel="noopener">${(fee / 1e7).toFixed(4)}</a></div>`).join("");
// the first stop, drawn with the contract's rules: a shop with two vouches and three bots with only each other
const cast = ["You", "Friend", "Shop", "Bot 1", "Bot 2", "Bot 3"], edges = [["You", "Shop"], ["Friend", "Shop"], ["Bot 1", "Bot 2"], ["Bot 2", "Bot 3"], ["Bot 3", "Bot 1"], ["Bot 1", "Bot 3"]], h = trust(cast, ["You", "Friend"], edges);
const view = new OrbitView($("t-orbit"), { theme: "space" }); view.set(cast.map(n => ({ id: n, label: n, hops: h[n], bot: n.startsWith("Bot") })), edges);
let k = 0; setInterval(() => (k++ % 2 ? view.pay("You", "Shop", true) : view.pay("You", "Bot 1", false)), 2600);
