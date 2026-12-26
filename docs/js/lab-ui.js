// The attack lab's screen. All chain work is in lab.js.
import { NET, txLink } from "./chain.js";
import { CAST, Lab } from "./lab.js";
import { OrbitView } from "./orbit-view.js";
import { esc, offline } from "./ui.js";

const PHASES = [
  { id: "start", label: "Start the lab", say: "Press start. Everything you see happens in real transactions on " + NET.name + "." },
  { id: "attack", label: "Send in the bots", say: "You and a friend are seeds. The shop and the bots are strangers." },
  { id: "bot", label: "Pay a bot", say: "The bots gave each other every vouch they could. None of it reaches a seed, so they stay outside." },
  { id: "welcome", label: "Vouch for the shop", say: "Refused by the contract. The agent still has its money." },
  { id: "shop", label: "Pay the shop", say: "Two trusted vouches brought the shop into orbit." },
  { id: "revoke", label: "Take back a vouch", say: "Paid. Now change your mind about the shop." },
  { id: "again", label: "Pay the shop again", say: "One vouch gone, and the shop fell out of orbit at once." },
  { id: "done", label: "Run it again", say: "Refused. Same shop, same agent, but the trust is gone and so is the payment." },
];

export function mountLab(root) {
  root.innerHTML = `<div class="lab"><div class="stage"><canvas role="img" aria-label="Your lab's web of trust"></canvas><p class="say" aria-live="polite"></p></div>
    <div class="panel"><div class="acts"><button class="btn sun wide" data-next></button><button class="btn wide" data-all>Play the whole attack</button></div><ul class="feed" aria-label="Transactions"></ul></div></div>
    <p class="note" style="margin-top:20px">The accounts are created in this page, funded with free test money and forgotten when you leave. The whole run is about 20 transactions and usually takes one to two minutes. A refused payment is stopped by the contract before anything is signed.</p>`;
  const view = new OrbitView(root.querySelector("canvas"), { theme: "space" });
  const say = root.querySelector(".say"), next = root.querySelector("[data-next]"), all = root.querySelector("[data-all]"), feed = root.querySelector(".feed");
  let lab, phase = 0, hops = {}, edges = [];

  const label = n => (n[0].toUpperCase() + n.slice(1)).replace(/bot(\d)/gi, (m, d) => `${m[0]}ot ${d}`).replace(/ (shop|bot)\b/g, (m, x) => (x === "shop" ? " the shop" : m));
  const draw = () => view.set(CAST.map(n => ({ id: n, label: label(n), hops: hops[n] ?? -1, bot: n.startsWith("bot") })), edges);
  const sync = async () => { [hops, edges] = await Promise.all([lab.hops(), lab.vouches()]); draw(); };
  const show = () => { say.textContent = PHASES[phase].say; next.textContent = PHASES[phase].label; };
  const empty = () => { feed.innerHTML = `<li><i class="dot" style="opacity:.3"></i><span>Your transactions will appear here, each with a link to the explorer.</span></li>`; };
  const row = e => {
    if (e.id === 1) feed.innerHTML = "";
    let li = feed.querySelector(`[data-id="${e.id}"]`);
    if (!li) { li = document.createElement("li"); li.dataset.id = e.id; feed.prepend(li); }
    const link = e.hash && txLink(e.hash), text = label(e.text);
    li.innerHTML = `<i class="dot ${e.state === "ok" ? "" : e.state}"></i><span>${esc(text)}${e.state === "refused" ? ": refused" : ""}${e.detail ? `<small>${esc(e.detail)}</small>` : ""}</span>${link ? `<a href="${link}" target="_blank" rel="noopener">View</a>` : `<small>${e.state === "ok" && e.ms ? (e.ms / 1000).toFixed(1) + " s" : ""}</small>`}`;
  };
  const RUN = {
    async start() { lab = new Lab(row); hops = {}; edges = []; draw(); say.textContent = "Creating accounts and deploying two contracts…"; await lab.setup(); await sync(); },
    async attack() { say.textContent = "Bots are vouching for each other…"; await lab.attack(); await sync(); },
    async bot() { view.pay("agent", "bot1", false); await lab.tryPay("bot1"); },
    async welcome() { say.textContent = "You and your friend are vouching for the shop…"; await lab.welcome(); await sync(); },
    async shop() { const ok = await lab.tryPay("shop"); view.pay("agent", "shop", ok); },
    async revoke() { await lab.unvouch("friend", "shop"); await sync(); },
    async again() { view.pay("agent", "shop", false); await lab.tryPay("shop"); },
    async done() { phase = -1; empty(); hops = {}; edges = []; draw(); },
  };
  const busy = b => { next.disabled = all.disabled = b; };
  async function step() {
    busy(true);
    try { await RUN[PHASES[phase].id](); phase++; show(); return true; } catch (e) {
      console.warn(e);
      say.textContent = offline(e) ? "Stellar testnet or Friendbot can't be reached from here right now. Try again in a minute." : "A transaction didn't go through. Testnet gets busy; start a new run.";
      phase = 0; next.textContent = "Start again"; return false;
    } finally { busy(false); }
  }
  next.onclick = step;
  all.onclick = async () => {
    if (PHASES[phase].id === "done") await step();
    while (PHASES[phase].id !== "done") { if (!(await step())) return; busy(true); await new Promise(f => setTimeout(f, 1700)); busy(false); }
  };
  empty(); show(); draw();
}
