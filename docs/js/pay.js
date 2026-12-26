// The Pay tab: read the payment in plain words, sign it, keep a receipt. Also payment links, and paying a whole list at once.
import { addr, contractError, ERRORS, i128, IDS, isAddress, NAMES, NET, read, server, short, txLink, u32, XLM } from "./chain.js";
import { lookup } from "./check.js";
import { planet } from "./planet.js";
import { qr, scan } from "./qr.js";
import { addPayment, payments, people } from "./store.js";
import { $, cap, cell, copy, download, esc, explorer, hopText, name, offline, OUT, stroops, twin, xlm } from "./ui.js";
import { call, onSigner, signer, signerName, useTestAccount, useVarial } from "./wallet.js";

const S = globalThis.StellarSdk;
const link = (kind, ...parts) => `${location.origin}${location.pathname}#${kind}=${parts.map(encodeURIComponent).join(",")}`;
const known = () => [...new Set([...Object.keys(people()), ...Object.keys(NAMES), ...payments().map(p => p.to)])];
export const explain = (e, set = "pay") => { const n = contractError(e); return n ? (ERRORS[set][n] ? `Refused by the contract: ${ERRORS[set][n]}. Nothing was signed and no money moved.` : n === 10 ? "There isn’t enough money in the account for this payment." : `Refused by the contract (error #${n}). No money moved.`) : offline(e) ? OUT : `It didn’t go through: ${e.message ?? e}`; };

/** Both ways to sign, wherever a tab needs them. */
export function signBox(root) {
  const draw = () => { root.innerHTML = signer.address ? `<p class="who">${planet(signer.address, 40)}<span>Signing with ${esc(signerName())}</span></p>` : `<div class="row" style="margin-top:0"><button class="btn solid" data-k="test">Use a test account</button><button class="btn" data-k="varial">Connect Varial</button></div><p class="status">A test account needs no wallet. It’s made in this page with free test money and forgotten when you reload.</p>`;
    root.querySelectorAll("[data-k]").forEach(b => (b.onclick = async () => { const say = root.querySelector(".status"); root.querySelectorAll("button").forEach(x => (x.disabled = true)); say.textContent = b.dataset.k === "test" ? "Making an account and asking for test money…" : "Look at your wallet."; try { await (b.dataset.k === "test" ? useTestAccount() : useVarial()); } catch (e) { say.textContent = offline(e) ? OUT : e.message; root.querySelectorAll("button").forEach(x => (x.disabled = false)); } })); };
  onSigner(draw); draw();
}

