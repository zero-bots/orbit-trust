import type { rpc, xdr } from "@stellar/stellar-sdk";
export type Network = { rpcUrl: string; networkPassphrase: string; trust: string; pay: string };
export const TESTNET: Network;
export class OrbitTrust {
  constructor(network?: Network, server?: rpc.Server);
  /** 0 for a seed, n for an account trusted at n hops, null when it isn't trusted. */
  hops(account: string): Promise<number | null>;
  isTrusted(account: string, maxHops?: number): Promise<boolean>;
  vouchers(account: string): Promise<string[]>;
  payOperation(p: { from: string; to: string; token: string; amount: bigint; maxHops?: number }): xdr.Operation;
}
