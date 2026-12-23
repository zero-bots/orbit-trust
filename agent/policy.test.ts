import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, type PaymentRequired, type Policy } from "./policy.ts";

const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const HUMAN = "GDRFIIZPDR7ZXFIPPSBG3BAVBFOLAGKBZHLHQZ5EE5NCJVIVMQQTLBQF", FAR = "GA6RYXU4SDX7HZETAI4RT7CWTMMDDBGJZ322QWJRSI7T423NLWFLZQP6", BOT = "GAHUBMMGAN5YOL6MBHZ7XZ3X3GW6PHKB2NWHALZIA2XQOGJUV45JHVAC";
const hops: Record<string, number> = { [HUMAN]: 1, [FAR]: 3, [BOT]: -1 };
const reader = async (a: string) => { if (!(a in hops)) throw new Error("rpc down"); return hops[a]; };
const policy: Policy = { network: "stellar:testnet", assets: [XLM], maxAmount: 50_000_000n, maxHops: 2 };
const ask = (over: object = {}): PaymentRequired => ({ x402Version: 2, accepts: [{ scheme: "exact", network: "stellar:testnet", asset: XLM, amount: "10000000", payTo: HUMAN, maxTimeoutSeconds: 60, ...over }] });

test("pays a trusted payee within the hop threshold", async () => {
  const d = await decide(ask(), policy, reader);
  assert.equal(d.pay, true); assert.equal(d.hops, 1);
});
test("refuses an untrusted payee (bot)", async () => {
  const d = await decide(ask({ payTo: BOT }), policy, reader);
  assert.equal(d.pay, false); assert.match(d.reason, /not trusted/);
});
test("refuses a trusted payee beyond the threshold", async () => {
  const d = await decide(ask({ payTo: FAR }), policy, reader);
  assert.equal(d.pay, false); assert.match(d.reason, /3 hops/);
});
test("fails closed when the trust lookup errors", async () => {
  const d = await decide(ask({ payTo: "G" + "A".repeat(55) }), policy, reader);
  assert.equal(d.pay, false); assert.match(d.reason, /lookup failed/);
});
test("refuses amounts over the cap, zero, negative or non-integer", async () => {
  for (const amount of ["50000001", "0", "-5", "1.5", "abc"]) assert.equal((await decide(ask({ amount }), policy, reader)).pay, false, amount);
  assert.equal((await decide(ask({ amount: "50000000" }), policy, reader)).pay, true);
});
test("refuses other networks, schemes, assets and non-x402 bodies", async () => {
  for (const over of [{ network: "stellar:pubnet" }, { scheme: "upto" }, { asset: "C" + "B".repeat(55) }, { payTo: "not-an-address" }])
    assert.equal((await decide(ask(over), policy, reader)).pay, false, JSON.stringify(over));
  assert.equal((await decide({ x402Version: 1, accepts: [] } as PaymentRequired, policy, reader)).pay, false);
  assert.equal((await decide(null as unknown as PaymentRequired, policy, reader)).pay, false);
});
test("picks the allowed option when a 402 offers several", async () => {
  const res = ask(); res.accepts.unshift({ ...res.accepts[0], network: "base-sepolia", payTo: BOT });
  const d = await decide(res, policy, reader);
  assert.equal(d.pay, true); assert.equal(d.pay && d.req.payTo, HUMAN);
});
