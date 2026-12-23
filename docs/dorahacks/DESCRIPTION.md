![Orbit Trust logo](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/logo.png)

# Orbit Trust

**A web of trust on Soroban: real people vouch for real people, so airdrops and polls can keep bot farms out with one contract call.**

## Live links

| | |
|---|---|
| **Web app (live on Stellar testnet)** | https://orbit.zerobots.network |
| **Source (MIT)** | https://github.com/zero-bots/orbit-trust |
| **Testnet scenario, every tx linked** | https://github.com/zero-bots/orbit-trust/blob/main/deployments/testnet-demo.md |
| **Deployment record** | https://github.com/zero-bots/orbit-trust/blob/main/deployments/testnet.md |

## Try it in 1 minute

1. Open https://orbit.zerobots.network. The green **Live · Stellar testnet** badge means the graph, poll, airdrop and activity feed are read from the deployed contracts through Soroban RPC.
2. Paste an address into **Check an address**. For example bob, `GDRFIIZPDR7ZXFIPPSBG3BAVBFOLAGKBZHLHQZ5EE5NCJVIVMQQTLBQF`, shows *trusted · 1 hop*, vouched for by admin and alice.
3. Connect Varial (formerly Freighter, set to Testnet) to vouch, claim 1 test XLM, or vote with your own testnet account. If you are not trusted, the contracts refuse the claim and the vote.
4. Switch to **Simulation** and add a bot farm: 10 bots vouching for each other stay at 0 trusted. The simulation runs only in your browser and is labelled "not on chain".

## The problem

Airdrops, polls and quests get drained by bot farms: one person, hundreds of wallets. Captchas don't stop scripts, and KYC scares off real users. Soroban apps need an open, on-chain answer to one question: **is this account a real person?**

## How it works

- **Seeds.** A few seed accounts are trusted. The admin is the first seed; there are at most 50 seeds.
- **2 trusted vouches = trusted.** Any account becomes trusted once 2 trusted accounts vouch for it, as long as that puts it at most **4 hops** from a seed (`MAX_HOPS`).
- **3 vouches each.** Each account can give only 3 active vouches. `unvouch` takes one back, and trust is withdrawn down the chain (cascade).
- **One call for other contracts.** `is_trusted(addr)` reads one storage entry, however big the graph grows. `hops(addr)` gives the distance from a seed (0 for a seed, -1 when not trusted).

**Why bot farms lose.** Trust only flows out from the seeds. A ring of bots without two trusted vouchers stays at -1, however big it is. One compromised friend is never enough. Two colluding humans can lift only a bounded farm: `MAX_HOPS` caps it at 13 bots for two colluders at hop 1 (3 + 4 + 6 layer by layer, tested).

## The contracts (Stellar testnet)

3 contracts, deployed 2026-12-14 from the admin `GCAIDJHJUT2YZIHACH6DNISYJ4YZMK55LKFMEXCH4CLRDJHH5COIVLEO` (testnet-only key).

