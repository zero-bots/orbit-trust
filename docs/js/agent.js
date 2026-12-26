// The Agent tab: put test money in an Agent Wallet contract, play the agent, and see which rule stops it.
import { addr, contractError, ERRORS, i128, IDS, isAddress, NAMES, read, submit, txLink, u32, XLM } from "./chain.js";
import { onNetwork } from "./lab.js";
import { planet } from "./planet.js";
import { $, cap, esc, name, offline, OUT, stroops, xlm } from "./ui.js";
import { call, fund, onSigner, signer } from "./wallet.js";
import { explain, signBox } from "./pay.js";

const S = globalThis.StellarSdk, by = Object.fromEntries(Object.entries(NAMES).map(([a, n]) => [n, a]));
let id = null, agent = null, live = null;

const rules = () => { const v = ["a-one", "a-day", "a-first"].map(k => stroops($(k).value)); return v.every(Boolean) ? { max_hops: Number($("a-hops").value), per_payment: v[0], per_day: v[1], first_payment: v[2] } : null; };
const RULES = { max_hops: ["symbol", "u32"], per_payment: ["symbol", "i128"], per_day: ["symbol", "i128"], first_payment: ["symbol", "i128"] };
/** A contract struct is a map with its keys in alphabetical order. */
const rulesVal = r => S.nativeToScVal(Object.fromEntries(Object.entries(r).sort(([a], [b]) => (a < b ? -1 : 1))), { type: RULES });

/** Turns "only people I know, 5 at a time, 20 a day" into the four numbers. Plain patterns, no AI, and the person sees the result before signing. */
export function readRules(t) {
  t = t.toLowerCase(); const out = {}, num = re => t.match(re)?.[1];
  out.day = num(/(\d+(?:\.\d+)?)\s*(?:xlm)?\s*(?:a|per|each|every|\/)\s*day/) ?? num(/daily[^\d]*(\d+(?:\.\d+)?)/);
  out.first = num(/(\d+(?:\.\d+)?)\s*(?:xlm)?\s*(?:the )?first/) ?? num(/first[^\d]*(\d+(?:\.\d+)?)/);
  out.one = num(/(\d+(?:\.\d+)?)\s*(?:xlm)?\s*(?:at a time|(?:a|per|each|every)\s*(?:payment|time|purchase))/) ?? num(/(?:max|at most|up to|no more than)\s*(\d+(?:\.\d+)?)(?!\s*(?:xlm)?\s*(?:a|per|each|\/)\s*day|\s*hops?)/);
  out.hops = num(/(\d)\s*hops?/) ?? (/seeds only|only seeds/.test(t) ? "0" : /close|well|friends|directly/.test(t) ? "1" : /know|trust/.test(t) ? "2" : undefined);
  return out;
}
const item = (state, text, detail, hash) => { const li = document.createElement("li"), link = hash && txLink(hash); li.innerHTML = `<i class="dot ${state === "ok" ? "" : state}"></i><span>${esc(text)}${detail ? `<small>${esc(detail)}</small>` : ""}</span>${link ? `<a href="#t=${hash}" ${state === "ok" && /paid/.test(text) ? "" : `data-x="${link}"`}>${/paid/.test(text) ? "Receipt" : "View"}</a>` : ""}`; const x = li.querySelector("[data-x]"); if (x) Object.assign(x, { href: x.dataset.x, target: "_blank", rel: "noopener" }); if ($("a-feed").dataset.fresh) { $("a-feed").innerHTML = ""; delete $("a-feed").dataset.fresh; } $("a-feed").prepend(li); return li; };

async function refresh() {
  const [st, spent, left] = await Promise.all([read(id, "state"), read(id, "spent_today"), read(XLM, "balance", addr(id))]); live = st;
  const day = Number(st.rules.per_day), used = Math.min(1, Number(spent) / day);
  $("a-state").innerHTML = `<div class="purse ${st.paused ? "paused" : ""}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" fill="none" stroke="rgba(200,196,255,.25)" stroke-width="12"/><circle cx="60" cy="60" r="50" fill="none" stroke="#FFDA1F" stroke-width="12" stroke-linecap="round" pathLength="1" stroke-dasharray="${used} 1" transform="rotate(-90 60 60)"/><g transform="translate(60 60)"><path d="M-17-10h34v20a7 7 0 0 1-7 7h-20a7 7 0 0 1-7-7zM0-10v-11M-8 1h.1M8 1h.1" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g></svg><div><b>${xlm(left)} test XLM</b><span>${st.paused ? "Paused by you" : `${xlm(spent)} of ${xlm(st.rules.per_day)} spent today`}</span><a href="https://stellar.expert/explorer/testnet/contract/${id}" target="_blank" rel="noopener">Its contract</a></div></div>`;
  $("a-pause").textContent = st.paused ? "Let the agent pay again" : "Pause everything";
  $("a-play").hidden = $("a-owner").hidden = false; $("a-make").textContent = "Save the new rules";
}
const busy = b => $("v-agent").querySelectorAll("button").forEach(x => (x.disabled = b));
async function run(text, f) { busy(true); const li = item("wait", text); try { const r = await f(); li.remove(); item("ok", r.text ?? text, r.detail, r.hash); await refresh(); return true; } catch (e) { li.remove(); const n = contractError(e); item(n ? "refused" : "error", (n ? text.replace("Agent paid", "Agent tried to pay") : text) + (n ? ": refused" : ""), n ? cap(ERRORS.wallet[n] ?? `error #${n}`) + ". Nothing was signed or sent" : explain(e, "wallet")); return false; } finally { busy(false); } }

