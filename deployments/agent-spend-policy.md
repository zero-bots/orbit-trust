# Trusted-only agent spend policy: recorded testnet run

Run on 2026-12-23 22:16 UTC against the deployed Orbit Trust contract
[`CCY7JV5V…GUTR2`](https://stellar.expert/explorer/testnet/contract/CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2), policy **max 1 hop**, cap 5 XLM per payment.

```bash
cd agent && npm install
node run.ts --max-hops 1 --payee <demo bob> --payee <demo carol> --payee <demo bot1>
```

The agent is a fresh throwaway testnet account (`GA3VW74VB27A3HDCG6Q4CJG5PYCYBR7K4KDUPJLYTHQDCZA3FRXITAB6`) funded by Friendbot. Payees are the demo accounts of the scripted scenario ([testnet-demo.md](testnet-demo.md)), not real users.

| Payee (demo account) | Trust read from the contract | Decision | Tx |
|---|---|---|---|
| bob `GDRFIIZP…TLBQF` | trusted, 1 hop | **paid 1 test XLM** | [695063be…](https://stellar.expert/explorer/testnet/tx/695063be312e1583c8474226b04a53fe0833203907a394a75e422b75b4ed8b54) |
| carol `GA6RYXU4…LZQP6` | trusted, 2 hops | refused: over the 1-hop threshold | none (no money moved) |
| bot1 `GAHUBMMG…5JHVAC` | not trusted (-1) | refused: not trusted | none (no money moved) |

`scripts/demo.sh` runs the same agent against the fresh contract it deploys (pays demo-bob, refuses demo-bot1) and prints that tx link too.

## Second recorded run (2026-12-23 22:36 UTC)
Same command, same policy (max 1 hop), against the same deployed contract, with a new fresh agent account (`GBAX3D3HU7VQMQSXMGBPY32MJI52IUK5XQMSPE6ZQAUV4ALGPDVW6Q7Y`). This is the run shown in the demo video.

| Payee (demo account) | Trust read from the contract | Decision | Tx |
|---|---|---|---|
| bob `GDRFIIZP…TLBQF` | trusted, 1 hop | **paid 1 test XLM** | [5b73cca4…](https://stellar.expert/explorer/testnet/tx/5b73cca43df73c75e55fe3afff794a8bd8b7dd11dd238f610e5694617090c530) |
| carol `GA6RYXU4…LZQP6` | trusted, 2 hops | refused: over the 1-hop threshold | none (no money moved) |
| bot1 `GAHUBMMG…5JHVAC` | not trusted (-1) | refused: not trusted | none (no money moved) |
