// The rules of contracts/trust/src/lib.rs, for the explainer animations only. Live screens always ask the contract.
export const NEED = 2, MAX_VOUCHES = 3, MAX_HOPS = 4;
/** Hop-by-hop walk out from the seeds: edges are [voucher, vouchee]. Returns name -> hops, -1 when not trusted. */
export function trust(names, seeds, edges) {
  const h = Object.fromEntries(names.map(n => [n, seeds.includes(n) ? 0 : -1]));
  for (let hop = 1; hop <= MAX_HOPS; hop++) {
    const next = names.filter(n => h[n] < 0 && edges.filter(([a, b]) => b === n && h[a] >= 0 && h[a] < hop).length >= NEED);
    next.forEach(n => (h[n] = hop));
  }
  return h;
}
