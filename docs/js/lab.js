// The attack lab: a fresh Orbit Trust and Trust Pay, deployed and used from the visitor's browser with throwaway accounts.
// No wallet and no server. Friendbot gives the accounts test XLM; their keys live only in this page's memory.
import { NET, addr, contractError, ERRORS, i128, read, server, submit, u32 } from "./chain.js";

const S = globalThis.StellarSdk;
export const CAST = ["you", "friend", "shop", "agent", "bot1", "bot2", "bot3"];
export const XLM = 10_000_000n; // stroops in 1 XLM

const wasmFile = async (name, base) => new Uint8Array(await (await fetch(new URL(`../wasm/orbit_${name}.wasm`, base ?? import.meta.url))).arrayBuffer());

/** Is this contract code on the network? Code that is archived or about to expire counts as missing: uploading again restores it. */
export async function onNetwork(hash) {
  const found = await server.getLedgerEntries(S.xdr.LedgerKey.contractCode(new S.xdr.LedgerKeyContractCode({ hash })));
  return found.entries.length > 0 && (found.entries[0].liveUntilLedgerSeq ?? 0) >= found.latestLedger + 100;
}

export class Lab {
  /** `emit` gets { id, who, text, state: "wait" | "ok" | "refused" | "error", hash?, ms? } for every step. */
  constructor(emit, loadWasm = wasmFile) {
    this.emit = emit;
    this.loadWasm = loadWasm;
    this.keys = Object.fromEntries(CAST.map(n => [n, S.Keypair.random()]));
    this.n = 0;
    this.queue = {}; // one account's transactions go one at a time; different accounts run in parallel
  }
  address(name) { return this.keys[name].publicKey(); }
  name(address) { return CAST.find(n => this.address(n) === address) ?? address; }

  async step(who, text, run) {
    const id = ++this.n, t0 = performance.now();
    this.emit({ id, who, text, state: "wait" });
    try {
      const r = await run();
      this.emit({ id, who, text, state: "ok", hash: r?.hash, ms: performance.now() - t0 });
      return r;
    } catch (e) {
      this.emit({ id, who, text, state: "error", detail: String(e.message ?? e).split("\n")[0].slice(0, 160), ms: performance.now() - t0 });
      throw e;
    }
  }
  send(who, op) {
    const key = this.keys[who];
    const run = () => submit(key.publicKey(), op, tx => { tx.sign(key); return tx; });
    return (this.queue[who] = (this.queue[who] ?? Promise.resolve()).catch(() => {}).then(run));
  }
  /** A call whose storage changed between its simulation and its ledger fails on chain; simulate and send it once more. */
  async call(who, id, fn, ...args) {
    const op = () => this.send(who, new S.Contract(id).call(fn, ...args));
    try { return await op(); } catch (e) { if (!/failed on chain/.test(e.message)) throw e; return op(); }
  }

  async fund(name) {
    for (let i = 0; ; i++) {
      const r = await fetch(`${NET.friendbot}?addr=${this.address(name)}`);
      if (r.ok) return;
      if (i === 3) throw new Error(`Friendbot answered ${r.status}`);
      await new Promise(f => setTimeout(f, 1500 * (i + 1)));
    }
  }

  /** Upload the contract code unless this network already has it, then return its hash. */
  async code(name) {
    const wasm = await this.loadWasm(name), hash = new Uint8Array(await crypto.subtle.digest("SHA-256", wasm));
    if (!(await onNetwork(hash))) await this.send("agent", S.Operation.uploadContractWasm({ wasm }));
    return hash;
  }
  async deploy(who, wasmHash, ...constructorArgs) {
    const salt = crypto.getRandomValues(new Uint8Array(32));
    const r = await this.send(who, S.Operation.createCustomContract({ address: new S.Address(this.address(who)), wasmHash, salt, constructorArgs }));
    return { ...r, id: S.scValToNative(r.value) };
  }

  /** Accounts, contracts, and two seeds. */
  async setup() {
    await this.step("friendbot", "7 throwaway accounts funded with test XLM", () => Promise.all(CAST.map(n => this.fund(n))));
    let codes;
    await this.step("agent", "Contract code is on the network", async () => { codes = [await this.code("trust"), await this.code("pay")]; });
    await this.step("you", "Deployed a fresh Orbit Trust. You are the first seed", async () => { const r = await this.deploy("you", codes[0], addr(this.address("you"))); this.trust = r.id; return r; });
    await Promise.all([
      this.step("agent", "Deployed Trust Pay on top of it", async () => { const r = await this.deploy("agent", codes[1], addr(this.trust)); this.pay = r.id; return r; }),
      this.step("you", "Added your friend as a second seed", () => this.call("you", this.trust, "add_seed", addr(this.address("friend")))),
    ]);
  }
  vouch(from, to) { return this.step(from, `${from} vouched for ${to}`, () => this.call(from, this.trust, "vouch", addr(this.address(from)), addr(this.address(to)))); }
  unvouch(from, to) { return this.step(from, `${from} took back the vouch for ${to}`, () => this.call(from, this.trust, "unvouch", addr(this.address(from)), addr(this.address(to)))); }

  /** Three bots vouch for each other, every way they can. Vouches that touch the same accounts go in separate waves. */
  async attack() {
    await this.vouch("bot1", "bot2");
    await this.vouch("bot2", "bot3");
    await Promise.all([this.vouch("bot3", "bot1"), this.vouch("bot1", "bot3")]);
    await Promise.all([this.vouch("bot3", "bot2"), this.vouch("bot2", "bot1")]);
  }
  async welcome() { await this.vouch("you", "shop"); await this.vouch("friend", "shop"); }

  /** The agent tries to pay. A refusal is the contract's own error, raised before anything is signed. */
  async tryPay(to, amount = XLM, maxHops = 4) {
    const id = ++this.n, t0 = performance.now(), text = `agent sends ${Number(amount) / 1e7} test XLM to ${to}`;
    this.emit({ id, who: "agent", text, state: "wait" });
    const native = S.Asset.native().contractId(NET.pass);
    try {
      const r = await this.call("agent", this.pay, "pay", addr(this.address("agent")), addr(this.address(to)), addr(native), i128(amount), u32(maxHops));
      this.emit({ id, who: "agent", text, state: "ok", hash: r.hash, ms: performance.now() - t0 });
      return true;
    } catch (e) {
      const code = contractError(e);
      this.emit({ id, who: "agent", text, state: code ? "refused" : "error", detail: code ? `${ERRORS.pay[code]} (contract error #${code}). Nothing was signed or sent` : String(e.message ?? e).split("\n")[0].slice(0, 160), ms: performance.now() - t0 });
      if (!code) throw e;
      return false;
    }
  }
  /** name -> hops, for all of the cast, read from the contract. */
  async hops() {
    const out = await Promise.all(CAST.map(n => read(this.trust, "hops", addr(this.address(n)))));
    return Object.fromEntries(CAST.map((n, i) => [n, Number(out[i])]));
  }
  async vouches() {
    const out = await Promise.all(CAST.map(n => read(this.trust, "vouchers", addr(this.address(n)))));
    return CAST.flatMap((to, i) => out[i].map(from => [this.name(from), to]));
  }
}
