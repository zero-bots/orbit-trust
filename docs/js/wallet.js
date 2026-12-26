// Who signs: a throwaway test account made in this page (no wallet needed), or the visitor's own Varial wallet.
import { NET, short, submit } from "./chain.js";
const S = globalThis.StellarSdk;

export const signer = { address: null, kind: null };
const listeners = [];
export const onSigner = f => listeners.push(f);
const become = (address, kind, sign) => { Object.assign(signer, { address, kind, sign }); listeners.forEach(f => f(signer)); return address; };

export async function fund(address) {
  for (let i = 0; ; i++) {
    const r = await fetch(`${NET.friendbot}?addr=${address}`);
    if (r.ok) return;
    if (i === 3) throw new Error(`Friendbot answered ${r.status}`);
    await new Promise(f => setTimeout(f, 1500 * (i + 1)));
  }
}
/** A new account with free test money. Its key stays in this page's memory and is gone after a reload. */
export async function useTestAccount() {
  if (signer.kind === "test") return signer.address;
  const key = S.Keypair.random();
  await fund(key.publicKey());
  return become(key.publicKey(), "test", async tx => { tx.sign(key); return tx; });
}
export async function useVarial() {
  const F = globalThis.freighterApi;
  if (!F || !(await F.isConnected()).isConnected) throw new Error("No wallet found in this browser. Install Varial, set it to Testnet, then reload this page.");
  const r = await F.requestAccess(); if (r.error) throw new Error(r.error.message || r.error);
  const net = await F.getNetwork();
  if (net.networkPassphrase && net.networkPassphrase !== NET.pass) throw new Error("Your wallet is on another network. Switch it to Testnet and connect again.");
  return become(r.address, "varial", async tx => {
    const s = await F.signTransaction(tx.toXDR(), { networkPassphrase: NET.pass, address: r.address });
    if (s.error) throw new Error(s.error.message || s.error);
    return S.TransactionBuilder.fromXDR(s.signedTxXdr, NET.pass);
  });
}
export const call = (id, fn, ...args) => submit(signer.address, new S.Contract(id).call(fn, ...args), signer.sign);
export const signerName = () => (signer.kind === "test" ? `a test account, ${short(signer.address)}` : `your wallet, ${short(signer.address)}`);
