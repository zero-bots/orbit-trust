// The Check tab: one address, and everything the app can say about it.
import { addr, IDS, isAddress, NET, read, short } from "./chain.js";
import { diff, planet } from "./planet.js";
import { GRAPH, RECORDED_ON } from "./recorded.js";
import { scan } from "./qr.js";
import { addCheck, ago, checks, clearAll, flag, forgetPerson, people, savePerson } from "./store.js";
import { $, cap, copy, esc, explorer, gauge, hopText, name, offline, OUT, twin } from "./ui.js";

/** hops and vouchers from the contract; the recorded run is the fallback for the test accounts only. */
export async function lookup(a) {
  try { const [h, vouchers] = await Promise.all([read(IDS.trust, "hops", addr(a)), read(IDS.trust, "vouchers", addr(a))]); return { h: Number(h), vouchers, live: true }; } catch (e) {
    const n = GRAPH.nodes.find(x => x.id === a); if (n) return { h: n.hops, vouchers: n.vouchers, live: false, note: `Recorded on Stellar testnet, ${RECORDED_ON}. A live read isn’t possible right now.` };
    const old = checks().find(c => c.a === a); if (old) return { h: old.h, vouchers: null, live: false, note: `This is your last result, from ${ago(old.at)}. It will refresh when the network is back.` };
    throw new Error(offline(e) ? OUT : "The contract didn’t answer: " + (e.message ?? e));
  }
}
/** What is missing, and who could fix it. */
async function why(vouchers) {
  if (!vouchers?.length) return { text: "Nobody has vouched for this address. That doesn’t make it bad, only unknown.", need: 2, got: 0 };
  const hs = (await Promise.all(vouchers.map(v => read(IDS.trust, "hops", addr(v)).catch(() => -1)))).map(Number), good = vouchers.filter((_, i) => hs[i] >= 0 && hs[i] < 4);
  return { got: Math.min(good.length, 2), text: good.length ? `${good.map(name).join(", ")} vouched and counts. One more trusted person is needed.` : `${vouchers.length} account${vouchers.length > 1 ? "s" : ""} vouched, but none of them can be reached from a seed. That’s what a ring of bots looks like.` };
}
const verdict = h => (h < 0 ? "Not trusted" : h === 0 ? "This is a seed" : `Trusted, ${h} hop${h > 1 ? "s" : ""} away`);

let turn = 0;
export async function check(a, known) {
  const mine = ++turn; $("out").innerHTML = `<p class="status">Reading the contract…</p>`;
  let r; try { r = await lookup(a); } catch (e) { if (mine === turn) $("out").innerHTML = `<div class="box">${esc(e.message)}</div>`; return; }
  const w = r.h < 0 && r.live ? await why(r.vouchers) : null; if (mine !== turn) return;
  const { h, vouchers } = r, saved = people()[a], old = r.live ? addCheck(a, h) : null, fake = twin(a, [...known, ...Object.keys(people())]);
  const say = h < 0 ? w?.text ?? "It wasn’t trusted when this was read." : h === 0 ? "One of the accounts the web grows from." : vouchers ? `Vouched for by ${vouchers.map(name).join(", ")}.` : "";
  $("out").innerHTML = `<div class="result ${h < 0 ? "no" : h ? "ok" : "seed"}">${gauge(h, 170).replace("<svg", '<svg class="big"')}<div><h2>${verdict(h)}</h2><p>${esc(say)}</p>
      ${w ? `<div class="meter" role="img" aria-label="${w.got} of 2 trusted vouches"><i class="${w.got > 0 ? "on" : ""}"></i><i class="${w.got > 1 ? "on" : ""}"></i><span>${w.got} of 2 trusted vouches</span></div>` : ""}
      ${old && old.h !== h ? `<p><b>This changed.</b> ${cap(ago(old.at))} it was: ${hopText(old.h).toLowerCase()}.</p>` : ""}${r.note ? `<p>${r.note}</p>` : ""}</div></div>
    <div class="ident">${planet(a, 96)}<div class="grow"><b>${esc(name(a))}</b><small>${saved ? esc(saved.note || "Saved by you") : "This planet belongs to this address. A look-alike gets a different one."}</small><span class="mono">${esc(a)}</span></div></div>
    ${fake ? `<div class="warn"><b>Stop and compare.</b> This looks like ${esc(name(fake))}, but it’s a different account.<div class="cmp"><div>${planet(a, 60)}<span class="mono">${diff(a, fake)}</span><small>What you pasted</small></div><div>${planet(fake, 60)}<span class="mono">${diff(fake, a)}</span><small>${esc(name(fake))}</small></div></div></div>` : ""}
    <div class="row"><a class="btn solid" href="#r=${a}">Pay this address</a><button class="btn" id="share">Copy link to this result</button><button class="btn" id="speak">Read it aloud</button><a class="btn" href="${explorer(a)}" target="_blank" rel="noopener">Open in explorer</a></div>
    <div class="two"><div class="box"><h2>Would a payment go through?</h2><p>It depends on the distance the payer allows.</p><div class="reach">${[0, 1, 2, 3, 4].map(m => `<div class="${h >= 0 && h <= m ? "y" : ""}"><b>${h >= 0 && h <= m ? "Yes" : "No"}</b>${m ? `${m} hop${m > 1 ? "s" : ""}` : "seeds"}</div>`).join("")}</div></div>
    <form class="box" id="save"><h2>${saved ? "Your note" : "Save this address"}</h2><p>Kept on this device only.</p><div class="pair"><label>Name<input id="s-name" maxlength="40" value="${esc(saved?.name ?? "")}"></label><label>Private note<input id="s-note" maxlength="120" value="${esc(saved?.note ?? "")}"></label></div><div class="row"><button class="btn small solid">Save</button>${saved ? `<button class="btn small" type="button" id="forget">Remove</button>` : ""}</div></form></div>`;
  const top = $("out").getBoundingClientRect().top; if (top > innerHeight * 0.55) scrollTo({ top: scrollY + top - 90, behavior: "smooth" }); // on a phone the answer starts below the fold
  $("share").onclick = e => copy(`${location.origin}${location.pathname}#a=${a}`, e.target, "Link copied");
  $("speak").onclick = () => { const u = new SpeechSynthesisUtterance(`${name(a).replace("…", " to ")}. ${verdict(h)}. ${say}`); u.lang = "en-US"; u.rate = 0.95; speechSynthesis.cancel(); speechSynthesis.speak(u); };
  $("save").onsubmit = e => { e.preventDefault(); const n = $("s-name").value.trim(); if (!n) { $("s-name").focus(); return; } savePerson(a, { name: n, note: $("s-note").value.trim() }); check(a, known); drawPeople(); };
  if (saved) $("forget").onclick = () => { forgetPerson(a); check(a, known); drawPeople(); };
  drawPeople();
}

