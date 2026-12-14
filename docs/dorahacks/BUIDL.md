# BUIDL page: Orbit Trust (Stellar Hacks: Full Orbit)

Hackathon: https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail

- **BUIDL name:** Orbit Trust
- **One-liner (vision):** A web of trust on Soroban: real people vouch for real people, so airdrops and polls can keep bot farms out with one contract call.
- **Tags:** Soroban, Stellar, Sybil resistance, Identity, Airdrop, Governance, Rust
- **Track:** the hackathon's open/general track (pick whatever DoraHacks offers; no special track needed)
- **GitHub:** https://github.com/zero-bots/orbit-trust (public)
- **Website / demo:** https://orbit.zerobots.network
- **Video:** added around 27/12
- **Logo:** https://raw.githubusercontent.com/zero-bots/orbit-trust/main/docs/dorahacks/logo.png
- **Team:** solo, "the ZeroBots developer", contact@zerobots.network

## Description

**Problem.** Airdrops, polls and quests on every chain get drained by bot farms: one person runs hundreds of wallets. Captchas and KYC either fail or scare real users off.

**Idea.** Orbit Trust is a small Soroban contract for a web of trust. A few seed accounts are trusted. Any account becomes trusted once **two trusted accounts vouch for it**. Each account has only **three vouches**, so trust grows from real people outward. A bot farm can vouch for itself all day and still never connects to a seed.

**What other contracts get.** `is_trusted(address)` and `hops(address)` — one cross-contract call. We ship two example consumers:
1. a trusted-only airdrop claim (one claim per trusted account),
2. a human poll (one vote per trusted account).

**Plan for this hackathon (status updated as we build):**
- [x] Core contract: vouch / unvouch / seeds / is_trusted / hops, with `require_auth` and events
- [x] Attack tests: bot ring, 30-bot farm, seed removal, self-vouch, vouch limit (11 tests pass)
- [x] Testnet deploy + a real scenario (bot ring stays untrusted, bot claim/vote rejected): https://github.com/zero-bots/orbit-trust/blob/main/deployments/testnet-demo.md
- [x] Airdrop + poll consumer contracts
- [x] Web app with Freighter wallet (vouch / claim / vote), live graph and a labelled demo mode: https://orbit.zerobots.network
- [ ] 2–3 minute video

All code is written during the hackathon window. Same idea as our Vouchbook entry on Gno, written fresh in Rust for Soroban.

**Live on Stellar testnet:** contract IDs and deploy txs in https://github.com/zero-bots/orbit-trust/blob/main/deployments/testnet.md
