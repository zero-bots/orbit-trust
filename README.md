<img src="docs/dorahacks/logo.svg" width="72" alt="Orbit Trust logo">

# Orbit Trust

[![CI](https://github.com/zero-bots/orbit-trust/actions/workflows/ci.yml/badge.svg)](https://github.com/zero-bots/orbit-trust/actions/workflows/ci.yml)

**A web of trust on Soroban. Real people vouch for real people, so airdrops and polls can keep bot farms out with one contract call.**

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). Live on Stellar testnet: see [deployments/testnet.md](deployments/testnet.md).

**Demo video (2 min):** https://youtu.be/NC2DObykWjs

**Web app:** https://orbit.zerobots.network: live graph, address check, on-chain activity feed, Varial wallet (formerly Freighter) to vouch / claim / vote, and a clearly labelled in-browser simulation. Source: [`docs/index.html`](docs/index.html), a single static page that talks to Soroban RPC directly.

## Where to see each judging criterion
| Criterion | Where to see it |
|---|---|
| **Working product (30)** | `bash scripts/demo.sh` ([AGENTS.md](AGENTS.md)): builds, runs 21 contract tests + 7 agent tests, reads the live contract, then deploys fresh contracts with new Friendbot demo accounts and checks every step on testnet, printing tx links. Live web app: https://orbit.zerobots.network. Deployed IDs: [deployments/testnet.md](deployments/testnet.md). Full scenario with tx links: [deployments/testnet-demo.md](deployments/testnet-demo.md) |
| **Innovation (25)** | Sybil resistance as a one-call Soroban primitive (`is_trusted`, 1 storage read), with an incremental trust update checked against a full BFS recompute ([`contracts/trust/src/lib.rs`](contracts/trust/src/lib.rs) `update()`). Trusted-only spend policy for payment agents over x402 v2 payment requirements ([`agent/policy.ts`](agent/policy.ts)), real payment: [tx 695063be…](https://stellar.expert/explorer/testnet/tx/695063be312e1583c8474226b04a53fe0833203907a394a75e422b75b4ed8b54) |
| **Market fit (25)** | Who uses it: airdrop and quest runners ([`contracts/airdrop`](contracts/airdrop)), DAO / community polls ([`contracts/poll`](contracts/poll)), agent and x402 payment flows that must not pay sybil farms ([`agent/`](agent), [deployments/agent-spend-policy.md](deployments/agent-spend-policy.md)). Integration cost: one cross-contract call (see "Use it from your contract") |
| **Code quality (20)** | About 340 lines of trust contract with typed errors, events, per-account storage and TTL handling; attack and property tests in [`contracts/trust/src/test.rs`](contracts/trust/src/test.rs) (bot rings, a 30-bot farm, a bounded 2-colluder farm, 1,500 random steps vs BFS, storage footprint); agent policy is one pure, fail-closed function with tests ([`agent/policy.test.ts`](agent/policy.test.ts)) |

## Judge in 60 seconds
1. Open https://orbit.zerobots.network. The green **Live · Stellar testnet** badge means the graph, poll, airdrop and activity feed come from the deployed contracts. Seeds are yellow, trusted accounts blue on rings by hops, and the bot ring red.
2. Open [deployments/testnet-demo.md](deployments/testnet-demo.md): every step of the scripted scenario has a tx link. bob gets trusted at 1 hop and carol at 2. The bot ring, even with one trusted friend inside, stays at -1. Unvouching bob cascades to carol and re-vouching restores both. Bot claim, bot vote, double claim and early withdraw are rejected.
3. Run `bash scripts/demo.sh` (or just `stellar contract build && cargo test` for the 21 contract tests), including 1,500 random graph changes checked against a full BFS recompute and a 2-colluder farm bounded at 13 bots.
4. Read [`contracts/trust/src/lib.rs`](contracts/trust/src/lib.rs) (about 340 lines). `update()` is the incremental algorithm, and its doc comment has the correctness and termination argument.

## The problem
Airdrops, polls and quests get drained by bot farms: one person, hundreds of wallets. Captchas don't stop scripts, and KYC scares off real users.

## How it works
- A few **seed** accounts are trusted. The admin is the first seed, and there are at most 50 seeds.
- Any account becomes **trusted once 2 trusted accounts vouch for it**, as long as that puts it **at most 4 hops** from a seed (`MAX_HOPS`).
- Each account can give only **3 active vouches**. `unvouch` takes one back so the slot can be used elsewhere.
- `hops(addr)` is the distance from the nearest seed: 0 for a seed, -1 when not trusted. Formally, hops(x) = 1 + the second-smallest hops among x's trusted vouchers, if that is ≤ 4.

**Why bot farms lose:** bots can vouch for each other all day, but trust only flows *out from the seeds*. A ring of bots without two trusted vouchers stays at -1, however big it is. One compromised friend can't let a farm in either, because one trusted voucher is never enough. **Two** colluding humans can, but only a bounded number: `MAX_HOPS` caps the farm at 13 bots for two colluders at hop 1 (3 + 4 + 6 layer by layer; tested), however many wallets the attacker has.

## Storage design (scales, can't be bricked)
| Entry | Storage | Holds |
|---|---|---|
| `Admin`, `Seeds` (≤50), `Members`, `TrustedN` | instance (small, fixed size) | config and counters |
| `Got(addr)` | persistent, one per account | who vouches for `addr` (≤32) |
| `Given(addr)` | persistent, one per account | who `addr` vouches for (≤3) |
| `Hops(addr)` | persistent, present only while trusted | distance from a seed |
| `Member(i)`, `Idx(addr)` | persistent | the member index used by the paginated `page` view |

- **`is_trusted` reads one entry.** A test grows the graph from 4 to 303 accounts and checks that `is_trusted` still reads exactly 2 ledger entries (the contract instance and `Hops(addr)`) and writes none.
- **Incremental updates.** A vouch, unvouch or seed change re-evaluates only the account it touches, then walks a worklist to the accounts that account vouches for, and only while values change. The final values equal a full BFS recompute (property-tested). Removals inside cycles terminate because values can only climb to `MAX_HOPS` and then drop out. The accounts whose result changes form chains of at most 4 steps with 3 vouches each, so one call changes at most 3+9+27+81 accounts.
- **Vouch lists are capped at 32 incoming vouchers, and can't be griefed.** When an account's list is full, a vouch from a *trusted* account evicts an *untrusted* voucher, removing the edge on both sides and emitting `Unvouched`. A vouch from an untrusted account gets `VouchersFull`. Bots can't fill a real person's list to lock humans out.
- **No garbage.** Empty lists are deleted, not stored.
- **TTL.** Every write extends that entry and the instance to about 30 days (threshold about 7 days). An entry nobody touches for longer is *archived, not lost*. The next transaction that needs it restores it, or anyone can run `stellar contract restore` / `extend`. While `Hops(addr)` is archived, reads that include it need that restore first.

## Use it from your contract
```rust
#[contractclient(name = "TrustClient")]
pub trait Trust { fn is_trusted(env: Env, addr: Address) -> bool; }

// inside your function:
if !TrustClient::new(&env, &orbit_trust_id).is_trusted(&who) { panic_with_error!(&env, Error::NotTrusted); }
```
Two working consumers ship in this repo:
- [`contracts/airdrop`](contracts/airdrop): **trusted-only airdrop**. One claim per trusted account until an end time. After the end, or an early `close()`, the admin can `withdraw` the leftover tokens. Works with any Stellar Asset Contract token.
- [`contracts/poll`](contracts/poll): **human poll**. One vote per trusted account until an end time. Results stay readable after it closes.

## Trusted-only spend policy for payment agents (x402)
[`agent/`](agent) is a small TypeScript payment agent. Before it pays or releases funds to an address, it reads the deployed Orbit Trust contract on testnet and pays **only payees that are trusted within a hop threshold**. Everything else is refused and no money moves.
- [`agent/policy.ts`](agent/policy.ts): the gate, `decide(paymentRequired, policy, hopsOf)`. It takes an **x402 v2 `PaymentRequired`** (the body of a paid API's HTTP 402 answer) and picks the `exact` option on `stellar:testnet` in an allowed token. It enforces a per-payment cap, then reads `hops(payTo)` from Orbit Trust. It fails closed: a bad amount, unknown token or failed trust lookup means no payment. 7 tests: `cd agent && node --test`.
- [`agent/run.ts`](agent/run.ts): a fresh Friendbot-funded demo agent pays the allowed payees with a real SEP-41 `transfer` of native test XLM.
- Recorded run: [deployments/agent-spend-policy.md](deployments/agent-spend-policy.md). Demo bob (1 hop) was paid ([tx](https://stellar.expert/explorer/testnet/tx/695063be312e1583c8474226b04a53fe0833203907a394a75e422b75b4ed8b54)), demo carol (2 hops, over a 1-hop policy) and demo bot1 (untrusted) were refused.

**What part of x402 this covers (honest):** the payer-side policy over x402 v2 payment requirements (`scheme`, `network`, `asset`, `amount`, `payTo`), plus settlement as a real on-chain SEP-41 transfer. **Not covered:** the HTTP round trip (the 402 body is built locally to stand in for a paid API) and facilitator `/verify` / `/settle` with a signed Soroban auth entry. We pay directly because the public testnet facilitators default to testnet USDC, which needs a trustline and a faucet. The gate is one function, so it can run before `@x402/stellar`'s client signs: `decide()` first, then sign only when it returns `pay: true`.

## Contract API
**Orbit Trust (`contracts/trust`)**
| Function | Who | What |
|---|---|---|
| `vouch(from, to)` | `from` signs | vouch for `to` (max 3 given, max 32 received, no self-vouch, no duplicates) |
| `unvouch(from, to)` | `from` signs | take a vouch back |
| `add_seed(addr)` / `remove_seed(addr)` | admin signs | manage the roots of trust (max 50 seeds) |
| `set_admin(new)` | old **and** new admin sign | rotate the admin (a typo can't lock the contract) |
| `is_trusted(addr) -> bool` | anyone | the one call other contracts need (one storage read) |
| `hops(addr) -> i32` | anyone | distance from a seed, -1 if untrusted |
| `vouchers(addr)`, `vouched_for(addr)`, `seeds()`, `admin()` | anyone | read the graph |
| `members() -> u32`, `trusted_count() -> u32` | anyone | counters |
| `page(start, limit) -> Vec<(Address, i32, Vec<Address>)>` | anyone | the member index, 25 per page: address, hops, vouchers (what the web app draws) |

**Airdrop:** `__constructor(admin, trust, token, amount, end)`, `claim(who)`, `close()` (admin), `withdraw(to)` (admin, after the end), `end()`, `ended()`, `has_claimed(who)`, `claims()`.
**Poll:** `__constructor(trust, question, options, end)`, `vote(who, option)`, `question()`, `options()`, `results()`, `end()`, `closed()`, `has_voted(who)`.

Events: `Vouched`, `Unvouched`, `Trusted` (with hops), `Untrusted` (emitted for every account whose status changes, including cascades), `AdminChanged`, plus `Claimed`, `Withdrawn` and `Voted` in the consumers. The web app's activity feed reads them with `getEvents`.

Errors:
- Trust: `#1 SelfVouch`, `#2 LimitReached`, `#3 AlreadyVouched`, `#4 NotVouched`, `#5 VouchersFull`, `#6 TooManySeeds`.
- Airdrop: `#1 NotTrusted`, `#2 AlreadyClaimed`, `#3 Ended`, `#4 NotEnded`.
- Poll: `#1 NotTrusted`, `#2 AlreadyVoted`, `#3 BadOption`, `#4 Closed`.

## Tested against attacks
`cargo test` runs 21 tests:
| Attack / property | Result |
|---|---|
| Dense ring of 4 bots, every bot vouching for all others | all stay untrusted |
| 30-bot farm plus one trusted insider who spends all 3 vouches on bots | 0 bots trusted |
| Two colluding trusted humans recruit bots layer by layer, greedily | exactly 13 bots trusted (3 at hop 2, 4 at hop 3, 6 at hop 4), then every further recruit stays at -1 |
| A trusted bot ring (lifted by 2 seeds) loses one seed | the ring can't hold itself up: all 4 bots drop to -1 (termination in a cycle) |
| Removing a seed / unvouching | trust is withdrawn down the chain (cascade) |
| 1,500 random vouch / unvouch / add_seed / remove_seed steps on 16 accounts | after every step, every account's hops and the trusted count equal a full BFS recompute |
| Graph grows from 4 to 303 accounts | `is_trusted` still reads 2 entries and writes 0 |
| 30 bots fill a human's 32-voucher list | the next bot gets `VouchersFull`; a trusted human still gets in by evicting one bot, and both sides of that edge are removed |
| Self-vouch, 4th vouch, duplicate vouch, unvouching a stranger, 51st seed | rejected with a typed error |
| Vouching, adding a seed, or rotating admin without the right signatures | rejected (`require_auth`; `set_admin` needs both keys) |
| Bot claims the airdrop or votes; human claims or votes twice | rejected |
| Claim or vote after the end; withdraw before the end; withdraw without the admin | rejected; after the end the admin withdraws exactly the leftover |

The same story also ran **on testnet** with real transactions: [deployments/testnet-demo.md](deployments/testnet-demo.md).

## How to run
Needs Rust with the `wasm32v1-none` target and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) (v30+).
```bash
rustup target add wasm32v1-none
stellar contract build          # builds all three contracts (the airdrop/poll tests import the trust wasm)
cargo test                      # 21 tests
# deploy your own copy to testnet (full commands in deployments/testnet.md)
stellar keys generate orbit-admin --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/orbit_trust.wasm --source orbit-admin --network testnet --alias orbit-trust -- --admin $(stellar keys address orbit-admin)
# then deploy orbit-airdrop and orbit-poll the same way and replay the scenario (creates and funds alice … bot3):
STELLAR=stellar bash scripts/testnet-demo.sh   # writes deployments/testnet-demo.md
```

## Known limits (honest)
- Seeds are chosen by one admin key (now rotatable). A DAO or multisig admin is the obvious next step.
- A web of trust slows bot farms down. It doesn't make them impossible if real trusted people sell their vouches: two colluders can lift a bounded farm (13 bots at hop 1, more if the colluders are seeds), never an unbounded one.
- Network limits: one call may write at most 200 entries, so a single change that flips a very large subtree at once could be refused. The 3-vouch and 4-hop caps bound this at 120 changed accounts in theory. Real cascades in tests and on testnet are a handful.
- The activity feed only shows the RPC's recent history (testnet keeps about 7 days). The scripted scenario file keeps the permanent tx links.

## Roadmap
- [x] Core contract, attack tests, testnet deploy with a real scenario
- [x] Trusted-only airdrop and human poll consumers
- [x] Web app: Varial (formerly Freighter) wallet, vouch / claim / vote, address check, live graph, labelled simulation
- [x] v2: per-account storage, incremental updates with `MAX_HOPS`, anti-griefing voucher cap, admin rotation, paginated member index, airdrop end/withdraw, poll end, event feed, SRI on CDN scripts
- [x] Demo video (2 min): https://youtu.be/NC2DObykWjs
- [x] Trusted-only spend policy for payment agents (x402 v2 payment requirements), with a real testnet payment
- [x] AGENTS.md and one-command demo (`bash scripts/demo.sh`)
- Next: run the same gate as an on-chain smart-account policy, so the account itself refuses to pay untrusted addresses

## License
MIT. Made by the ZeroBots developer (contact@zerobots.network). Same idea as our Vouchbook entry on Gno, written fresh in Rust for Soroban during this hackathon.
