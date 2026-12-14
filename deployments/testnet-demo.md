## Scenario run on testnet (2026-12-14 19:38 UTC)

Accounts: alice GCA2CRZQIQFVEIVRZVURYJOYTRSJKZDKNY5K3JVVNSAFBVOEFCS6TICY, bob GDRFIIZPDR7ZXFIPPSBG3BAVBFOLAGKBZHLHQZ5EE5NCJVIVMQQTLBQF, carol GA6RYXU4SDX7HZETAI4RT7CWTMMDDBGJZ322QWJRSI7T423NLWFLZQP6, bots GAHUBMMGAN5YOL6MBHZ7XZ3X3GW6PHKB2NWHALZIA2XQOGJUV45JHVAC GDMC4EZGKCHTMJLBCDVBNZPAYLJD6KCRKYRG35SWA7TBHAQ52RNPDUPG GA2UV7PZUACDPQ6G5HJBYDWRUISJBA626EANWXV35KEHU3OET3OH5CI7

- ✅ admin adds alice as a seed → [tx](https://stellar.expert/explorer/testnet/tx/68b6389ace4164071c5a1d92f34fa940fa64e9b42deacbb610a8cdd117677aaa)
- ✅ admin vouches for bob → [tx](https://stellar.expert/explorer/testnet/tx/fbd58b4fcaaa0b255e65a3090207c48e938da3494e2199907e006053abac70d6)
- ✅ alice vouches for bob (2nd trusted voucher → bob trusted, 1 hop) → [tx](https://stellar.expert/explorer/testnet/tx/5c1c1dae61cc9125ecd73b34423a86a9bdb0c5837613863a5803e1a55a717704)
- ✅ admin vouches for carol → [tx](https://stellar.expert/explorer/testnet/tx/d3b6d0c1e97722e8bcb3f8e1583c4cf18cd1ba9cab5d95d7f60c630066451a51)
- ✅ bob vouches for carol (→ carol trusted, 2 hops) → [tx](https://stellar.expert/explorer/testnet/tx/d6160720a4eff7463a5d96bb4666a65967bdb68b7eba2cb412fdc511cee8332f)
- ✅ bot1 vouches for bot2 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/64ffe7f96e698404cd5a76502743a0765e8a041568cbb751a450feb3141e2570)
- ✅ bot1 vouches for bot3 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/5885f776dc38983d4617513f8182c336a75ceea69cf22d87b6222a22f66a5671)
- ✅ bot2 vouches for bot1 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/00b9d1c963ef4eb1fdcd6defc3d7436d685bc3a89d95fa632ddcaddf30b3e6df)
- ✅ bot2 vouches for bot3 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/d2c45c6c22fe986cb097d6ee666126b9b1593ba5b233a42bc33cb1c70dcc1364)
- ✅ bot3 vouches for bot1 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/f41ad6ae3ab7927fa6add0658434c77be71fc5c7f594db8edf4f0d163f81cbcf)
- ✅ bot3 vouches for bot2 (bot ring) → [tx](https://stellar.expert/explorer/testnet/tx/3d44ce8b84bc86ec1d058805941b9ce63a477d024cafa1daeee53fa95d9e639f)
- ⛔ bob tries to vouch for himself → rejected: `Error(Contract, #1)`
- ✅ admin funds the airdrop with 50 test XLM → [tx](https://stellar.expert/explorer/testnet/tx/74acd5fa80e40af5c82aae5b9bb0ddb1112b9ff1ddee76d3802488cd34d51e5e)
- ✅ bob claims 1 XLM from the trusted-only airdrop → [tx](https://stellar.expert/explorer/testnet/tx/95360f59f3e6bbcf2b924e90981070207253f2756f2ff941f6dc02d3ff05c1c7)
- ⛔ bob tries to claim twice → rejected: `Error(Contract, #2)`
- ⛔ bot1 tries to claim → rejected: `Error(Contract, #1)`
- ✅ bob votes Yes → [tx](https://stellar.expert/explorer/testnet/tx/387e79bcaab1a476148f3f7b01591fdc9fb419459da07eb563911f65144cf232)
- ✅ carol votes Yes → [tx](https://stellar.expert/explorer/testnet/tx/c1b3ca8cfba4ad4479a409cba3b8c3bc16707cde86a909fa72e5c60f8ff7931f)
- ⛔ bot2 tries to vote → rejected: `Error(Contract, #1)`

Read-only checks after the run:
- orbit-admin: hops = 0
- alice: hops = 0
- bob: hops = 1
- carol: hops = 2
- bot1: hops = -1
- bot2: hops = -1
- bot3: hops = -1
- poll results: [2,0]
- airdrop claims: 1
