// Small helpers shared by the pages.
import { NAMES, NET, short } from "./chain.js";
import { people } from "./store.js";
import { signer } from "./wallet.js";
export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const who = a => NAMES[a] ?? short(a);
export const hopText = h => (h < 0 ? "Not trusted" : h === 0 ? "Seed" : `Trusted, ${h} hop${h === 1 ? "" : "s"} from a seed`);
/** Rings filled up to the account's hop count; a red shard when it isn't trusted. */
export const gauge = (h, size = 46) => {
  const ok = "#5B3DF5", off = "rgba(21,18,63,.18)";
  const rings = [1, 2, 3, 4].map(i => `<circle cx="24" cy="24" r="${4 + i * 4.4}" fill="none" stroke="${h > 0 && i === h ? ok : off}" stroke-width="${h > 0 && i === h ? 3 : 1.4}"/>`).join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">${rings}${h < 0 ? `<path d="M24 12l10 5 3 10-8 9-11-2-4-10 3-9z" fill="#E5372B"/>` : `<path d="M24 17q.8 6.200 7 7q-6.200.8-7 7q-.8-6.200-7-7q6.200-.8 7-7" fill="${h === 0 ? "#15123F" : ok}"/>`}</svg>`;
};
export const offline = e => /fetch|network ?error|timeout|ECONN|status code/i.test(String(e?.message ?? e));

export const OUT = "Stellar testnet can’t be reached right now. Try again in a minute.";
export const cap = s => s[0].toUpperCase() + s.slice(1);
/** The name to show: you, a person saved on this device, a test account, or the short address. */
export const name = a => (a === signer.address ? "You" : people()[a]?.name ?? cap(who(a)));
export const explorer = a => `${NET.explorer ?? ""}/${a[0] === "C" ? "contract" : "account"}/${esc(a)}`;
/** A different known account with the same first and last four characters: the pattern address poisoning uses. */
export const twin = (a, others) => others.find(b => b !== a && b.slice(0, 4) === a.slice(0, 4) && b.slice(-4) === a.slice(-4));
export async function copy(text, button, done = "Copied") { const was = button.textContent; try { await navigator.clipboard.writeText(text); button.textContent = done; } catch { button.textContent = "Copy isn’t allowed here"; } setTimeout(() => (button.textContent = was), 2000); }
export function download(text, file, type = "text/csv") { const u = URL.createObjectURL(new Blob([text], { type })); Object.assign(document.createElement("a"), { href: u, download: file }).click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
/** One CSV cell. A leading = + - @ would run as a formula in a spreadsheet, so it gets a quote in front. */
export const cell = v => { v = String(v ?? ""); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
export const xlm = stroops => (Number(stroops) / 1e7).toLocaleString("en", { maximumFractionDigits: 7 });
/** "12.5" to stroops, or null when it isn't a positive amount with at most 7 decimals. */
export const stroops = t => { const m = String(t).trim().match(/^(\d{1,12})(?:\.(\d{1,7}))?$/); if (!m) return null; const v = BigInt(m[1]) * 10000000n + BigInt((m[2] ?? "").padEnd(7, "0")); return v > 0n ? v : null; };
