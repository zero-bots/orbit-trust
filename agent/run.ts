// Demo payment agent on Stellar testnet. For each payee it gets an x402 v2 PaymentRequired (here built locally,
// standing in for a paid API's 402 answer), asks the deployed Orbit Trust contract for the payee's hops, and pays
// with a real SEP-41 transfer of native test XLM only if the trusted-only policy allows it.
//   node run.ts [--contract C…] [--payee G…]… [--max-hops 4] [--amount 10000000]
// The agent is a fresh throwaway testnet account funded by Friendbot; its secret never leaves this process.
import * as S from "@stellar/stellar-sdk";
import { decide, type PaymentRequired, type Policy } from "./policy.ts";

const RPC = "https://soroban-testnet.stellar.org", PASS = S.Networks.TESTNET;
const XLM = S.Asset.native().contractId(PASS); // native XLM Stellar Asset Contract
const args = process.argv.slice(2), opt = (k: string) => args.flatMap((a, i) => (a === k ? [args[i + 1]] : []));
const TRUST = opt("--contract")[0] ?? "CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2"; // deployments/testnet.md
const PAYEES = opt("--payee").length ? opt("--payee") : ["GDRFIIZPDR7ZXFIPPSBG3BAVBFOLAGKBZHLHQZ5EE5NCJVIVMQQTLBQF", "GAHUBMMGAN5YOL6MBHZ7XZ3X3GW6PHKB2NWHALZIA2XQOGJUV45JHVAC"]; // demo bob, demo bot1
const AMOUNT = opt("--amount")[0] ?? "10000000"; // 1 test XLM
const policy: Policy = { network: "stellar:testnet", assets: [XLM], maxAmount: 50_000_000n, maxHops: Number(opt("--max-hops")[0] ?? 4) };

const server = new S.rpc.Server(RPC);
const agent = S.Keypair.random();

async function hopsOf(addr: string): Promise<number> {
  const tx = new S.TransactionBuilder(await server.getAccount(agent.publicKey()), { fee: "100", networkPassphrase: PASS })
    .addOperation(new S.Contract(TRUST).call("hops", S.nativeToScVal(addr, { type: "address" }))).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (S.rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return Number(S.scValToNative(sim.result!.retval));
}

async function pay(to: string, amount: string, asset: string): Promise<string> {
  const op = new S.Contract(asset).call("transfer", S.nativeToScVal(agent.publicKey(), { type: "address" }), S.nativeToScVal(to, { type: "address" }), S.nativeToScVal(BigInt(amount), { type: "i128" }));
  const tx = await server.prepareTransaction(new S.TransactionBuilder(await server.getAccount(agent.publicKey()), { fee: S.BASE_FEE, networkPassphrase: PASS }).addOperation(op).setTimeout(60).build());
  tx.sign(agent);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error("rejected by the network");
  const r = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (r.status !== "SUCCESS") throw new Error("transaction " + r.status);
  return sent.hash;
}

// What a paid API would send back with HTTP 402 (x402 v2 PaymentRequired), one per payee.
const paymentRequired = (payTo: string): PaymentRequired => ({
  x402Version: 2, error: "payment required",
  resource: { url: "http://localhost/demo-report", description: "demo paid resource (local stand-in, not a real API)" },
  accepts: [{ scheme: "exact", network: "stellar:testnet", asset: XLM, amount: AMOUNT, payTo, maxTimeoutSeconds: 60 }],
});

const r = await fetch(`https://friendbot.stellar.org?addr=${agent.publicKey()}`);
if (!r.ok) { console.error("Friendbot failed: " + r.status); process.exit(1); }
console.log(`agent (fresh demo account) ${agent.publicKey()} · trust contract ${TRUST} · policy: max ${policy.maxHops} hops, cap ${policy.maxAmount} stroops`);
let failed = 0;
for (const payee of PAYEES) {
  const d = await decide(paymentRequired(payee), policy, hopsOf);
  if (!d.pay) { console.log(`REFUSED ${payee}: ${d.reason}`); continue; }
  try { console.log(`PAID    ${payee}: ${d.reason}; ${Number(d.req.amount) / 1e7} XLM → https://stellar.expert/explorer/testnet/tx/${await pay(d.req.payTo, d.req.amount, d.req.asset)}`); }
  catch (e) { failed++; console.log(`ERROR   ${payee}: payment failed (${(e as Error).message})`); }
}
process.exit(failed ? 1 : 0);
