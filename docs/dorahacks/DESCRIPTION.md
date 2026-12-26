![Know who you're paying: a trusted payee is paid, a bot is refused](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/motion/hero-2.gif)

# Should I pay this address?

A Stellar address tells you nothing about who is behind it. **Seamark** does. Ships look for a seamark before they enter a harbour. You look here before you pay. People you trust vouch for other people, and one call checks an address **before the money moves**. If nobody trusted stands behind it, the contract refuses.

### [Attack it yourself, no wallet needed](https://orbit.zerobots.network/#lab)

[Open the app](https://orbit.zerobots.network/app.html) | [Judge tour, 3 min](https://orbit.zerobots.network/judge.html) | [Docs](https://orbit.zerobots.network/docs.html) | [Video, 2 min](https://youtu.be/NC2DObykWjs) | [Code](https://github.com/zero-bots/orbit-trust)

---

## Try it in one minute

1. Open the [attack lab](https://orbit.zerobots.network/#lab) and press **Play the whole attack**.
2. Bots vouch for each other, then ask to be paid. The contract says no.
3. Two trusted people vouch for a shop. The shop is paid.
4. One takes the vouch back. The next payment is refused.

It runs on fresh contracts on Stellar testnet, and every transaction has an explorer link.

![The attack lab with every transaction listed](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/shots/lab.png)

---

## Why now

Software now pays software. A spending limit decides how much can leave a wallet, not who deserves it.

- **About 1,200 of 1,880** paid x402 endpoints in one Stellar index pay into the same account. The list doesn't say so.
- **4 of 8** accounts checked got dust from a look-alike address within 15 seconds of their first payment.

Source: [Fizzl Research, October 2026](https://fizzl.eu/research/x402-stellar-payments-october-2026/)

---

## How trust travels

![One vouch is not enough, two bring you in, bots stay outside](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/motion/how-2.gif)

- A few **seed** accounts start the web.
- **Two trusted vouches** bring a new account in.
- Each step out adds one **hop**, up to four.
- Everyone has **three vouches** to give, and can take one back.

A ring of bots has no path from a seed, so it stays outside.

---

## One app for people

![The app on three phones: check an address, pay it, set an agent's rules](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/motion/app-2.gif)

**Check** who vouches for an address. **Pay** one person or 20 at once, with a receipt. **See** the whole web, and who falls out if a vouch is taken back. It installs on a phone from the browser.

---

## A wallet for AI agents

![An agent pays Bob, then is refused for a stranger and for going over the limit](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/motion/agent-2.gif)

You put money in and set the rules: who, how much at once, how much a day. The contract keeps them, whatever the agent was told. You can pause it or take the money back.

---

## One call for developers

```rust
#[contractclient(name = "TrustClient")]
pub trait Trust { fn is_trusted(env: Env, addr: Address) -> bool; }

if !TrustClient::new(&env, &trust_id).is_trusted(&who) {
    panic_with_error!(&env, Error::NotTrusted);
}
```

There is also a JavaScript package, a Rust helper and a read-only MCP server for AI assistants. They install from the [repository](https://github.com/zero-bots/orbit-trust).

**Live on testnet:** [Seamark](https://stellar.expert/explorer/testnet/contract/CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2) | [Trust Pay](https://stellar.expert/explorer/testnet/contract/CDFJTPNLS5VPPYO5ZMLKAMX7LNGNAQFO27M2R2ZEG3XBEUTTXEG7UB7F) | [Agent Wallet](https://stellar.expert/explorer/testnet/contract/CCHZHTOXWNBGWF5L34BXYQUKQ5Z5AA2KSSMLQ5FYQZ7U57DOWVFN3QWG) | [Claim](https://stellar.expert/explorer/testnet/contract/CCHOY2TAM7F7V7CKUXIDDFMZTKLVF5IULXW7WD6QGEJQHWSPXO5I2E2I) | [Poll](https://stellar.expert/explorer/testnet/contract/CAKFGXF7U5VUNQ6QIAGFQ2BBFZRKXN6GQEW5IXLTOGYVXSEAR3IPC6K3)

---

## What we tried to break

![36 contract tests, 3,500 random moves with no rule broken, 0 of 30 bots let in by one insider](https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/motion/proof-2.gif)

- **Two trusted people cheating together** can bring in 13 bots, then nobody after that.
- **One untrusted name in a batch** means nobody in the batch is paid.
- **From 4 to 303 accounts,** a check still reads two ledger entries.

One command builds, tests, deploys fresh contracts and prints a link for every transaction: `bash scripts/demo.sh`

---

## For the judges

- **Working product:** the [attack lab](https://orbit.zerobots.network/#lab) and the [app](https://orbit.zerobots.network/app.html), both on testnet.
- **Innovation:** trust becomes a condition of the payment itself, checked on chain.
- **Market fit:** payment agents, payout lists, shops, and any contract that needs to know who it deals with.
- **Code quality:** five small contracts, 36 contract tests, 12 JavaScript tests, typed errors and CI.

---

## What it can't do yet

- It runs on testnet only and has no audit.
- One admin key picks the seeds. A shared admin comes next.
- People can sell vouches. The damage is limited, not zero.
- The agent reads x402 payment requests, but the full round trip through a facilitator isn't built.
- Trusted means people vouch for the account, not that what it sells is good.

Seamark was submitted as Orbit Trust. The repository and web address keep that name so every link still works.

All code was written during the hackathon. The idea is the same as our earlier Vouchbook entry on Gno, written fresh in Rust for Soroban.

Built by the ZeroBots developer. contact@zerobots.network