async function make() {
  const r = rules(); if (!r) { $("a-say").textContent = "Every limit must be a number above zero."; return; } $("a-say").textContent = "";
  if (id) return run("You changed the rules", () => call(id, "set_rules", rulesVal(r)));
  busy(true); const li = item("wait", "Making the agent’s key and your wallet contract…");
  try {
    agent = S.Keypair.random();
    const wasm = new Uint8Array(await (await fetch("wasm/orbit_wallet.wasm")).arrayBuffer()), hash = new Uint8Array(await crypto.subtle.digest("SHA-256", wasm));
    await fund(agent.publicKey());
    if (!(await onNetwork(hash))) await submit(signer.address, S.Operation.uploadContractWasm({ wasm }), signer.sign);
    const made = await submit(signer.address, S.Operation.createCustomContract({ address: new S.Address(signer.address), wasmHash: hash, salt: crypto.getRandomValues(new Uint8Array(32)), constructorArgs: [addr(signer.address), addr(agent.publicKey()), addr(XLM), addr(IDS.trust), rulesVal(r)] }), signer.sign);
    const made_id = S.scValToNative(made.value); li.remove(); item("ok", "You made an Agent Wallet with your rules", null, made.hash);
    const { hash: h } = await call(XLM, "transfer", addr(signer.address), addr(made_id), i128(300000000n)); id = made_id; item("ok", "You put in 30 test XLM", null, h); await refresh();
  } catch (e) { li.remove(); item("error", "That didn’t work", offline(e) ? OUT : String(e.message ?? e).slice(0, 160)); } finally { busy(false); }
}
const pay = (to, amount) => run(`Agent paid ${xlm(amount)} to ${name(to)}`, () => submit(agent.publicKey(), new S.Contract(id).call("pay", addr(to), i128(amount)), async tx => { tx.sign(agent); return tx; }));

export function mountAgent() {
  signBox($("a-sign"));
  const ready = () => { $("a-make").disabled = !signer.address; }; onSigner(ready); ready();
  $("a-make").onclick = make;
  $("a-words").oninput = e => { const r = readRules(e.target.value); for (const [k, el] of [["one", "a-one"], ["day", "a-day"], ["first", "a-first"], ["hops", "a-hops"]]) if (r[k] !== undefined) { $(el).value = k === "hops" ? Math.min(4, r[k]) : r[k]; $(el).classList.remove("set"); void $(el).offsetWidth; $(el).classList.add("set"); } };
  $("a-to").innerHTML = ["bob", "carol", "bot 1"].map(n => `<option value="${by[n]}">${cap(n)}</option>`).join("") + `<option value="">Another address</option>`;
  $("a-to").onchange = e => { $("a-other").hidden = !!e.target.value; };
  const target = () => { const t = $("a-to").value || $("a-other").value.trim(); if (isAddress(t)) return t; $("a-say2").textContent = "Enter a full address."; };
  const sum = () => { const v = stroops($("a-amount").value); if (v) return v; $("a-say2").textContent = "Enter an amount above zero."; };
  $("a-pay").onclick = () => { $("a-say2").textContent = ""; const t = target(), v = t && sum(); if (v) pay(t, v); };
  $("a-ok").onclick = () => { $("a-say2").textContent = ""; const t = target(), v = t && sum(); if (v) run(`You approved one payment of ${xlm(v)} to ${name(t)}`, () => call(id, "approve", addr(t), i128(v))); };
  $("a-pause").onclick = () => run(live.paused ? "You let the agent pay again" : "You paused the wallet", () => call(id, "pause", S.nativeToScVal(!live.paused)));
  $("a-back").onclick = () => run("You took the rest back", async () => { const left = await read(XLM, "balance", addr(id)); return call(id, "withdraw", i128(left)); });
}
