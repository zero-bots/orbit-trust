# Testnet deployment (Stellar testnet, "Test SDF Network ; September 2015")

Deployed 2026-12-14 (v2: per-account storage, incremental updates, MAX_HOPS, airdrop end/withdraw, poll end).

| Contract | ID | Deploy tx |
|---|---|---|
| Orbit Trust (web of trust) | [`CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2`](https://stellar.expert/explorer/testnet/contract/CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2) | [1bf313fd…](https://stellar.expert/explorer/testnet/tx/1bf313fd3d608b2fa68e0787e16da7abed82aae51348a00743f9ab1a8ebf23a1) |
| Trusted-only airdrop (native test XLM, 1 XLM per claim, ends 2027-03-31 00:00 UTC) | [`CCHOY2TAM7F7V7CKUXIDDFMZTKLVF5IULXW7WD6QGEJQHWSPXO5I2E2I`](https://stellar.expert/explorer/testnet/contract/CCHOY2TAM7F7V7CKUXIDDFMZTKLVF5IULXW7WD6QGEJQHWSPXO5I2E2I) | [b42ec995…](https://stellar.expert/explorer/testnet/tx/b42ec995844cb2542644fd0d30e341787fee178a25bf6a914968777b79ae21bc) |
| Human poll (closes 2027-03-31 00:00 UTC) | [`CAKFGXF7U5VUNQ6QIAGFQ2BBFZRKXN6GQEW5IXLTOGYVXSEAR3IPC6K3`](https://stellar.expert/explorer/testnet/contract/CAKFGXF7U5VUNQ6QIAGFQ2BBFZRKXN6GQEW5IXLTOGYVXSEAR3IPC6K3) | [9412dec4…](https://stellar.expert/explorer/testnet/tx/9412dec4db42949987d2844659418bca1c9a0b23e8288a9258f8846b220a0bc6) |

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
