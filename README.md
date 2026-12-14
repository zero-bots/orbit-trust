<img src="docs/dorahacks/logo.svg" width="72" alt="Orbit Trust logo">

# Orbit Trust

**A web of trust on Soroban. Real people vouch for real people, so airdrops and polls can keep bot farms out with one contract call.**

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). Live on Stellar testnet — see [deployments/testnet.md](deployments/testnet.md).

**Web app:** https://orbit.zerobots.network (live graph, address check, Freighter wallet to vouch / claim / vote, and a labelled in-browser demo mode). Source: [`docs/index.html`](docs/index.html), a single static page that talks to Soroban RPC directly.

## The problem
Airdrops, polls and quests get drained by bot farms: one person, hundreds of wallets. Captchas don't stop scripts, and KYC scares off the real users.

## How it works
- A few **seed** accounts are trusted (the admin is the first seed).
- Any account becomes **trusted once 2 trusted accounts vouch for it**.
- Each account can hold only **3 active vouches**. You can take a vouch back (`unvouch`) to use the slot elsewhere.
- Trust is recomputed hop by hop from the seeds. `hops(addr)` says how far an account is from a seed (0 = seed, -1 = not trusted).

**Why bot farms lose:** bots can vouch for each other all day, but trust only flows *out from the seeds*. A ring of bots that never gets two trusted vouchers stays at `-1`, no matter how big it is. One compromised friend can't let a farm in either: one trusted voucher is never enough.

## Use it from your contract
```rust
#[contractclient(name = "TrustClient")]
pub trait Trust { fn is_trusted(env: Env, addr: Address) -> bool; }

// inside your function:
if !TrustClient::new(&env, &orbit_trust_id).is_trusted(&who) { panic_with_error!(&env, Error::NotTrusted); }
```
Two working examples ship in this repo:
- [`contracts/airdrop`](contracts/airdrop): **trusted-only airdrop**, one claim per trusted account (any Stellar Asset Contract token).
- [`contracts/poll`](contracts/poll): **human poll**, one vote per trusted account.

## Contract API (`contracts/trust`)
| Function | Who | What |
|---|---|---|
| `vouch(from, to)` | `from` signs | vouch for `to` (max 3, no self-vouch, no duplicates) |
| `unvouch(from, to)` | `from` signs | take a vouch back |
| `add_seed(addr)` / `remove_seed(addr)` | admin signs | manage the roots of trust |
| `is_trusted(addr) -> bool` | anyone | the one call other contracts need |
| `hops(addr) -> i32` | anyone | distance from a seed, -1 if untrusted |
| `vouchers(addr)`, `vouched_for(addr)`, `seeds()`, `trusted()` | anyone | read the graph |

Events: `Vouched`, `Unvouched`, `Trusted`, `Untrusted` (emitted for every account whose status changes), so indexers and UIs can follow trust live.
Errors: `#1 SelfVouch`, `#2 LimitReached`, `#3 AlreadyVouched`, `#4 NotVouched`. Airdrop: `#1 NotTrusted`, `#2 AlreadyClaimed`. Poll: `#1 NotTrusted`, `#2 AlreadyVoted`, `#3 BadOption`.

## Tested against attacks
`cargo test` runs 11 tests, including:
| Attack | Result |
|---|---|
| Dense ring of 4 bots, every bot vouching for all others | all stay untrusted |
| 30-bot farm plus one trusted insider who spends all 3 vouches on bots | 0 bots trusted |
| Removing a seed | trust it carried is withdrawn down the chain |
| Unvouching | the account drops back below the threshold |
| Self-vouch, 4th vouch, duplicate vouch, unvouching a stranger | rejected with a typed error |
| Vouching or adding a seed without the right signature | rejected (`require_auth`) |
| Bot claims the airdrop / votes; human claims or votes twice | rejected |

The same scenario also ran **on testnet** with real transactions: [deployments/testnet-demo.md](deployments/testnet-demo.md) (bot ring stays at -1, bot claim and bot vote rejected, bob claims once, poll ends 2–0).

## How to run
Needs Rust with the `wasm32v1-none` target and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) (v30+).
```bash
rustup target add wasm32v1-none
stellar contract build          # builds all three contracts (airdrop/poll tests import the trust wasm)
cargo test                      # 11 tests
# deploy your own copy to testnet
stellar keys generate me --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/orbit_trust.wasm --source me --network testnet --alias orbit-trust -- --admin $(stellar keys address me)
# then, after creating the alice … bot3 keys' aliases as in the script:
STELLAR=stellar bash scripts/testnet-demo.sh   # replays the scenario and writes deployments/testnet-demo.md
```

## Known limits (honest)
- The whole graph lives in one instance-storage entry and is recomputed on every change. That is fine for a few hundred accounts; real scale needs per-account entries and incremental updates.
- Seeds are chosen by one admin. A DAO or multisig admin is the obvious next step.
- A web of trust slows bot farms down; it doesn't make them impossible if real trusted people sell their vouches.

## Roadmap (this hackathon)
- [x] Core contract, attack tests, testnet deploy with a real scenario
- [x] Trusted-only airdrop and human poll consumers
- [x] Web app: Freighter wallet, vouch / claim / vote, address check, live graph, labelled demo mode
- [ ] 2–3 minute video

## License
MIT. Made by the ZeroBots developer (contact@zerobots.network). Same idea as our Vouchbook entry on Gno, written fresh in Rust for Soroban during this hackathon.
