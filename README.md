<picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/seamark-on-dark.svg"><img src="docs/brand/seamark-on-light.svg" width="300" alt="Seamark"></picture>

# Seamark

[![CI](https://github.com/zero-bots/orbit-trust/actions/workflows/ci.yml/badge.svg)](https://github.com/zero-bots/orbit-trust/actions/workflows/ci.yml)

**Know who you're paying on Stellar.** Seamark is a web of trust on Soroban. Trusted people vouch for people, and any app, agent or contract can check an address with one call before money moves.

[Website](https://orbit.zerobots.network) · [App](https://orbit.zerobots.network/app.html) · [Docs](https://orbit.zerobots.network/docs.html) · [Attack lab](https://orbit.zerobots.network/#lab) · [3-minute tour for judges](https://orbit.zerobots.network/judge.html) · [Demo video, 2 min](https://youtu.be/NC2DObykWjs)

[![Seamark website](docs/shots/home-desktop.png)](https://orbit.zerobots.network)

Seamark was called Orbit Trust until 26 December 2026. The repository, the web address and the contract packages keep the old name, so links still work and the published code still matches what runs on testnet.

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). Runs on Stellar testnet: [contract IDs](deployments/testnet.md).

## Try it in one minute, no wallet
1. Open the [attack lab](https://orbit.zerobots.network/#lab) and press **Play the whole attack**.
2. Your browser deploys a fresh Seamark and Trust Pay on testnet, with seven throwaway accounts. Three of them are bots.
3. The bots vouch for each other in every way they can, and the agent tries to pay one. The contract refuses.
4. You and a friend vouch for a shop, and the shop gets paid. Your friend takes the vouch back, and the next payment is refused.

Every step is a real testnet transaction with an explorer link. The lab carries its own contract code, so it keeps working after a testnet reset.

## Where to see each judging criterion
| Criterion | Where to see it |
|---|---|
| **Working product (30)** | The [attack lab](https://orbit.zerobots.network/#lab) and the [app](https://orbit.zerobots.network/app.html). `bash scripts/demo.sh` ([AGENTS.md](AGENTS.md)) builds, runs 36 contract tests and 7 agent tests, deploys fresh contracts and prints a link for every transaction. Recorded run: [deployments/testnet-demo.md](deployments/testnet-demo.md) |
| **Innovation (25)** | Trust as something a payment can require: [Trust Pay](contracts/pay/src/lib.rs) refuses a payee who is too far from a seed, and [Agent Wallet](contracts/wallet/src/lib.rs) keeps an AI agent inside its owner's limits. The trust score updates incrementally and matches a full recount ([`update()`](contracts/trust/src/lib.rs)) |
| **Market fit (25)** | Payment agents, payout lists, community polls and any contract that needs to know who it deals with. Integration is one cross-contract call |
| **Code quality (20)** | Five small contracts with typed errors, events and expiry handling. Attack and property tests in [`contracts/trust/src/test.rs`](contracts/trust/src/test.rs) [`contracts/pay/src/test.rs`](contracts/pay/src/test.rs) and [`contracts/wallet/src/test.rs`](contracts/wallet/src/test.rs). CI on every push |

## The problem
Software now pays software. A spending limit decides how much can leave a wallet, but not whether the other side deserves it. An address tells you nothing about who is behind it.

- One index lists 1,880 paid x402 endpoints on Stellar from about 30 sellers. Around 1,200 of those endpoints pay into the same account.
- Four of eight x402 accounts checked received dust from a look-alike address 10 to 15 seconds after their first payment.

Source: [Fizzl Research, October 2026](https://fizzl.eu/research/x402-stellar-payments-october-2026/).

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

## Trust Pay
[`contracts/pay`](contracts/pay) moves a token only when Seamark knows the payee. The payer picks the furthest distance it accepts. If the check fails, the whole transaction fails and no money moves.

| Function | Who | What |
|---|---|---|
| `pay(from, to, token, amount, max_hops) -> u32` | `from` signs | pay if `to` is at most `max_hops` from a seed; returns the payee's hops |
| `pay_many(from, token, payments, max_hops)` | `from` signs | up to 20 payees in one transaction; if one fails the check, nobody is paid |
| `allowed(to, max_hops) -> bool` | anyone | would `pay` accept this payee? |
| `trust() -> Address` | anyone | the Seamark contract it asks, fixed at deployment |

It has no admin, never holds funds and works with any SEP-41 token. Errors: `#1 NotTrusted`, `#2 TooFar`, `#3 BadAmount`, `#4 BadBatch`. Event: `Paid` (from, to, token, amount, hops). On testnet: [`CDFJTPNLS5VPPYO5ZMLKAMX7LNGNAQFO27M2R2ZEG3XBEUTTXEG7UB7F`](https://stellar.expert/explorer/testnet/contract/CDFJTPNLS5VPPYO5ZMLKAMX7LNGNAQFO27M2R2ZEG3XBEUTTXEG7UB7F).

## Agent Wallet
[`contracts/wallet`](contracts/wallet) holds money that an AI agent can spend, but only inside its owner's rules. The agent's key can do one thing: ask for a payment. The contract refuses when a rule says no, whatever the agent was told.

| Function | Who | What |
|---|---|---|
| `pay(to, amount)` | agent signs | pay if every rule allows it |
| `why(to, amount) -> u32` | anyone | 0 when `pay` would work, otherwise the error number |
| `approve(to, amount)` | owner signs | allow one payment to this payee for about a day, even to a stranger; the daily limit still counts |
| `pause(paused)`, `set_rules(rules)`, `set_agent(agent)`, `withdraw(amount)` | owner signs | stop it, change it, swap a leaked key, take the money back |
| `state()`, `spent_today()` | anyone | rules, keys and today's spending |

Rules: `max_hops`, `per_payment`, `per_day` (UTC) and `first_payment` (to someone new). Errors: `#1 NotTrusted`, `#2 TooFar`, `#3 BadAmount`, `#4 Paused`, `#5 OverPayment`, `#6 OverDay`, `#7 OverFirst`. Events: `Spent`, `Approved`, `Changed`. A stolen agent key can still spend the rest of the day's limit on trusted payees.

Example on testnet: [`CCHZHTOXWNBGWF5L34BXYQUKQ5Z5AA2KSSMLQ5FYQZ7U57DOWVFN3QWG`](https://stellar.expert/explorer/testnet/contract/CCHZHTOXWNBGWF5L34BXYQUKQ5Z5AA2KSSMLQ5FYQZ7U57DOWVFN3QWG). [Make your own in the app](https://orbit.zerobots.network/app.html#agent).

## Helpers for developers
| Folder | What |
|---|---|
| [`sdk/`](sdk) | JavaScript package: `isTrusted`, `hops`, `vouchers`, and a Trust Pay operation |
| [`crates/seamark-gate`](crates/seamark-gate) | Rust: `require_trusted(&env, &trust, &who, max_hops)` for your own contract |
| [`mcp/`](mcp) | MCP server, so an AI assistant can check or compare addresses. Read-only, holds no keys |

They are not on npm or crates.io yet. Install them from a clone.

## Use it from your contract
```rust
#[contractclient(name = "TrustClient")]
pub trait Trust { fn is_trusted(env: Env, addr: Address) -> bool; }

// inside your function:
if !TrustClient::new(&env, &orbit_trust_id).is_trusted(&who) { panic_with_error!(&env, Error::NotTrusted); }
```
Two more working consumers ship in this repo:
- [`contracts/airdrop`](contracts/airdrop): **trusted-only airdrop**. One claim per trusted account until an end time. After the end, or an early `close()`, the admin can `withdraw` the leftover tokens. Works with any Stellar Asset Contract token.
- [`contracts/poll`](contracts/poll): **human poll**. One vote per trusted account until an end time. Results stay readable after it closes.

## Trusted-only spend policy for payment agents (x402)
[`agent/`](agent) is a small TypeScript payment agent. Before it pays or releases funds to an address, it reads the deployed Seamark contract on testnet and pays **only payees that are trusted within a hop threshold**. Everything else is refused and no money moves.
- [`agent/policy.ts`](agent/policy.ts): the gate, `decide(paymentRequired, policy, hopsOf)`. It takes an **x402 v2 `PaymentRequired`** (the body of a paid API's HTTP 402 answer) and picks the `exact` option on `stellar:testnet` in an allowed token. It enforces a per-payment cap, then reads `hops(payTo)` from Seamark. It fails closed: a bad amount, unknown token or failed trust lookup means no payment. 7 tests: `cd agent && node --test`.
- [`agent/run.ts`](agent/run.ts): a fresh Friendbot-funded demo agent pays the allowed payees with a real SEP-41 `transfer` of native test XLM.
- Recorded run: [deployments/agent-spend-policy.md](deployments/agent-spend-policy.md). Demo bob (1 hop) was paid ([tx](https://stellar.expert/explorer/testnet/tx/695063be312e1583c8474226b04a53fe0833203907a394a75e422b75b4ed8b54)), demo carol (2 hops, over a 1-hop policy) and demo bot1 (untrusted) were refused.

**What part of x402 this covers (honest):** the payer-side policy over x402 v2 payment requirements (`scheme`, `network`, `asset`, `amount`, `payTo`), plus settlement as a real on-chain SEP-41 transfer. **Not covered:** the HTTP round trip (the 402 body is built locally to stand in for a paid API) and facilitator `/verify` / `/settle` with a signed Soroban auth entry. We pay directly because the public testnet facilitators default to testnet USDC, which needs a trustline and a faucet. The gate is one function, so it can run before `@x402/stellar`'s client signs: `decide()` first, then sign only when it returns `pay: true`.

## Contract API
**Seamark (`contracts/trust`)**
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

Events: `Vouched`, `Unvouched`, `Trusted` (with hops), `Untrusted` (emitted for every account whose status changes, including cascades), `AdminChanged`, plus `Claimed`, `Withdrawn`, `Voted` and `Paid` in the consumers. The app's activity feed reads them with `getEvents`.

Errors:
- Trust: `#1 SelfVouch`, `#2 LimitReached`, `#3 AlreadyVouched`, `#4 NotVouched`, `#5 VouchersFull`, `#6 TooManySeeds`.
- Airdrop: `#1 NotTrusted`, `#2 AlreadyClaimed`, `#3 Ended`, `#4 NotEnded`.
- Poll: `#1 NotTrusted`, `#2 AlreadyVoted`, `#3 BadOption`, `#4 Closed`.

## Tested against attacks
`cargo test` runs 36 tests (18 trust, 7 pay, 7 agent wallet, 2 airdrop, 1 poll, 1 helper crate):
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
| A bot ring asks Trust Pay for money | refused; the payer's balance does not change |
| One untrusted payee in a batch | nobody in the batch is paid |
| A vouch is taken back between two payments | the second payment is refused |
| 2,000 random payments, approvals, pauses and new days on an Agent Wallet | no day goes over its limit, and no stranger is paid without approval |
| The agent's key tries to withdraw, unpause, approve or change rules | rejected |
| Bot claims the airdrop or votes; human claims or votes twice | rejected |
| Claim or vote after the end; withdraw before the end; withdraw without the admin | rejected; after the end the admin withdraws exactly the leftover |

The same story also ran **on testnet** with real transactions: [deployments/testnet-demo.md](deployments/testnet-demo.md).

## How to run
Needs Rust with the `wasm32v1-none` target and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) (v30+).
```bash
rustup target add wasm32v1-none
stellar contract build          # builds all five contracts (some tests import the trust wasm)
cargo test                      # 36 tests
# deploy your own copy to testnet (full commands in deployments/testnet.md)
stellar keys generate orbit-admin --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/orbit_trust.wasm --source orbit-admin --network testnet --alias orbit-trust -- --admin $(stellar keys address orbit-admin)
stellar contract deploy --wasm target/wasm32v1-none/release/orbit_pay.wasm --source orbit-admin --network testnet --alias orbit-pay -- --trust <orbit-trust id>
# then deploy orbit-airdrop and orbit-poll the same way and replay the scenario (creates and funds alice … bot3):
STELLAR=stellar bash scripts/testnet-demo.sh   # writes deployments/testnet-demo.md
```

The website in [`docs/`](docs) has no build step: `cd docs && python3 -m http.server 8080`.

## Known limits (honest)
- The contracts have not been audited. Testnet only.
- Trusted means people in the web vouch for the account. It says nothing about the quality of what they sell.
- Trust Pay guards only the payments sent through it.
- Seeds are chosen by one admin key (now rotatable). A DAO or multisig admin is the obvious next step.
- A web of trust slows bot farms down. It doesn't make them impossible if real trusted people sell their vouches: two colluders can lift a bounded farm (13 bots at hop 1, more if the colluders are seeds), never an unbounded one.
- Network limits: one call may write at most 200 entries, so a single change that flips a very large subtree at once could be refused. The 3-vouch and 4-hop caps bound this at 120 changed accounts in theory. Real cascades in tests and on testnet are a handful.
- The activity feed only shows the RPC's recent history (testnet keeps about 7 days). The scripted scenario file keeps the permanent tx links.

## Roadmap
- [x] Core contract, attack tests, testnet deploy with a real scenario
- [x] Trusted-only airdrop and human poll consumers
- [x] Web app: Varial (formerly Freighter) wallet, vouch / claim / vote, address check, live graph
- [x] v2: per-account storage, incremental updates with `MAX_HOPS`, anti-griefing voucher cap, admin rotation, paginated member index, airdrop end/withdraw, poll end, event feed, SRI on CDN scripts
- [x] Demo video (2 min): https://youtu.be/NC2DObykWjs
- [x] Trusted-only spend policy for payment agents (x402 v2 payment requirements), with a real testnet payment
- [x] AGENTS.md and one-command demo (`bash scripts/demo.sh`)
- [x] Trust Pay: the check enforced on chain, for one payee or a batch of 20
- [x] Attack lab: deploy and attack your own web of trust from the browser, no wallet
- [x] New website, installable app with list checking and look-alike detection, full docs
- [x] Agent Wallet: limits per payment, per day and per new payee, one-time approvals, pause
- [x] Pay tab with payment links, QR codes, receipts and paying a CSV list; saved people, planets for addresses, what-if preview, replay
- [x] JavaScript package, Rust helper and MCP server; daily look-alike game; tour with live checks
- Next: a smart-account policy, so the account itself refuses untrusted payees; a shared admin for seeds; the full x402 round trip

## License
MIT. Made by the ZeroBots developer (contact@zerobots.network). Same idea as our Vouchbook entry on Gno, written fresh in Rust for Soroban during this hackathon.
