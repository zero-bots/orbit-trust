![Orbit Trust: know who you're paying](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/shots/cover.png)

# Orbit Trust

**Know who you're paying on Stellar.** Orbit Trust is a web of trust on Soroban. Trusted people vouch for people, and any app, agent or contract can check an address with one call before money moves.

| | |
|---|---|
| **Website** | https://orbit.zerobots.network |
| **Attack lab, no wallet needed** | https://orbit.zerobots.network/#lab |
| **3-minute tour for judges** | https://orbit.zerobots.network/judge.html |
| **App, also on your phone** | https://orbit.zerobots.network/app.html |
| **Docs** | https://orbit.zerobots.network/docs.html |
| **Demo video, 2 min** | https://youtu.be/NC2DObykWjs |
| **Source, MIT** | https://github.com/zero-bots/orbit-trust |

## Try it in one minute

1. Open the [attack lab](https://orbit.zerobots.network/#lab) and press **Play the whole attack**.
2. Your browser deploys a fresh Orbit Trust and Trust Pay on Stellar testnet, with seven throwaway accounts. Three of them are bots.
3. The bots vouch for each other in every way they can. The agent tries to pay one, and the contract refuses.
4. You and a friend vouch for a shop, and the shop gets paid. Your friend takes the vouch back, and the next payment is refused.

You need no wallet and no sign-up. Every transaction has an explorer link. The lab brings its own contract code, so it keeps working after a testnet reset.

![The attack lab: bots outside the orbit, every transaction listed](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/shots/lab.png)

## Where to see each judging criterion

| Criterion | Where to see it |
|---|---|
| **Working product (30)** | The [attack lab](https://orbit.zerobots.network/#lab), the [app](https://orbit.zerobots.network/app.html), and `bash scripts/demo.sh`, which builds, tests, deploys fresh contracts and prints a link for every transaction |
| **Innovation (25)** | Trust as something a payment can require. Trust Pay refuses a payee who is too far from a seed, on chain. Agent Wallet keeps an AI agent inside its owner's limits, whatever it was told |
| **Market fit (25)** | Payment agents, payout lists, community polls, and any contract that needs to know who it deals with. Integration is one cross-contract call |
| **Code quality (20)** | Five small contracts, 36 contract tests and 12 JavaScript tests, typed errors, events, and CI on every push |

## The problem

Software now pays software. A spending limit decides how much can leave a wallet, but not whether the other side deserves it.

- One index lists **1,880 paid x402 endpoints** on Stellar from about 30 sellers. Around 1,200 of them pay into the same account, and nothing in the list says so.
- **Four of eight** x402 accounts checked received dust from a look-alike address 10 to 15 seconds after their first payment.

Source: [Fizzl Research, October 2026](https://fizzl.eu/research/x402-stellar-payments-october-2026/).

## How it works

- **Seeds start the web.** The admin picks a few accounts, 50 at most.
- **Two trusted vouches bring an account in.** One is never enough.
- **Every step out adds a hop, up to four.** `hops(address)` returns 0 for a seed, 1 to 4 when trusted and -1 when not.
- **Everyone has three vouches to give,** and can take one back. Accounts that depended on it drop out in the same transaction.

Bots can vouch for each other all day. Trust only flows out from the seeds, so a ring of bots stays at -1. If two trusted people cheat together, they can bring in 13 bots at one hop (3, then 4, then 6) and nobody after that. We test this.

## The contracts

| Contract | What it does | Testnet |
|---|---|---|
| **Orbit Trust** | Holds the web: vouch, unvouch, seeds, `is_trusted`, `hops` | [CCY7JV5V…GUTR2](https://stellar.expert/explorer/testnet/contract/CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2) |
| **Trust Pay** | Moves a token only when the payee is close enough. One payee or a batch of 20: everyone passes or nobody is paid. No admin, never holds funds | [CDFJTPNL…G7UB7F](https://stellar.expert/explorer/testnet/contract/CDFJTPNLS5VPPYO5ZMLKAMX7LNGNAQFO27M2R2ZEG3XBEUTTXEG7UB7F) |
| **Agent Wallet** | Holds money an agent can spend inside the owner's rules: one payment, one day, first time with someone, distance. The owner can approve one payment, pause, or take the money back | [CCHZHTOX…FN3QWG](https://stellar.expert/explorer/testnet/contract/CCHZHTOXWNBGWF5L34BXYQUKQ5Z5AA2KSSMLQ5FYQZ7U57DOWVFN3QWG) |
| **Claim** | One claim per trusted account until an end time | [CCHOY2TA…I2E2I](https://stellar.expert/explorer/testnet/contract/CCHOY2TAM7F7V7CKUXIDDFMZTKLVF5IULXW7WD6QGEJQHWSPXO5I2E2I) |
| **Poll** | One vote per trusted account until an end time | [CAKFGXF7…IPC6K3](https://stellar.expert/explorer/testnet/contract/CAKFGXF7U5VUNQ6QIAGFQ2BBFZRKXN6GQEW5IXLTOGYVXSEAR3IPC6K3) |

Any Soroban contract can use it:

```rust
#[contractclient(name = "TrustClient")]
pub trait Trust { fn is_trusted(env: Env, addr: Address) -> bool; }

if !TrustClient::new(&env, &trust_id).is_trusted(&who) {
    panic_with_error!(&env, Error::NotTrusted);
}
```

## The app

![The app on a phone: check an address, see the web, run the lab](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/shots/phones.png)

- **Check** one address and see who vouches for it, how far it is from a seed, and what is missing when it isn't trusted. Save people, and see what changed since you last looked.
- **Pay** shows the payment in plain words before you sign, then gives a receipt anyone can open. It also makes payment links with a QR code and pays up to 20 people from a CSV file in one transaction.
- **Agent** makes an Agent Wallet from a sentence such as "people I know, 5 at a time, 10 a day". Then you try to trick it.
- **Check a list** takes up to 200 pasted addresses, flags look-alikes and exports CSV.
- **Web** draws every account in orbit, replays how it grew, and previews who falls out if a vouch is taken back.
- **Lab** runs the attack.
- **You** is for vouching and asking for a vouch. Use a test account, or connect Varial (formerly Freighter).
- **[Play](https://orbit.zerobots.network/play.html)** is a daily five-question game that teaches people to spot a look-alike address.

It installs on a phone from the browser.

![Agent Wallet: a payment to a bot and one over the limit are refused](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/shots/agent.png)

## Payment agents (x402)

The agent in `agent/` reads an x402 v2 payment request and asks five questions before it signs: valid format, known token, under the cap, real address, close enough to a seed. A no or an error means no payment.

Recorded on testnet with a limit of 1 hop ([run](https://github.com/zero-bots/orbit-trust/blob/main/deployments/agent-spend-policy.md)):

| Payee (test account) | Hops | Result |
|---|---|---|
| Bob | 1 | [Paid 1 test XLM](https://stellar.expert/explorer/testnet/tx/695063be312e1583c8474226b04a53fe0833203907a394a75e422b75b4ed8b54) |
| Carol | 2 | Refused: past the limit |
| Bot 1 | -1 | Refused: not trusted |

**Not covered yet:** the HTTP 402 round trip and settlement through a facilitator. The demo builds the 402 answer locally.

## For developers

- **JavaScript package** in `sdk/`: `isTrusted`, `hops`, `vouchers`, and a Trust Pay operation.
- **Rust helper** in `crates/orbit-gate`: one line lets only trusted accounts into a contract function.
- **MCP server** in `mcp/`: an AI assistant can check or compare addresses. It is read-only and holds no keys.

They install from the repository and are not on npm or crates.io yet.

## What we tried to break

| Attack | Result |
|---|---|
| Four bots, each vouching for all the others | None trusted |
| 30 bots and one trusted insider who spends all three vouches on them | None trusted |
| Two trusted people working together | 13 bots get in, then nobody |
| 1,500 random changes | Every result matches a full recount from the seeds |
| 30 bots filling a real person's list | A trusted voucher still gets in and replaces a bot |
| A bot ring asking Trust Pay for money | Refused, and the payer's balance doesn't change |
| 2,000 random moves on an Agent Wallet | No day goes over its limit, and no stranger is paid without approval |
| One untrusted name in a batch | Nobody in the batch is paid |
| Growing the web from 4 to 303 accounts | A check still reads two ledger entries |

## Run it

Needs Rust and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) v30+.

```bash
git clone https://github.com/zero-bots/orbit-trust && cd orbit-trust
rustup target add wasm32v1-none
stellar contract build
cargo test             # 36 tests
bash scripts/demo.sh   # everything at once, with a fresh run on testnet
```

**Built with:** Rust and `soroban-sdk` 30, a static website with `@stellar/stellar-sdk` 17.5 and no build step, and a TypeScript agent on Node.js.

## Known limits

- One admin key picks the seeds. A shared admin is the next step.
- People can sell vouches. The damage is limited, not zero.
- Trusted means people vouch for the account. It says nothing about the quality of what they sell.
- Testnet only, and no audit yet.

## Next

- A smart-account policy, so the account itself refuses untrusted payees.
- A shared admin for seeds.
- The full x402 round trip.

All code was written during the hackathon. The idea is the same as our earlier Vouchbook entry on Gno, written fresh in Rust for Soroban.

Built by the ZeroBots developer. contact@zerobots.network
