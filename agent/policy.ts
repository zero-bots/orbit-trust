// Trusted-only spend policy: the check an agent runs before it pays or releases funds to an address.
// Input is an x402 v2 PaymentRequired (what a paid API answers with HTTP 402); the payee is `accepts[i].payTo`.
// No network code here, so the policy is unit-tested with a fake trust reader.

/** One payment option from an x402 v2 402 response (fields as in the x402 "exact" scheme). */
export type PaymentRequirements = {
  scheme: string; // "exact"
  network: string; // CAIP-2, e.g. "stellar:testnet"
  asset: string; // SEP-41 token contract id (C…)
  amount: string; // integer string, smallest unit (stroops for XLM)
  payTo: string; // G… or C… address that receives the money
  maxTimeoutSeconds: number;
  extra?: Record<string, unknown>;
};
export type PaymentRequired = { x402Version: number; error?: string; resource?: { url: string; description?: string }; accepts: PaymentRequirements[] };

export type Policy = {
  network: string; // the only network this agent pays on
  assets: string[]; // tokens it may spend
  maxAmount: bigint; // per-payment cap, smallest unit
  maxHops: number; // trust threshold: payee must be at most this many hops from a seed (0 = seeds only)
};

export type Decision = { pay: true; req: PaymentRequirements; hops: number; reason: string } | { pay: false; reason: string; hops?: number };

/** hops from Orbit Trust: 0 = seed, n = trusted at n hops, -1 = not trusted. */
export type HopsReader = (addr: string) => Promise<number>;

const ADDRESS = /^[GC][A-Z2-7]{55}$/;

/** Decide whether to pay. Fails closed: any doubt (bad input, unknown token, trust lookup error) means no payment. */
export async function decide(res: PaymentRequired, policy: Policy, hopsOf: HopsReader): Promise<Decision> {
  if (res?.x402Version !== 2 || !Array.isArray(res.accepts)) return { pay: false, reason: "not an x402 v2 payment request" };
  const req = res.accepts.find(r => r.scheme === "exact" && r.network === policy.network && policy.assets.includes(r.asset));
  if (!req) return { pay: false, reason: `no "exact" option on ${policy.network} in an allowed asset` };
  if (!/^[1-9][0-9]*$/.test(req.amount)) return { pay: false, reason: `bad amount ${JSON.stringify(req.amount)}` };
  if (BigInt(req.amount) > policy.maxAmount) return { pay: false, reason: `amount ${req.amount} is over the cap ${policy.maxAmount}` };
  if (!ADDRESS.test(req.payTo)) return { pay: false, reason: "payTo is not a Stellar address" };
  let hops: number;
  try { hops = await hopsOf(req.payTo); } catch (e) { return { pay: false, reason: `trust lookup failed (${(e as Error).message})` }; }
  if (!Number.isInteger(hops) || hops < 0) return { pay: false, hops, reason: "payee is not trusted by Orbit Trust" };
  if (hops > policy.maxHops) return { pay: false, hops, reason: `payee is trusted but ${hops} hops from a seed (policy allows ${policy.maxHops})` };
  return { pay: true, req, hops, reason: hops === 0 ? "payee is a seed" : `payee is trusted at ${hops} hop${hops === 1 ? "" : "s"}` };
}