// ---- one payment ----
let plan = null, turn = 0;
async function review() {
  const to = $("p-to").value.trim(), amount = stroops($("p-amount").value), max = Number($("p-max").value), note = $("p-note").value.trim(), out = $("p-out"), mine = ++turn;
  if (!isAddress(to)) { out.innerHTML = `<div class="box">Enter the full address: it starts with G or C and has 56 characters.</div>`; return; }
  if (!amount) { out.innerHTML = `<div class="box">Enter an amount above zero, with at most 7 decimals.</div>`; return; }
  out.innerHTML = `<p class="status">Asking the contract about ${esc(name(to))}…</p>`;
  let r; try { r = await lookup(to); } catch (e) { out.innerHTML = `<div class="box">${esc(e.message)}</div>`; return; } if (mine !== turn) return;
  const ok = r.h >= 0 && r.h <= max, past = payments().filter(p => p.to === to), fake = twin(to, known()), first = !past.length, big = first && amount > 10000000n;
  plan = { to, amount, max, note };
  const facts = [
    [ok, r.h < 0 ? "Nobody trusted stands behind this address." : r.h > max ? `It’s trusted, but ${r.h} hops away. You allow ${max || "seeds only"}.` : r.h === 0 ? "It’s a seed of the web." : `${hopText(r.h)}. ${r.vouchers?.length ? "Vouched for by " + r.vouchers.map(name).join(", ") + "." : ""}`],
    [!first, first ? "You haven’t paid this address from this device before." : `You paid it ${past.length} time${past.length > 1 ? "s" : ""} before, last ${xlm(past[0].amount)} test XLM.`],
    ...(fake ? [[false, `It starts and ends like ${name(fake)}, but it’s a different account.`]] : []),
  ];
  out.innerHTML = `<div class="slip ${ok && !fake ? "" : "stop"}"><div class="hd">${planet(to, 84)}<div><small>You’re about to send</small><b>${xlm(amount)} test XLM</b><span>to ${esc(name(to))}</span></div></div><p class="mono">${esc(to)}</p>
    <ul>${facts.map(([y, t]) => `<li class="${y ? "y" : "n"}">${esc(t)}</li>`).join("")}${note ? `<li>Note: ${esc(note)}</li>` : ""}<li>The network fee is a small part of one test XLM. A sent payment can’t be undone.</li></ul>
    <div id="p-sign"></div><div class="row" id="p-go" ${signer.address ? "" : "hidden"}>${ok ? `<button class="btn sun" data-n="${amount}">Send ${xlm(amount)}</button>${big ? `<button class="btn" data-n="10000000">Send 1 first to be sure</button>` : ""}` : `<button class="btn sun" data-n="${amount}">Try anyway, and see it refused</button>`}</div><p class="status" id="p-say" role="status"></p></div>`;
  signBox($("p-sign")); out.scrollIntoView({ block: "center", behavior: "smooth" });
  $("p-go").querySelectorAll("button").forEach(b => (b.onclick = () => send(BigInt(b.dataset.n))));
}
onSigner(() => { if ($("p-go")) $("p-go").hidden = false; });
async function send(amount) {
  const { to, max, note } = plan, say = $("p-say"), buttons = $("p-go").querySelectorAll("button"); buttons.forEach(b => (b.disabled = true)); say.textContent = signer.kind === "varial" ? "Confirm it in your wallet." : "Sending…";
  try { const { hash } = await call(IDS.pay, "pay", addr(signer.address), addr(to), addr(XLM), i128(amount), u32(max)); addPayment({ hash, to, amount: String(amount), note, at: Date.now() }); location.hash = "t=" + hash; } catch (e) { say.textContent = explain(e); buttons.forEach(b => (b.disabled = false)); }
}

// ---- payment link ----
function makeLink() {
  const to = $("g-to").value.trim(), amount = $("g-amount").value.trim(), note = $("g-note").value.trim().slice(0, 80), out = $("g-out");
  if (!isAddress(to)) { out.innerHTML = `<p class="status">Enter your own full address first.</p>`; return; }
  if (amount && !stroops(amount)) { out.innerHTML = `<p class="status">The amount must be above zero, with at most 7 decimals.</p>`; return; }
  const url = link("r", to, ...(amount || note ? [amount] : []), ...(note ? [note] : []));
  out.innerHTML = `<div class="card">${qr(url)}<div><b>${amount ? `Pay ${xlm(stroops(amount))} test XLM` : "Pay me"}</b><p>${esc(note || name(to))}</p>${planet(to, 72)}</div></div><div class="row"><button class="btn solid" id="g-copy">Copy the link</button><a class="btn" href="${esc(url)}">See what the payer sees</a></div><p class="status">The payer sees who vouches for you before they pay. A scammer can copy your words, but not your vouches.</p>`;
  $("g-copy").onclick = e => copy(url, e.target, "Link copied");
}

