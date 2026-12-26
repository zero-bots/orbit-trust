import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair, nativeToScVal } from "@stellar/stellar-sdk";
import { Seamark, TESTNET } from "./index.js";

const who = Keypair.random().publicKey();
const seamark = answer => new Seamark(TESTNET, { simulateTransaction: async () => { if (answer instanceof Error) throw answer; return typeof answer === "string" ? { error: answer } : { result: { retval: nativeToScVal(answer, { type: "i32" }) } }; } });

test("trusted within the distance", async () => {
  assert.equal(await seamark(2).hops(who), 2);
  assert.equal(await seamark(2).isTrusted(who, 2), true);
  assert.equal(await seamark(2).isTrusted(who, 1), false);
  assert.equal(await seamark(0).isTrusted(who, 0), true);
});
test("a stranger is null, never zero", async () => {
  assert.equal(await seamark(-1).hops(who), null);
  assert.equal(await seamark(-1).isTrusted(who), false);
});
test("no answer is an error, not a yes", async () => {
  await assert.rejects(seamark(new Error("offline")).isTrusted(who));
  await assert.rejects(seamark("HostError").isTrusted(who));
});
test("bad input is refused before the network is asked", async () => {
  await assert.rejects(seamark(1).hops("GABC"), TypeError);
  assert.throws(() => seamark(1).payOperation({ from: who, to: who, token: TESTNET.trust, amount: 0n }), TypeError);
  assert.throws(() => seamark(1).payOperation({ from: who, to: who, token: TESTNET.trust, amount: 5 }), TypeError);
  assert.ok(seamark(1).payOperation({ from: who, to: who, token: TESTNET.trust, amount: 5n }));
});
