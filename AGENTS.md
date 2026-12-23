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
| `contracts/airdrop`, `contracts/poll` | consumer contracts that call `is_trusted` |
| `agent/` | trusted-only spend policy for payment agents (x402-style payment requirements) |
| `docs/index.html` | the web app (single static page, talks to Soroban RPC directly) |
| `deployments/` | testnet contract IDs and recorded runs with tx links |
| `scripts/demo.sh` | the one-command demo; `scripts/testnet-demo.sh` replays the full scenario on the deployed contracts (needs the deployer key) |

## Commands
```bash
stellar contract build   # build all contracts (airdrop/poll tests import the trust wasm, so build before testing)
cargo test               # contract unit + attack tests
cd agent && node --test  # agent spend-policy tests
```

## Rules for changes
- Testnet only. Never commit keys; `.demo/` and `.stellar/` are ignored.
- Keep `docs/index.html` a single static file (no build step).
- Run `bash scripts/demo.sh` before committing; all checks must pass.