// ---- a list ----
const LINE = /[GC][A-Z2-7]{55}/;
/** Lines with an address, an amount and maybe a name, in any order, separated by commas, tabs or semicolons. */
export function parseList(text) {
  return text.split(/\r?\n/).map((l, i) => ({ l: l.trim(), n: i + 1 })).filter(x => x.l && !(x.n === 1 && !LINE.test(x.l))).map(({ l, n }) => {
    const parts = l.split(/[,;\t]/).map(p => p.trim().replace(/^"|"$/g, "")), a = parts.find(p => /^[GC][A-Z2-7]{55}$/.test(p)), amount = parts.find(p => p !== a && stroops(p)), label = parts.find(p => p && p !== a && p !== amount) ?? "";
    return { n, a, amount: amount ? stroops(amount) : null, label, bad: !a || !isAddress(a) ? "No valid address" : !amount ? "No valid amount" : "" };
  });
}
async function checkList() {
  const rows = parseList($("m-list").value), out = $("m-out"), max = Number($("m-max").value);
  if (!rows.length) { out.innerHTML = `<p class="status">Add one line per person: address, amount, name.</p>`; return; }
  if (rows.length > 20) { out.innerHTML = `<p class="status">One transaction can pay 20 people. This list has ${rows.length} lines, so split it.</p>`; return; }
  out.innerHTML = `<p class="status">Checking ${rows.length}…</p>`;
  try { await Promise.all(rows.map(async r => { if (!r.bad) r.h = Number(await read(IDS.trust, "hops", addr(r.a))); })); } catch (e) { out.innerHTML = `<p class="status">${offline(e) ? OUT : esc(e.message)}</p>`; return; }
  const book = Object.entries(people());
  rows.forEach((r, i) => {
    if (r.bad) return; const moved = r.label && book.find(([a, p]) => a !== r.a && p.name.toLowerCase() === r.label.toLowerCase()), fake = twin(r.a, known());
    r.bad = r.h < 0 ? "Not trusted" : r.h > max ? `${r.h} hops away, over your limit` : rows.findIndex(x => x.a === r.a) < i ? "Listed twice" : fake ? `Looks like ${name(fake)}, but isn’t` : "";
    if (moved) r.bad = `You saved ${moved[1].name} with another address (${short(moved[0])}). Ask them before you pay.`;
  });
  const bad = rows.filter(r => r.bad), good = rows.filter(r => !r.bad), sum = good.reduce((s, r) => s + r.amount, 0n);
  out.innerHTML = `<div class="sumline"><span><b>${good.length}</b>ready</span><span><b>${bad.length}</b>stopped</span><span><b>${xlm(sum)}</b>test XLM</span></div><ul class="people">${rows.map(r => `<li>${r.a && isAddress(r.a) ? planet(r.a, 42) : `<i class="dot refused" style="margin:0 14px"></i>`}<div class="grow"><b>${esc(r.label || (r.a ? name(r.a) : "Line " + r.n))}</b><small>${r.bad ? `Line ${r.n}: ${esc(r.bad)}` : hopText(r.h)}</small></div><b class="${r.bad ? "red" : ""}">${r.bad ? "Stopped" : xlm(r.amount)}</b></li>`).join("")}</ul>
    ${good.length ? `<div id="m-sign" style="margin-top:18px"></div><div class="row"><button class="btn solid" id="m-go" ${signer.address ? "" : "disabled"}>Pay ${good.length === rows.length ? "everyone" : `the ${good.length} ready`} in one transaction</button></div>` : ""}<p class="status" id="m-say" role="status">${bad.length && good.length ? "Stopped lines are left out. The contract checks everyone again: if one fails, nobody is paid." : ""}</p>`;
  if (!good.length) return; signBox($("m-sign")); onSigner(() => { if ($("m-go")) $("m-go").disabled = false; });
  $("m-go").onclick = async () => {
    const go = $("m-go"), say = $("m-say"); go.disabled = true; say.textContent = signer.kind === "varial" ? "Confirm it in your wallet." : "Sending…";
    const list = S.xdr.ScVal.scvVec(good.map(r => S.nativeToScVal({ amount: r.amount, to: new S.Address(r.a) }, { type: { amount: ["symbol", "i128"], to: ["symbol", "address"] } })));
    try { const { hash } = await call(IDS.pay, "pay_many", addr(signer.address), addr(XLM), list, u32(max)); good.forEach(r => addPayment({ hash, to: r.a, amount: String(r.amount), note: r.label, at: Date.now() })); location.hash = "t=" + hash; } catch (e) { say.textContent = explain(e); go.disabled = false; }
  };
}

