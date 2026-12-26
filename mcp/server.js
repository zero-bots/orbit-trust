#!/usr/bin/env node
// An MCP server with two read-only tools. It holds no keys and can't move money.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { OrbitTrust } from "orbit-trust";
import { z } from "zod";

const orbit = new OrbitTrust(), server = new McpServer({ name: "orbit-trust", version: "0.1.0" });
const say = (text, isError = false) => ({ content: [{ type: "text", text }], isError });
const account = z.string().regex(/^[GC][A-Z2-7]{55}$/).describe("Full Stellar address, starting with G or C");
/** Any failure is reported as a no, so an agent never reads "no answer" as permission. */
const safely = f => async args => { try { return await f(args); } catch (e) { return say(`NO ANSWER, so treat this address as not trusted. ${e.message}`, true); } };

server.registerTool("check_address", {
  title: "Check a Stellar address",
  description: "Is this Stellar address trusted in the Orbit Trust web (testnet)? Use it before paying anyone. Says yes or no, how far it is from a seed, and who vouches for it.",
  inputSchema: { address: account, max_hops: z.number().int().min(0).max(4).default(2).describe("Largest distance from a seed that you accept") },
  annotations: { readOnlyHint: true },
}, safely(async ({ address, max_hops }) => {
  const [hops, vouchers] = await Promise.all([orbit.hops(address), orbit.vouchers(address)]), by = vouchers.length ? ` Vouched for by: ${vouchers.join(", ")}.` : " Nobody vouches for it.";
  if (hops === null) return say(`NO. ${address} is not trusted.${by}`);
  return say(`${hops <= max_hops ? "YES" : "NO"}. ${address} is ${hops === 0 ? "a seed" : `trusted, ${hops} hop${hops > 1 ? "s" : ""} from a seed`}${hops > max_hops ? `, but you accept at most ${max_hops}` : ""}.${by}`);
}));

server.registerTool("compare_addresses", {
  title: "Compare two Stellar addresses",
  description: "Are these two addresses the same account? Catches look-alikes that share the first and last characters.",
  inputSchema: { expected: account, received: account },
  annotations: { readOnlyHint: true },
}, async ({ expected, received }) => {
  const different = [...expected].filter((c, i) => c !== received[i]).length;
  if (!different) return say("SAME account.");
  return say(`DIFFERENT accounts: ${different} of 56 characters differ.${expected.slice(0, 4) === received.slice(0, 4) && expected.slice(-4) === received.slice(-4) ? " They start and end alike, which is how look-alike scams work. Don't pay." : ""}`);
});

await server.connect(new StdioServerTransport());
