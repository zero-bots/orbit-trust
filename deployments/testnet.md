# Testnet deployment (Stellar testnet, "Test SDF Network ; September 2015")

Deployed 2026-12-14 (v2: per-account storage, incremental updates, MAX_HOPS, airdrop end/withdraw, poll end).

| Contract | ID | Deploy tx |
|---|---|---|
| Orbit Trust (web of trust) | [`CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2`](https://stellar.expert/explorer/testnet/contract/CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2) | [1bf313fd…](https://stellar.expert/explorer/testnet/tx/1bf313fd3d608b2fa68e0787e16da7abed82aae51348a00743f9ab1a8ebf23a1) |
| Trusted-only airdrop (native test XLM, 1 XLM per claim, ends 2027-03-31 00:00 UTC) | [`CCHOY2TAM7F7V7CKUXIDDFMZTKLVF5IULXW7WD6QGEJQHWSPXO5I2E2I`](https://stellar.expert/explorer/testnet/contract/CCHOY2TAM7F7V7CKUXIDDFMZTKLVF5IULXW7WD6QGEJQHWSPXO5I2E2I) | [b42ec995…](https://stellar.expert/explorer/testnet/tx/b42ec995844cb2542644fd0d30e341787fee178a25bf6a914968777b79ae21bc) |
| Human poll (closes 2027-03-31 00:00 UTC) | [`CAKFGXF7U5VUNQ6QIAGFQ2BBFZRKXN6GQEW5IXLTOGYVXSEAR3IPC6K3`](https://stellar.expert/explorer/testnet/contract/CAKFGXF7U5VUNQ6QIAGFQ2BBFZRKXN6GQEW5IXLTOGYVXSEAR3IPC6K3) | [9412dec4…](https://stellar.expert/explorer/testnet/tx/9412dec4db42949987d2844659418bca1c9a0b23e8288a9258f8846b220a0bc6) |
| Trust Pay (asks the Orbit Trust above, 2026-12-26) | [`CDFJTPNLS5VPPYO5ZMLKAMX7LNGNAQFO27M2R2ZEG3XBEUTTXEG7UB7F`](https://stellar.expert/explorer/testnet/contract/CDFJTPNLS5VPPYO5ZMLKAMX7LNGNAQFO27M2R2ZEG3XBEUTTXEG7UB7F) | [04ec430e…](https://stellar.expert/explorer/testnet/tx/04ec430e38f63c76ccd920c3805d980952aac852d0c6850e493595c1817e3145) |
| Agent Wallet, example (2 hops, 5 XLM a payment, 10 a day, 2 the first time, 2026-12-26) | [`CCHZHTOXWNBGWF5L34BXYQUKQ5Z5AA2KSSMLQ5FYQZ7U57DOWVFN3QWG`](https://stellar.expert/explorer/testnet/contract/CCHZHTOXWNBGWF5L34BXYQUKQ5Z5AA2KSSMLQ5FYQZ7U57DOWVFN3QWG) | [885f0712…](https://stellar.expert/explorer/testnet/tx/885f07128e04c004cb8237ac5ee7e4c8e12f2f8fb6aafcd93fded7bab53a6b22) |

Tried on 2026-12-26 with throwaway test accounts. Trust Pay [paid bob](https://stellar.expert/explorer/testnet/tx/40e8e80688d98b91eac0548744886968e20fab46e93daac13487c85992b5603d) and [bob and carol in one batch](https://stellar.expert/explorer/testnet/tx/ee9beb2e1567311c9a38015819770fd5531729dfc0cb2bbeca380927a1c99ff4), and refused bot 1 (`#1`) and carol with a 1-hop limit (`#2`). Agent Wallet [paid bob](https://stellar.expert/explorer/testnet/tx/e1c40255181ed606d81884308591b900b6658beae70128c8f8d56f93228be59d), refused bot 1 (`#1`) and 6 XLM at once (`#5`), then paid bot 1 [after the owner approved it](https://stellar.expert/explorer/testnet/tx/2f0f09582a62b515bc6a4a46ccea66a1c9b8519bc80de688967878649b46397f), and refused everything while [paused](https://stellar.expert/explorer/testnet/tx/08b8ae43cf281a2f56f97057e9e858683fb45510662ba62a05ef343ad924b86e) (`#4`).

The three contracts of 2026-12-14 were built with Rust 1.100.1. A newer compiler gives the same program with slightly different bytes. Build the trust contract with `RUSTUP_TOOLCHAIN=1.100.1 stellar contract build --package orbit-trust` to compare it.

Admin / first seed (also the airdrop admin): `GCAIDJHJUT2YZIHACH6DNISYJ4YZMK55LKFMEXCH4CLRDJHH5COIVLEO` (a testnet-only key).
Native XLM asset contract on testnet: `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`.

Deploy commands used:
```bash
stellar contract deploy --wasm target/wasm32v1-none/release/orbit_trust.wasm --source orbit-admin --network testnet --alias orbit-trust -- --admin $(stellar keys address orbit-admin)
stellar contract deploy --wasm target/wasm32v1-none/release/orbit_airdrop.wasm --source orbit-admin --network testnet --alias orbit-airdrop -- \
  --admin $(stellar keys address orbit-admin) --trust <orbit-trust id> --token $(stellar contract id asset --asset native --network testnet) --amount 10000000 --end 1806451200
stellar contract deploy --wasm target/wasm32v1-none/release/orbit_poll.wasm --source orbit-admin --network testnet --alias orbit-poll -- \
  --trust <orbit-trust id> --question "Should Orbit Trust be the default sybil check for Stellar airdrops?" --options '["Yes","Not yet"]' --end 1806451200
```

A full scenario with every transaction link is in [testnet-demo.md](testnet-demo.md).

Previous version (v1, whole graph in one instance entry), kept for history: trust `CDRA6OMNFOHGJLIRVA2Z37JMSTZMMBLIGHH63BY5S2JZTCTEY43JFLHJ`, airdrop `CBJX2WS4BBGSIGZPBDMD4QZF6QG7ZGAN3PMQJF6UC6SUHM2EWYZ2QID7`, poll `CBVIAR6G5SWWXPNIOTYQOJOF64DCLIYWMASXWGN4ZUSN672GJPVRAIHU`.