// ---- receipt ----
/** Payments in a transaction, read from the events of Trust Pay and of agent wallets. */
export function paidIn(tx) {
  return (tx.events?.contractEventsXdr ?? []).flat().flatMap(ev => {
    const { topics, data } = ev.body.v0, t = topics.map(x => S.scValToNative(x)), d = S.scValToNative(data), by = ev.contractId && S.StrKey.encodeContract(ev.contractId.value);
    if (t[0] === "paid" && by === IDS.pay) return [{ from: t[1], to: t[2], amount: d.amount, hops: Number(d.hops) }];
    return t[0] === "spent" ? [{ from: by, to: t[1], amount: d.amount, hops: Number(d.hops), agent: true }] : [];
  });
}
export async function receipt(hash) {
  const out = $("receipt"), mine = ++turn; out.innerHTML = `<p class="status">Reading the transaction…</p>`; $("pay-forms").hidden = true;
  const back = `<div class="row"><a class="btn" href="#pay">Make another payment</a></div>`;
  if (!/^[0-9a-f]{64}$/.test(hash)) { out.innerHTML = `<div class="box">That isn’t a transaction.</div>${back}`; return; }
  let tx; try { tx = await server.getTransaction(hash); } catch { out.innerHTML = `<div class="box">${OUT}</div>${back}`; return; } if (mine !== turn) return;
  const list = tx.status === "SUCCESS" ? paidIn(tx) : [];
  if (!list.length) { out.innerHTML = `<div class="box"><h2>${tx.status === "SUCCESS" ? "This transaction has no Trust Pay payment" : tx.status === "FAILED" ? "This payment failed, and no money moved" : "Too old, or not on this network"}</h2><p>The network’s fast lookup keeps about a week. <a href="${NET.explorer}/tx/${hash}" target="_blank" rel="noopener">Open it in the explorer</a></p></div>${back}`; return; }
  const now = await Promise.all(list.map(p => read(IDS.trust, "hops", addr(p.to)).then(Number).catch(() => null))); if (mine !== turn) return;
  const total = list.reduce((s, p) => s + BigInt(p.amount), 0n), when = new Date(tx.createdAt * 1000), notes = Object.fromEntries(payments().filter(p => p.hash === hash).map(p => [p.to, p.note]));
  out.innerHTML = `<article class="ticket"><header>${planet(list[0].from, 64)}<svg viewBox="0 0 220 40" aria-hidden="true"><path d="M6 20h208" stroke="currentColor" stroke-width="2.500" stroke-dasharray="1 9" stroke-linecap="round"/><circle r="9" cy="20" fill="#FFDA1F" stroke="#15123F" stroke-width="2.500"><animate attributeName="cx" dur="2.600s" repeatCount="indefinite" values="8;212;212" keyTimes="0;.7;1"/></circle></svg>${list.length > 1 ? `<span class="stack">${list.slice(0, 3).map(p => planet(p.to, 52)).join("")}</span>` : planet(list[0].to, 64)}</header>
    <h2>${xlm(total)} test XLM paid</h2><p>${list.length > 1 ? `To ${list.length} people in one transaction` : `To ${esc(name(list[0].to))}`}, by ${list[0].agent ? "an agent wallet" : esc(name(list[0].from))}</p>
    <ul class="people">${list.map((p, i) => `<li>${planet(p.to, 42)}<div class="grow"><b>${esc(name(p.to))}</b><small>When paid: ${p.hops < 0 ? "a stranger, approved by the owner" : hopText(p.hops).toLowerCase()}${now[i] === null ? "" : now[i] === p.hops ? ". Still the same" : `. Now: ${hopText(now[i]).toLowerCase()}`}${notes[p.to] ? `. ${esc(notes[p.to])}` : ""}</small></div><b>${xlm(p.amount)}</b></li>`).join("")}</ul>
    <dl><div><dt>Date</dt><dd>${when.toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}</dd></div><div><dt>Ledger</dt><dd>${tx.ledger.toLocaleString("en")}</dd></div><div><dt>Network fee</dt><dd>${xlm(tx.resultXdr.feeCharged)} XLM</dd></div><div><dt>Transaction</dt><dd class="mono">${hash.slice(0, 8)}…${hash.slice(-8)}</dd></div></dl></article>
    <div class="row"><button class="btn solid" id="t-copy">Copy link to this receipt</button><a class="btn" href="${NET.explorer}/tx/${hash}" target="_blank" rel="noopener">Open in explorer</a><a class="btn" href="#pay">Make another payment</a></div><p class="status">Everything here is read from the chain, so anyone with the link sees the same receipt.</p>`;
  $("t-copy").onclick = e => copy(link("t", hash), e.target, "Link copied"); drawPayments();
}