/** People you saved and addresses you checked, each with then and now. */
export async function drawPeople() {
  const saved = Object.keys(people()), all = [...saved, ...checks().map(c => c.a).filter(a => !saved.includes(a))].slice(0, 30), box = $("book"); box.hidden = !all.length; if (!all.length) return;
  const row = (a, now) => { const c = checks().find(x => x.a === a), p = people()[a], moved = now !== undefined && c && c.h !== now; return `<li data-a="${a}">${planet(a, 44)}<div class="grow"><b>${esc(name(a))}</b><small>${now === undefined ? (c ? `${hopText(c.h)}, ${ago(c.at)}` : "Saved by you") : moved ? `Now: ${hopText(now).toLowerCase()}. Before: ${hopText(c.h).toLowerCase()}` : `${hopText(now)}, checked now`}${p?.note ? `. ${esc(p.note)}` : ""}</small></div>${moved ? `<em class="tag">Changed</em>` : ""}<a href="#a=${a}">Check</a></li>`; };
  $("book-list").innerHTML = all.map(a => row(a)).join("");
  $("recheck").onclick = async e => { e.target.disabled = true; let moved = 0; try { const now = await Promise.all(all.map(a => read(IDS.trust, "hops", addr(a)).then(Number))); all.forEach((a, i) => { const c = checks().find(x => x.a === a); if (c && c.h !== now[i]) moved++; }); $("book-list").innerHTML = all.map((a, i) => row(a, now[i])).join(""); $("book-say").textContent = moved ? `${moved} changed since you last looked.` : "Nothing changed since you last looked."; } catch { $("book-say").textContent = OUT; } e.target.disabled = false; };
  $("wipe").onclick = e => { if (e.target.dataset.sure) { clearAll(); drawPeople(); $("out").innerHTML = ""; } else { e.target.dataset.sure = 1; e.target.textContent = "Tap again to clear everything"; } };
}

export function mountCheck() {
  const ask = a => { a = a.trim(); if (!isAddress(a)) { $("out").innerHTML = `<div class="box">That isn’t a full Stellar address. It starts with G or C and has 56 characters. Check that nothing was cut off when you copied it.</div>`; return; } if (location.hash === "#a=" + a) dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = "a=" + a; };
  $("f-check").onsubmit = e => { e.preventDefault(); ask($("q").value); };
  $("paste").onclick = async () => { try { const t = await navigator.clipboard.readText(), m = t.match(/[GC][A-Z2-7]{55}/); if (m) ask(m[0]); else $("out").innerHTML = `<div class="box">There’s no Stellar address on your clipboard.</div>`; } catch { $("q").focus(); } };
  $("scan").onclick = () => scan(t => { const m = t.match(/[GC][A-Z2-7]{55}/); if (m) ask(m[0]); return !!m; });
  const big = on => { document.documentElement.classList.toggle("large", on); $("large").setAttribute("aria-pressed", on); }; big(flag("large"));
  $("large").onclick = () => { flag("large", !flag("large")); big(flag("large")); };
  drawPeople(); return ask;
}
