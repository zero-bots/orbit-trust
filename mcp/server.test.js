import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const BOB = "GDRFIIZPDR7ZXFIPPSBG3BAVBFOLAGKBZHLHQZ5EE5NCJVIVMQQTLBQF", BOT = "GAHUBMMGAN5YOL6MBHZ7XZ3X3GW6PHKB2NWHALZIA2XQOGJUV45JHVAC";

test("an assistant can list and call the tools", async t => {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: ["server.js"], cwd: import.meta.dirname, env: process.env }));
  t.after(() => client.close());
  const call = async (name, args) => (await client.callTool({ name, arguments: args })).content[0].text;
  assert.deepEqual((await client.listTools()).tools.map(x => x.name).sort(), ["check_address", "compare_addresses"]);
  assert.match(await call("compare_addresses", { expected: BOB, received: BOB }), /^SAME/);
  assert.match(await call("compare_addresses", { expected: BOB, received: BOB.slice(0, 4) + BOT.slice(4, -4) + BOB.slice(-4) }), /^DIFFERENT.*Don't pay/);
  if (!process.env.LIVE) return; // set LIVE=1 to ask the deployed contract
  assert.match(await call("check_address", { address: BOB }), /^YES.*1 hop from a seed/);
  assert.match(await call("check_address", { address: BOB, max_hops: 0 }), /^NO.*accept at most 0/);
  assert.match(await call("check_address", { address: BOT }), /^NO\./);
});