function drawPayments() {
  const all = payments(); $("p-past").hidden = !all.length; if (!all.length) return;
  $("p-list").innerHTML = all.slice(0, 30).map(p => `<li>${planet(p.to, 40)}<div class="grow"><b>${esc(name(p.to))}</b><small>${new Date(p.at).toLocaleDateString("en", { day: "numeric", month: "short" })}${p.note ? ". " + esc(p.note) : ""}</small></div><b>${xlm(p.amount)}</b><a href="#t=${p.hash}">Receipt</a></li>`).join("");
  $("p-csv").onclick = () => download(["date_utc,name,address,amount_test_xlm,note,transaction", ...all.map(p => [new Date(p.at).toISOString(), name(p.to), p.to, xlm(p.amount).replace(/,/g, ""), p.note, txLink(p.hash) ?? p.hash].map(cell).join(","))].join("\n"), "orbit-trust-payments.csv");
}

/** `#pay` is the empty form; `#r=address,amount,note` fills it from a payment link. */
export function openPay(request) {
  $("receipt").innerHTML = ""; $("pay-forms").hidden = false; $("p-from").hidden = !request; drawPayments();
  if (!request) return; const [to, amount = "", note = ""] = request.split(",").map(x => { try { return decodeURIComponent(x); } catch { return ""; } });
  $("p-to").value = to; $("p-amount").value = amount; $("p-note").value = note.slice(0, 80); $("p-out").innerHTML = "";
  if (isAddress(to) && stroops(amount)) review(); else if (isAddress(to)) $("p-amount").focus();
}
export function mountPay() {
  $("p-form").onsubmit = e => { e.preventDefault(); review(); };
  $("p-scan").onclick = () => scan(t => { const m = t.match(/#r=([^\s]+)/); if (m) { location.hash = "r=" + m[1]; return true; } const a = t.match(LINE); if (a) $("p-to").value = a[0]; return !!a; });
  $("p-who").innerHTML = known().slice(0, 40).map(a => `<option value="${a}">${esc(name(a))}</option>`).join("");
  $("g-form").onsubmit = e => { e.preventDefault(); makeLink(); };
  $("m-check").onclick = checkList;
  $("m-sample").onclick = () => { const by = Object.fromEntries(Object.entries(NAMES).map(([a, n]) => [n, a])); $("m-list").value = ["bob", "carol", "alice", "bot 2"].map((n, i) => `${by[n]}, ${[3, 2, 1, 5][i]}, ${cap(n)}`).join("\n"); };
  $("m-file").onchange = async e => { const f = e.target.files[0]; if (f) { if (f.size > 200000) $("m-out").innerHTML = `<p class="status">That file is too large for a list of 20.</p>`; else { $("m-list").value = await f.text(); checkList(); } } e.target.value = ""; };
}
