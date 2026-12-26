// Orbit Trust for apps and agents: read who is trusted, and build a payment that the contract refuses for strangers.
import { Account, Address, Contract, nativeToScVal, rpc, scValToNative, StrKey, TransactionBuilder } from "@stellar/stellar-sdk";

export const TESTNET = {
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: "Test SDF Network ; September 2015",
  trust: "CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2",
  pay: "CDFJTPNLS5VPPYO5ZMLKAMX7LNGNAQFO27M2R2ZEG3XBEUTTXEG7UB7F",
};
const READER = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"; // reads are simulated, so any source works
const address = a => {
  if (!StrKey.isValidEd25519PublicKey(a) && !StrKey.isValidContract(a)) throw new TypeError(`not a Stellar address: ${a}`);
  return nativeToScVal(a, { type: "address" });
};

export class OrbitTrust {
  /** `network`: TESTNET, or your own { rpcUrl, networkPassphrase, trust, pay }. `server` replaces the RPC client in tests. */
  constructor(network = TESTNET, server = new rpc.Server(network.rpcUrl)) { this.network = network; this.server = server; }

  async #read(id, fn, ...args) {
    const tx = new TransactionBuilder(new Account(READER, "0"), { fee: "100", networkPassphrase: this.network.networkPassphrase })
      .addOperation(new Contract(id).call(fn, ...args)).setTimeout(30).build();
    const sim = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
    return scValToNative(sim.result.retval);
  }
  /** 0 for a seed, n for an account trusted at n hops, null when it isn't trusted. Throws when the network can't answer. */
  async hops(account) { const h = Number(await this.#read(this.network.trust, "hops", address(account))); return h < 0 ? null : h; }
  /** Is this account trusted, at most `maxHops` from a seed? */
  async isTrusted(account, maxHops = 4) { const h = await this.hops(account); return h !== null && h <= maxHops; }
  /** Addresses that vouch for this account. */
  async vouchers(account) { return this.#read(this.network.trust, "vouchers", address(account)); }

  /** An operation that sends `amount` (smallest unit, bigint) of `token` through Trust Pay. Put it in a transaction, prepare, sign, send. */
  payOperation({ from, to, token, amount, maxHops = 4 }) {
    if (typeof amount !== "bigint" || amount <= 0n) throw new TypeError("amount must be a positive bigint in the token's smallest unit");
    return new Contract(this.network.pay).call("pay", address(from), address(to), new Address(token).toScVal(), nativeToScVal(amount, { type: "i128" }), nativeToScVal(maxHops, { type: "u32" }));
  }
}
