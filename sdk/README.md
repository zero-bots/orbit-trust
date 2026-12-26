# orbit-trust

Ask who stands behind a Stellar address before you pay it.

```js
import { OrbitTrust } from "orbit-trust";

const orbit = new OrbitTrust(); // Stellar testnet
if (await orbit.isTrusted(payee, 2)) pay(payee); // at most 2 hops from a seed
```

`hops(account)` returns 0 for a seed, 1 to 4 for a trusted account and `null` for a stranger. `vouchers(account)` lists who vouches for it. `payOperation({ from, to, token, amount, maxHops })` builds a payment through Trust Pay, which the contract refuses when the payee isn't trusted. Every read is a free simulation. If the network can't answer, the call throws, so treat an error as a no.

The package isn't on npm yet. Install it from this repository: `npm install ./sdk`.
