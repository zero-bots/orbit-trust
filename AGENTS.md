# AGENTS.md

Instructions for AI coding agents and judges who want to build, test and run Orbit Trust.

## One command
```bash
bash scripts/demo.sh            # build + tests + live read + fresh end-to-end run on Stellar testnet (about 5 min on a cold clone, 2 min after)
OFFLINE=1 bash scripts/demo.sh  # build + tests only (no network needed)
```
It prints `PASS` / `FAIL` per check, every transaction as a stellar.expert link, and exits non-zero if anything fails.
The end-to-end part deploys **new** copies of the contracts with **new throwaway demo accounts** (`demo-admin`, `demo-alice`, `demo-bob`, `demo-bot1`, `demo-bot2`) funded by Friendbot. They are test accounts, not real users. Their keys are stored in `.demo/` (git-ignored), so your own `~/.config/stellar` is not touched.

## Requirements
- Rust (stable) with `rustup target add wasm32v1-none`
- Stellar CLI v30+ (`stellar`, or `STELLAR=/path/to/stellar bash scripts/demo.sh`)
- Node.js 22.18+ (runs the TypeScript agent in `agent/` directly, no build step; `scripts/demo.sh` runs `npm install` there the first time)

## Layout
| Path | What |
|---|---|
| `contracts/trust` | the web of trust (`vouch`, `unvouch`, `is_trusted`, `hops`, …) and its tests (`src/test.rs`) |
| `contracts/pay` | Trust Pay: a token transfer that fails unless the payee is trusted within `max_hops`; tests in `src/test.rs` |
| `contracts/wallet` | Agent Wallet: money an agent can spend only inside its owner's rules; tests in `src/test.rs` |
| `crates/orbit-gate` | Rust helper for other contracts: `require_trusted` |
| `sdk/`, `mcp/` | JavaScript package, and an MCP server built on it (run `npm install` in `sdk` first) |
| `contracts/airdrop`, `contracts/poll` | consumer contracts that call `is_trusted` |
| `agent/` | trusted-only spend policy for payment agents (x402-style payment requirements) |
| `docs/` | the website, no build step: `index.html` (home and attack lab), `app.html` (the app), `docs.html` (docs), `play.html` (daily game), `judge.html` (tour and live checks), `js/`, `css/` |
| `docs/js/lab.js` | the attack lab: deploys fresh contracts from the browser with throwaway accounts |
| `docs/wasm/` | the compiled contracts that the lab and the Agent tab deploy. `orbit_trust.wasm` is built with Rust 1.100.1, the version used for the testnet deployment, so `judge.html` can compare it byte for byte |
| `docs/vendor/` | pinned copies of `@stellar/stellar-sdk` 17.5.0 and `@stellar/freighter-api` 6.0.1, `qrcode-generator` 2.0.4 and `jsqr` 1.4.0 |
| `deployments/` | testnet contract IDs and recorded runs with tx links |
| `scripts/demo.sh` | the one-command demo; `scripts/testnet-demo.sh` replays the full scenario on the deployed contracts (needs the deployer key) |

## Commands
```bash
stellar contract build   # build all contracts (some tests import the trust wasm, so build before testing)
cargo test               # contract unit + attack tests
cd agent && node --test  # agent spend-policy tests
npm test --prefix sdk; npm test --prefix mcp   # LIVE=1 also asks the deployed contract
```

## Rules for changes
- Testnet only. Never commit keys; `.demo/` and `.stellar/` are ignored.
- Keep `docs/` static: plain HTML, CSS and ES modules, no build step, no third-party scripts at run time (the pages set a strict Content-Security-Policy).
- After changing `contracts/trust`, `contracts/pay` or `contracts/wallet`, rebuild and copy the wasm to `docs/wasm/`, so the lab deploys the same code.
- Run `bash scripts/demo.sh` before committing; all checks must pass.