| Contract | What it does | Testnet ID |
|---|---|---|
| **Orbit Trust** (`contracts/trust`) | The web of trust: vouch, unvouch, seeds, `is_trusted`, `hops`, paginated member index | [`CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2`](https://stellar.expert/explorer/testnet/contract/CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2) |
| **Trusted-only airdrop** (`contracts/airdrop`) | One claim per trusted account (1 test XLM), ends 2027-03-31 00:00 UTC; the admin withdraws the leftover after the end | [`CCHOY2TAM7F7V7CKUXIDDFMZTKLVF5IULXW7WD6QGEJQHWSPXO5I2E2I`](https://stellar.expert/explorer/testnet/contract/CCHOY2TAM7F7V7CKUXIDDFMZTKLVF5IULXW7WD6QGEJQHWSPXO5I2E2I) |
| **Human poll** (`contracts/poll`) | One vote per trusted account, closes 2027-03-31 00:00 UTC; results stay readable | [`CAKFGXF7U5VUNQ6QIAGFQ2BBFZRKXN6GQEW5IXLTOGYVXSEAR3IPC6K3`](https://stellar.expert/explorer/testnet/contract/CAKFGXF7U5VUNQ6QIAGFQ2BBFZRKXN6GQEW5IXLTOGYVXSEAR3IPC6K3) |

Any Soroban contract can use it the same way the airdrop and poll do:

```rust
#[contractclient(name = "TrustClient")]
pub trait Trust { fn is_trusted(env: Env, addr: Address) -> bool; }

// inside your function:
if !TrustClient::new(&env, &orbit_trust_id).is_trusted(&who) {
    panic_with_error!(&env, Error::NotTrusted);
}
```

## A real scenario on testnet

The scripted scenario ([testnet-demo.md](https://github.com/zero-bots/orbit-trust/blob/main/deployments/testnet-demo.md)) ran with real transactions on 2026-12-14:

- bob becomes trusted at 1 hop, carol at 2 hops.
- A 3-bot ring vouches for itself, and carol (trusted) vouches into it: the bots stay at -1.
- alice unvouches bob: bob **and** carol lose trust (cascade). Re-vouching restores both.
- bob claims 1 XLM from the airdrop; his second claim, a bot's claim, and an early withdraw are rejected.
- bob and carol vote Yes; a bot's vote is rejected.
- End state: 4 trusted of 7 members, poll results `[2, 0]`, 1 airdrop claim.

## Screenshots

**Live web of trust.** Seeds yellow, trusted accounts blue on rings by hops, the bot ring red.

![Live graph](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/shot-live.png)

**Address check, poll and airdrop**, read from the contracts.

![Address check and poll](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/shot-check-poll.png)

**Activity feed** from contract events (`getEvents`), including the unvouch cascade.

![Activity feed](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/shot-activity.png)

**Simulation.** A 10-bot farm in the browser: 0 of 10 bots trusted.

![Simulation](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/shot-simulation.png)

## Features

| Feature | Details |
|---|---|
| `is_trusted` in one read | A test grows the graph from 4 to 303 accounts; `is_trusted` still reads 2 ledger entries and writes 0 |
| Incremental updates | A vouch, unvouch or seed change re-evaluates only the accounts it affects; checked against a full BFS recompute on 1,500 random graph changes |
| Bounded collusion | `MAX_HOPS` = 4: two colluders at hop 1 can lift at most 13 bots (tested) |
| Anti-griefing voucher cap | 32 incoming vouchers per account; a trusted voucher evicts an untrusted one, so bots can't lock a real person out |
| Per-account storage with TTL | Persistent entries per account, extended to about 30 days on each write; empty lists are deleted |
| Safe admin rotation | `set_admin` needs both the old and the new admin to sign |
| Two working consumers | Trusted-only airdrop (any Stellar Asset Contract token, end time, withdraw) and human poll (end time) |
| Events | `Vouched`, `Unvouched`, `Trusted`, `Untrusted` (also for every cascaded account), `AdminChanged`, `Claimed`, `Withdrawn`, `Voted` |
| Web app | Live graph, address check, activity feed, Varial (formerly Freighter) wallet to vouch / claim / vote, labelled in-browser simulation; one static page talking to Soroban RPC directly |

## Tested against attacks

`cargo test` runs 21 tests (18 trust, 2 airdrop, 1 poll), all passing:

| Attack / property | Result |
|---|---|
| Dense ring of 4 bots, every bot vouching for all others | all stay untrusted |
| 30-bot farm plus one trusted insider who spends all 3 vouches on bots | 0 bots trusted |
| Two colluding trusted humans recruit bots layer by layer | exactly 13 bots trusted, then every further recruit stays at -1 |
| A trusted bot ring loses one of its 2 seeds | all 4 bots drop to -1 (termination in a cycle) |
| 1,500 random vouch / unvouch / add_seed / remove_seed steps | every account's hops equal a full BFS recompute after every step |
| 30 bots fill a human's 32-voucher list | the next bot gets `VouchersFull`; a trusted human still gets in |
| Self-vouch, 4th vouch, duplicate vouch, 51st seed, missing signatures | rejected |
| Bot claims or votes; human claims or votes twice; claim after the end; early withdraw | rejected |

## How to run locally

Needs Rust with the `wasm32v1-none` target and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) (v30+).

```bash
git clone https://github.com/zero-bots/orbit-trust && cd orbit-trust
rustup target add wasm32v1-none
stellar contract build    # builds all three contracts (airdrop/poll tests import the trust wasm)
cargo test                # 21 tests
# deploy your own copy to testnet (full commands in deployments/testnet.md)
stellar keys generate orbit-admin --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/orbit_trust.wasm \
  --source orbit-admin --network testnet --alias orbit-trust -- --admin $(stellar keys address orbit-admin)
# deploy orbit-airdrop and orbit-poll the same way, then replay the scenario:
STELLAR=stellar bash scripts/testnet-demo.sh   # writes deployments/testnet-demo.md
```

The web app is `docs/index.html`, a single static page: open it in a browser or serve the `docs/` folder.

## Tech stack

- **Contracts:** Rust, `soroban-sdk` 30.0.0, built for `wasm32v1-none` with the Stellar CLI
- **Web app:** one static HTML page, `@stellar/stellar-sdk` 17.5.0 (Soroban RPC), `@stellar/freighter-api` 6.0.1, inline SVG graph, hosted on GitHub Pages
- **Network:** Stellar testnet

## Known limits

- Seeds are chosen by one admin key (rotatable). A DAO or multisig admin is the next step.
- A web of trust slows bot farms down; it can't stop real trusted people who sell their vouches. Two colluders can lift a bounded farm, never an unbounded one.
- The activity feed shows only the RPC's recent history (testnet keeps about 7 days); the scenario file keeps the permanent tx links.

## Roadmap

- The HTTP 402 round trip and facilitator settlement for the payment agent.
- A multisig or DAO admin for seeds.
- More uses of the trusted-only policy, such as unlocking content, not only payments.

## AI use

Built with help from Claude (code, tests and docs drafts). The developer reviewed the code, ran the tests and the testnet scenario, and checked every figure against the repo and the chain.

---

Built by the ZeroBots developer · contact@zerobots.network
