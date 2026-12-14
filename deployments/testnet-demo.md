## Scenario run on testnet (2026-12-14 23:23 UTC)

Accounts: alice GCA2CRZQIQFVEIVRZVURYJOYTRSJKZDKNY5K3JVVNSAFBVOEFCS6TICY, bob GDRFIIZPDR7ZXFIPPSBG3BAVBFOLAGKBZHLHQZ5EE5NCJVIVMQQTLBQF, carol GA6RYXU4SDX7HZETAI4RT7CWTMMDDBGJZ322QWJRSI7T423NLWFLZQP6, bots GAHUBMMGAN5YOL6MBHZ7XZ3X3GW6PHKB2NWHALZIA2XQOGJUV45JHVAC GDMC4EZGKCHTMJLBCDVBNZPAYLJD6KCRKYRG35SWA7TBHAQ52RNPDUPG GA2UV7PZUACDPQ6G5HJBYDWRUISJBA626EANWXV35KEHU3OET3OH5CI7

Error codes below: trust `#1` SelfVouch · airdrop `#1` NotTrusted, `#2` AlreadyClaimed, `#4` NotEnded · poll `#1` NotTrusted (full list in the README).

- ✅ admin adds alice as a seed → [tx](https://stellar.expert/explorer/testnet/tx/6f21e134b9d1b0932f9bb6d0f982bceb0add01057a0f6bc2774bd6f018163a6b)
- ✅ admin vouches for bob → [tx](https://stellar.expert/explorer/testnet/tx/7d9ddb79d83433b5a3d71a979fc1710d54b96cf36d572dfb49d13b43b98c2f80)
- ✅ alice vouches for bob (2nd trusted voucher → bob trusted, 1 hop) → [tx](https://stellar.expert/explorer/testnet/tx/fc4b03bd3eeb72a22564ec3eaea9f70611f571e626e18c7aa40aaaec032f0a78)
- ✅ admin vouches for carol → [tx](https://stellar.expert/explorer/testnet/tx/daeb10e6df82fbda5d72216194ffad3be00275e1d109e0d086c303f1a9826251)
- ✅ bob vouches for carol (→ carol trusted, 2 hops) → [tx](https://stellar.expert/explorer/testnet/tx/df853c21c5808332e1d00bedcc8e3bf3db18d00e8e5efeb9b02caa6383be69f6)
- ✅ bot1 vouches for bot2 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/6b7f26244d6c7203913a19566f9ae550d79b498584461588b51afab8237f1445)
- ✅ bot1 vouches for bot3 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/6307a485f5f5ee58f6bcf0917c2f85882a07aa6731b4144b78be3202f9142fb7)
- ✅ bot2 vouches for bot1 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/bad07fbd53254e90d5ac9af35d5c4389add355052a89abbdabc16f45357b22d9)
- ✅ bot2 vouches for bot3 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/5acdec954cbe14c6bf04805f14978e7047538e91712c2a00650aef85bbcb6746)
- ✅ bot3 vouches for bot1 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/02e4d385a5e4c4a90f584afd72cb90ccfd7b2641e3d7bf8564d1aa1776ae064d)
- ✅ bot3 vouches for bot2 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/7e3cff4507f7b115354c87f1452e57af44cf00cbdf71bd969c1802fca1b041c0)
- ✅ carol vouches for bot1 (one trusted friend inside the ring → still not enough) → [tx](https://stellar.expert/explorer/testnet/tx/70aa5816f0af95665725b50b8cb1f91894554fb27df2092a6dca35caf0601d48)
- ⛔ bob tries to vouch for himself → rejected: `Error(Contract, #1)`
- ✅ alice unvouches bob (→ bob untrusted, and carol with him: incremental cascade) → [tx](https://stellar.expert/explorer/testnet/tx/3d0e5e870a351af5cce884ec52df1467c7f41cfa7eefe8e5e118808e85b5e586)
  - after the unvouch: bob hops = -1, carol hops = -1
- ✅ alice vouches for bob again (→ bob and carol trusted again) → [tx](https://stellar.expert/explorer/testnet/tx/e1ae58f156f6d073259a3b0628bb8c6d5dc639cb3605a8d28cd1aaa63141f385)
- ✅ admin funds the airdrop with 50 test XLM → [tx](https://stellar.expert/explorer/testnet/tx/79501daf596d1dbbc932a92b67c7a2f977b0ef5febf3cd361a92800cb5092b57)
- ✅ bob claims 1 XLM from the trusted-only airdrop → [tx](https://stellar.expert/explorer/testnet/tx/98d209c58bedfda906bf34964974a58aa1fdb25206b236827b80ca3f1d746083)
- ⛔ bob tries to claim twice → rejected: `Error(Contract, #2)`
- ⛔ bot1 tries to claim → rejected: `Error(Contract, #1)`
- ⛔ admin tries to withdraw the leftover before the airdrop ends → rejected: `Error(Contract, #4)`
- ✅ bob votes Yes → [tx](https://stellar.expert/explorer/testnet/tx/aa7e85afc6f8e8d6dec526395a38039ad11f7a67f2cebde7c5bc66b3e744c697)
- ✅ carol votes Yes → [tx](https://stellar.expert/explorer/testnet/tx/53f49812bfe220a242fe0e55b254e291a9c161ba07e420aacbca9442e2f2e6f7)
- ⛔ bot2 tries to vote → rejected: `Error(Contract, #1)`

Read-only checks after the run:
- orbit-admin: hops = 0
- alice: hops = 0
- bob: hops = 1
- carol: hops = 2
- bot1: hops = -1
- bot2: hops = -1
- bot3: hops = -1
- trusted accounts: 4 of 7 members
- poll results: [2,0]
- airdrop claims: 1
