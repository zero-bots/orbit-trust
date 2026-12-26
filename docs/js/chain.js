// Everything the site needs to talk to Stellar: network settings, contract IDs, reads and signed calls.
// Needs window.StellarSdk (vendor/stellar-sdk-*.min.js) to be loaded first.
const local = typeof location !== "undefined" && location.hostname === "localhost" && new URLSearchParams(location.search).get("net") === "local";

export const NET = local
  ? { name: "local network", rpc: "http://localhost:8000/soroban/rpc", friendbot: "http://localhost:8000/friendbot", pass: "Standalone Network ; February 2017", explorer: null }
  : { name: "Stellar testnet", rpc: "https://soroban-testnet.stellar.org", friendbot: "https://friendbot.stellar.org", pass: "Test SDF Network ; September 2015", explorer: "https://stellar.expert/explorer/testnet" };

export const IDS = {
  trust: "CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2",
  airdrop: "CCHOY2TAM7F7V7CKUXIDDFMZTKLVF5IULXW7WD6QGEJQHWSPXO5I2E2I",
  poll: "CAKFGXF7U5VUNQ6QIAGFQ2BBFZRKXN6GQEW5IXLTOGYVXSEAR3IPC6K3",
  pay: "CDFJTPNLS5VPPYO5ZMLKAMX7LNGNAQFO27M2R2ZEG3XBEUTTXEG7UB7F",
  wallet: "CCHZHTOXWNBGWF5L34BXYQUKQ5Z5AA2KSSMLQ5FYQZ7U57DOWVFN3QWG",
};
/** Accounts of the scripted testnet scenario (deployments/testnet-demo.md). They are test accounts, not real users. */
export const NAMES = {
  GCAIDJHJUT2YZIHACH6DNISYJ4YZMK55LKFMEXCH4CLRDJHH5COIVLEO: "admin",
  GCA2CRZQIQFVEIVRZVURYJOYTRSJKZDKNY5K3JVVNSAFBVOEFCS6TICY: "alice",
  GDRFIIZPDR7ZXFIPPSBG3BAVBFOLAGKBZHLHQZ5EE5NCJVIVMQQTLBQF: "bob",
  GA6RYXU4SDX7HZETAI4RT7CWTMMDDBGJZ322QWJRSI7T423NLWFLZQP6: "carol",
  GAHUBMMGAN5YOL6MBHZ7XZ3X3GW6PHKB2NWHALZIA2XQOGJUV45JHVAC: "bot 1",
  GDMC4EZGKCHTMJLBCDVBNZPAYLJD6KCRKYRG35SWA7TBHAQ52RNPDUPG: "bot 2",
  GA2UV7PZUACDPQ6G5HJBYDWRUISJBA626EANWXV35KEHU3OET3OH5CI7: "bot 3",
};
export const READER = "GCAIDJHJUT2YZIHACH6DNISYJ4YZMK55LKFMEXCH4CLRDJHH5COIVLEO"; // source of read-only simulations

export const ERRORS = {
  trust: { 1: "you can't vouch for yourself", 2: "all 3 vouches are already used", 3: "already vouched for this account", 4: "no vouch to take back", 5: "that account already has 32 vouchers", 6: "seed limit reached" },
  airdrop: { 1: "only trusted accounts can claim", 2: "already claimed", 3: "the airdrop has ended", 4: "the airdrop hasn't ended yet" },
  poll: { 1: "only trusted accounts can vote", 2: "already voted", 3: "no such option", 4: "the poll is closed" },
  pay: { 1: "payee is not trusted", 2: "payee is too far from a seed", 3: "the amount must be positive", 4: "a batch needs 1 to 20 payees" },
  wallet: { 1: "payee is not trusted", 2: "payee is too far from a seed", 3: "the amount must be positive", 4: "the owner paused this wallet", 5: "over the limit for one payment", 6: "over what is left for today", 7: "over the limit for a first payment to someone new" },
};

const S = globalThis.StellarSdk;
export const XLM = S.Asset.native().contractId(NET.pass); // the token contract of native XLM
export const server = new S.rpc.Server(NET.rpc, { allowHttp: local });
export const addr = a => S.nativeToScVal(a, { type: "address" });
export const u32 = n => S.nativeToScVal(n, { type: "u32" });
export const i128 = n => S.nativeToScVal(n, { type: "i128" });
export const isAccount = a => S.StrKey.isValidEd25519PublicKey(a);
export const isAddress = a => isAccount(a) || S.StrKey.isValidContract(a);
export const txLink = h => (NET.explorer ? `${NET.explorer}/tx/${h}` : null);
export const short = a => a.slice(0, 4) + "…" + a.slice(-4);

/** The number in "Error(Contract, #n)", or null for any other failure. */
export const contractError = e => { const m = String(e?.message ?? e).match(/Error\(Contract, #(\d+)\)/); return m ? Number(m[1]) : null; };

/** Read-only call: simulated by the RPC, nothing is signed or sent. */
export async function read(id, fn, ...args) {
  const tx = new S.TransactionBuilder(new S.Account(READER, "0"), { fee: "100", networkPassphrase: NET.pass })
    .addOperation(new S.Contract(id).call(fn, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (S.rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return S.scValToNative(sim.result.retval);
}

/** Build, prepare, sign and send one operation, then wait for the result. `sign` gets a transaction and returns a signed one. */
export async function submit(source, op, sign) {
  const account = await server.getAccount(source);
  let tx = new S.TransactionBuilder(account, { fee: "1000000", networkPassphrase: NET.pass }).addOperation(op).setTimeout(60).build();
  tx = await sign(await server.prepareTransaction(tx)); // throws the contract's error before anything is sent
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") throw new Error("the network rejected the transaction (" + sent.status + ")");
  for (let i = 0; i < 40; i++) {
    const r = await server.getTransaction(sent.hash);
    if (r.status === "SUCCESS") return { hash: sent.hash, ledger: r.ledger, value: r.returnValue };
    if (r.status === "FAILED") throw new Error("the transaction failed on chain: " + sent.hash);
    await new Promise(f => setTimeout(f, 900));
  }
  throw new Error("timed out waiting for " + sent.hash);
}

/** Hops and vouchers of every member of the trust contract (first `max`). */
export async function graph(id = IDS.trust, max = 200) {
  const [n, trusted] = (await Promise.all([read(id, "members"), read(id, "trusted_count")])).map(Number);
  const pages = [];
  for (let s = 0; s < Math.min(n, max); s += 25) pages.push(read(id, "page", u32(s), u32(25)));
  const nodes = (await Promise.all(pages)).flat().map(([a, h, v]) => ({ id: a, hops: Number(h), vouchers: v }));
  return { nodes, members: n, trusted };
}
