// The scripted run on Stellar testnet of 14 December 2026 (deployments/testnet-demo.md). Shown, and labelled as recorded,
// when the live network can't be reached or no longer keeps those events.
export const RECORDED_ON = "14 Dec 2026";
export const GRAPH = {
 "members": 7,
 "trusted": 4,
 "nodes": [
  {
   "id": "GCAIDJHJUT2YZIHACH6DNISYJ4YZMK55LKFMEXCH4CLRDJHH5COIVLEO",
   "hops": 0,
   "vouchers": []
  },
  {
   "id": "GCA2CRZQIQFVEIVRZVURYJOYTRSJKZDKNY5K3JVVNSAFBVOEFCS6TICY",
   "hops": 0,
   "vouchers": []
  },
  {
   "id": "GDRFIIZPDR7ZXFIPPSBG3BAVBFOLAGKBZHLHQZ5EE5NCJVIVMQQTLBQF",
   "hops": 1,
   "vouchers": [
    "GCAIDJHJUT2YZIHACH6DNISYJ4YZMK55LKFMEXCH4CLRDJHH5COIVLEO",
    "GCA2CRZQIQFVEIVRZVURYJOYTRSJKZDKNY5K3JVVNSAFBVOEFCS6TICY"
   ]
  },
  {
   "id": "GA6RYXU4SDX7HZETAI4RT7CWTMMDDBGJZ322QWJRSI7T423NLWFLZQP6",
   "hops": 2,
   "vouchers": [
    "GCAIDJHJUT2YZIHACH6DNISYJ4YZMK55LKFMEXCH4CLRDJHH5COIVLEO",
    "GDRFIIZPDR7ZXFIPPSBG3BAVBFOLAGKBZHLHQZ5EE5NCJVIVMQQTLBQF"
   ]
  },
  {
   "id": "GAHUBMMGAN5YOL6MBHZ7XZ3X3GW6PHKB2NWHALZIA2XQOGJUV45JHVAC",
   "hops": -1,
   "vouchers": [
    "GDMC4EZGKCHTMJLBCDVBNZPAYLJD6KCRKYRG35SWA7TBHAQ52RNPDUPG",
    "GA2UV7PZUACDPQ6G5HJBYDWRUISJBA626EANWXV35KEHU3OET3OH5CI7",
    "GA6RYXU4SDX7HZETAI4RT7CWTMMDDBGJZ322QWJRSI7T423NLWFLZQP6"
   ]
  },
  {
   "id": "GDMC4EZGKCHTMJLBCDVBNZPAYLJD6KCRKYRG35SWA7TBHAQ52RNPDUPG",
   "hops": -1,
   "vouchers": [
    "GAHUBMMGAN5YOL6MBHZ7XZ3X3GW6PHKB2NWHALZIA2XQOGJUV45JHVAC",
    "GA2UV7PZUACDPQ6G5HJBYDWRUISJBA626EANWXV35KEHU3OET3OH5CI7"
   ]
  },
  {
   "id": "GA2UV7PZUACDPQ6G5HJBYDWRUISJBA626EANWXV35KEHU3OET3OH5CI7",
   "hops": -1,
   "vouchers": [
    "GAHUBMMGAN5YOL6MBHZ7XZ3X3GW6PHKB2NWHALZIA2XQOGJUV45JHVAC",
    "GDMC4EZGKCHTMJLBCDVBNZPAYLJD6KCRKYRG35SWA7TBHAQ52RNPDUPG"
   ]
  }
 ]
};
export const EVENTS = [
 {
  "text": "admin adds alice as a seed",
  "ok": true,
  "tx": "6f21e134b9d1b0932f9bb6d0f982bceb0add01057a0f6bc2774bd6f018163a6b"
 },
 {
  "text": "admin vouches for bob",
  "ok": true,
  "tx": "7d9ddb79d83433b5a3d71a979fc1710d54b96cf36d572dfb49d13b43b98c2f80"
 },
 {
  "text": "alice vouches for bob",
  "ok": true,
  "tx": "fc4b03bd3eeb72a22564ec3eaea9f70611f571e626e18c7aa40aaaec032f0a78"
 },
 {
  "text": "admin vouches for carol",
  "ok": true,
  "tx": "daeb10e6df82fbda5d72216194ffad3be00275e1d109e0d086c303f1a9826251"
 },
 {
  "text": "bob vouches for carol",
  "ok": true,
  "tx": "df853c21c5808332e1d00bedcc8e3bf3db18d00e8e5efeb9b02caa6383be69f6"
 },
 {
  "text": "bot1 vouches for bot2",
  "ok": true,
  "tx": "6b7f26244d6c7203913a19566f9ae550d79b498584461588b51afab8237f1445"
 },
 {
  "text": "bot1 vouches for bot3",
  "ok": true,
  "tx": "6307a485f5f5ee58f6bcf0917c2f85882a07aa6731b4144b78be3202f9142fb7"
 },
 {
  "text": "bot2 vouches for bot1",
  "ok": true,
  "tx": "bad07fbd53254e90d5ac9af35d5c4389add355052a89abbdabc16f45357b22d9"
 },
 {
  "text": "bot2 vouches for bot3",
  "ok": true,
  "tx": "5acdec954cbe14c6bf04805f14978e7047538e91712c2a00650aef85bbcb6746"
 },
 {
  "text": "bot3 vouches for bot1",
  "ok": true,
  "tx": "02e4d385a5e4c4a90f584afd72cb90ccfd7b2641e3d7bf8564d1aa1776ae064d"
 },
 {
  "text": "bot3 vouches for bot2",
  "ok": true,
  "tx": "7e3cff4507f7b115354c87f1452e57af44cf00cbdf71bd969c1802fca1b041c0"
 },
 {
  "text": "carol vouches for bot1",
  "ok": true,
  "tx": "70aa5816f0af95665725b50b8cb1f91894554fb27df2092a6dca35caf0601d48"
 },
 {
  "text": "bob tries to vouch for himself",
  "ok": false,
  "code": 1
 },
 {
  "text": "alice unvouches bob",
  "ok": true,
  "tx": "3d0e5e870a351af5cce884ec52df1467c7f41cfa7eefe8e5e118808e85b5e586"
 },
 {
  "text": "alice vouches for bob again",
  "ok": true,
  "tx": "e1ae58f156f6d073259a3b0628bb8c6d5dc639cb3605a8d28cd1aaa63141f385"
 },
 {
  "text": "admin funds the airdrop with 50 test XLM",
  "ok": true,
  "tx": "79501daf596d1dbbc932a92b67c7a2f977b0ef5febf3cd361a92800cb5092b57"
 },
 {
  "text": "bob claims 1 XLM from the trusted-only airdrop",
  "ok": true,
  "tx": "98d209c58bedfda906bf34964974a58aa1fdb25206b236827b80ca3f1d746083"
 },
 {
  "text": "bob tries to claim twice",
  "ok": false,
  "code": 2
 },
 {
  "text": "bot1 tries to claim",
  "ok": false,
  "code": 1
 },
 {
  "text": "admin tries to withdraw the leftover before the airdrop ends",
  "ok": false,
  "code": 4
 },
 {
  "text": "bob votes Yes",
  "ok": true,
  "tx": "aa7e85afc6f8e8d6dec526395a38039ad11f7a67f2cebde7c5bc66b3e744c697"
 },
 {
  "text": "carol votes Yes",
  "ok": true,
  "tx": "53f49812bfe220a242fe0e55b254e291a9c161ba07e420aacbca9442e2f2e6f7"
 },
 {
  "text": "bot2 tries to vote",
  "ok": false,
  "code": 1
 }
];
