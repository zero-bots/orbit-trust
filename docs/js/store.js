// What the app remembers, on this device only: people you saved, addresses you checked, payments you made.
const get = (k, d) => { try { return JSON.parse(localStorage.getItem("orbit." + k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem("orbit." + k, JSON.stringify(v)); } catch { /* private mode: nothing is kept */ } };

export const people = () => get("people", {}); // address -> { name, note }
export const savePerson = (a, p) => put("people", { ...people(), [a]: p });
export const forgetPerson = a => { const p = people(); delete p[a]; put("people", p); };

export const checks = () => get("checks", []); // newest first: { a, h, at }
/** Remember a check; returns the previous one for the same address. */
export function addCheck(a, h) {
  const all = checks(), old = all.find(c => c.a === a);
  put("checks", [{ a, h, at: Date.now() }, ...all.filter(c => c.a !== a)].slice(0, 50));
  return old;
}
export const payments = () => get("payments", []); // newest first: { hash, to, amount, note, at }
export const addPayment = p => put("payments", [p, ...payments()].slice(0, 500));
export const flag = (k, v) => (v === undefined ? get(k, false) : put(k, v));
export const clearAll = () => ["people", "checks", "payments"].forEach(k => put(k, k === "people" ? {} : []));

export function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} minute${m > 1 ? "s" : ""} ago` : m < 1440 ? `${Math.round(m / 60)} hour${m >= 90 ? "s" : ""} ago` : new Date(t).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
}
