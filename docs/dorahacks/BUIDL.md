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

**Idea.** Orbit Trust is a small Soroban contract for a web of trust. A few seed accounts are trusted. Any account becomes trusted once **two trusted accounts vouch for it**, at most **4 hops** from a seed. Each account has only **three vouches**, so trust grows from real people outward. A bot farm can vouch for itself all day and still never connects to a seed.

**What other contracts get.** `is_trusted(address)` and `hops(address)` — one cross-contract call that reads a single storage entry, however big the graph grows. We ship two example consumers:
1. a trusted-only airdrop claim (one claim per trusted account, end time, admin withdraws the leftover),
2. a human poll (one vote per trusted account, end time).

**Plan for this hackathon (status updated as we build):**
- [x] Core contract: vouch / unvouch / seeds / is_trusted / hops, with `require_auth` and events
- [x] Attack tests: bot ring, 30-bot farm, seed removal, self-vouch, vouch limit
- [x] v2 storage: per-account persistent entries, incremental trust updates checked against a full BFS on 1,500 random graph changes, `MAX_HOPS` = 4 (two colluding humans can lift at most 13 bots, tested), anti-griefing cap of 32 vouchers, admin rotation, paginated member index (21 tests pass)
- [x] Testnet deploy + a real scenario (bot ring stays untrusted, bot claim/vote rejected): https://github.com/zero-bots/orbit-trust/blob/main/deployments/testnet-demo.md
- [x] Airdrop + poll consumer contracts
- [x] Web app with Varial (formerly Freighter) wallet (vouch / claim / vote), live graph, on-chain activity feed and a labelled simulation: https://orbit.zerobots.network
- [x] Demo video (2 min): https://youtu.be/NC2DObykWjs

All code is written during the hackathon window. Same idea as our Vouchbook entry on Gno, written fresh in Rust for Soroban.

**Live on Stellar testnet:** contract IDs and deploy txs in https://github.com/zero-bots/orbit-trust/blob/main/deployments/testnet.md
