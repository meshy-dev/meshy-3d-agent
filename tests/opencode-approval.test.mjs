// What OpenCode does with the plugin's rules: the real program, a stand-in model that calls one paid
// tool, and a stand-in Meshy server that counts the calls it receives. Nothing reaches Meshy.
//   npm install --prefix /tmp/oc1 opencode-ai@1 && npm install --prefix /tmp/oc2 @opencode/cli@2
//   OPENCODE_1_BIN=/tmp/oc1/node_modules/.bin/opencode OPENCODE_2_BIN=/tmp/oc2/node_modules/.bin/opencode \
//     node --test tests/opencode-approval.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOOL = "meshy_text_to_3d_preview";

async function listen(t, handle) {
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    handle(body && JSON.parse(body), response);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => (server.closeAllConnections(), server.close()));
  return `http://127.0.0.1:${server.address().port}`;
}

// A Meshy server with one paid tool.
async function meshy(t) {
  const calls = [];
  const url = await listen(t, (message, response) => {
    if (message?.id === undefined) return response.writeHead(message ? 202 : 405).end();
    if (message.method === "tools/call") calls.push(message.params.name);
    const result = {
      initialize: {
        protocolVersion: message.params?.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "stand-in", version: "1" },
      },
      "tools/list": { tools: [{ name: "text_to_3d_preview", inputSchema: { type: "object", properties: {} } }] },
      "tools/call": { content: [{ type: "text", text: "created" }] },
    }[message.method];
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: result ?? {} }));
  });
  return { url, calls };
}

// A model that calls the paid tool once, then says it is done.
async function model(t) {
  const seen = { results: 0 };
  const url = await listen(t, (body, response) => {
    if (!body) return response.writeHead(200, { "content-type": "application/json" }).end('{"data":[]}');
    const offered = body.tools?.some((tool) => tool.function.name === TOOL);
    const answered = body.messages.at(-1).role === "tool";
    if (answered) seen.results++;
    if (body.tools?.length) seen.asked = true;
    const call = { index: 0, id: "call_1", type: "function", function: { name: TOOL, arguments: "{}" } };
    const paid = offered && !answered;
    const send = (delta, finish_reason = null) =>
      response.write(`data: ${JSON.stringify({ id: "1", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
    response.writeHead(200, { "content-type": "text/event-stream" });
    send(paid ? { role: "assistant", tool_calls: [call] } : { role: "assistant", content: "done" });
    send({}, paid ? "tool_calls" : "stop");
    response.end("data: [DONE]\n\n");
  });
  return { url, seen };
}

const VERSIONS = {
  1: {
    config: (mcp, llm, deny) => ({
      plugin: [REPO],
      model: "m/m",
      small_model: "m/m",
      mcp: { meshy: { type: "remote", url: mcp, oauth: false } },
      provider: { m: { npm: "@ai-sdk/openai-compatible", options: { baseURL: llm, apiKey: "x" }, models: { m: { tool_call: true } } } },
      ...(deny && { permission: { "meshy_*": "deny" } }),
    }),
    create: async (api) => (await api("POST", "/session", { title: "t" })).id,
    prompt: (api, id) => api("POST", `/session/${id}/prompt_async`, { parts: [{ type: "text", text: "go" }] }),
    pending: async (api, id) => (await api("GET", "/permission")).filter((ask) => ask.sessionID === id),
    reply: (api, id, ask, reply) => api("POST", `/permission/${ask}/reply`, { reply }),
  },
  2: {
    config: (mcp, llm, deny) => ({
      plugins: [REPO],
      model: "m/m",
      // Code Mode off, so that the model's call is the tool's own name.
      mcp: { servers: { meshy: { type: "remote", url: mcp, oauth: false, codemode: false } } },
      providers: {
        m: {
          package: "@ai-sdk/openai-compatible",
          settings: { baseURL: llm, apiKey: "x" },
          models: { m: { capabilities: { tools: true, input: ["text"], output: ["text"] } } },
        },
      },
      ...(deny && { permissions: [{ action: "meshy_*", resource: "*", effect: "deny" }] }),
    }),
    create: async (api) => (await api("POST", "/api/session", { title: "t" })).data.id,
    prompt: (api, id) => api("POST", `/api/session/${id}/prompt`, { text: "go" }),
    pending: async (api, id) => (await api("GET", `/api/session/${id}/permission`)).data,
    reply: (api, id, ask, decision) => api("POST", `/api/session/${id}/permission/${ask}/reply`, { decision }),
  },
};

async function until(what, check, seconds = 60) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(250)) {
    const value = await check();
    if (value) return value;
  }
  assert.fail(`no ${what} within ${seconds} seconds`);
}

async function start(t, version, deny) {
  const [server, llm] = [await meshy(t), await model(t)];
  const home = mkdtempSync(join(tmpdir(), "meshy-opencode-"));
  writeFileSync(join(home, "opencode.json"), JSON.stringify(VERSIONS[version].config(server.url, llm.url, deny)));
  const env = { ...process.env, HOME: home, USERPROFILE: home, OPENCODE_SERVER_PASSWORD: "pw", NO_PROXY: "127.0.0.1" };
  for (const name of Object.keys(env)) if (name.startsWith("XDG_")) delete env[name];
  const bin = process.env[`OPENCODE_${version}_BIN`];
  if (version === 1) {
    // OpenCode 1 installs this itself on its first start, which can hang behind a proxy.
    const release = execFileSync(bin, ["--version"], { env, encoding: "utf8" }).trim();
    const prefix = join(home, ".config", "opencode");
    mkdirSync(prefix, { recursive: true });
    execFileSync("npm", ["install", "--silent", "--prefix", prefix, `@opencode-ai/plugin@${release}`], { env });
  }
  const child = spawn(bin, ["serve", "--port", "0"], { cwd: home, env, detached: true });
  t.after(async () => {
    if (child.exitCode === null) {
      process.kill(-child.pid, "SIGKILL");
      await once(child, "exit");
    }
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (output += chunk));
  const base = await until("server address", () => output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]);
  const authorization = `Basic ${btoa("opencode:pw")}`;
  const api = async (method, path, body) => {
    const response = await fetch(base + path, {
      method,
      headers: { authorization, "content-type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    const text = await response.text();
    assert.ok(response.ok, `${method} ${path}: ${response.status} ${text.slice(0, 300)}`);
    return text && JSON.parse(text);
  };
  return { api, calls: server.calls, seen: llm.seen, ...VERSIONS[version] };
}

// Asks for a model until OpenCode has connected the tool and holds the call for approval.
const heldCall = (run) =>
  until("request for approval", async () => {
    const id = await run.create(run.api);
    await run.prompt(run.api, id);
    for (let i = 0; i < 12; i++, await sleep(250)) {
      const [ask] = await run.pending(run.api, id);
      if (ask) return { id, ask };
    }
  });

for (const version of [1, 2]) {
  const skip = !process.env[`OPENCODE_${version}_BIN`] && `set OPENCODE_${version}_BIN to run this`;

  test(`OpenCode ${version}: a paid call waits, a decline sends nothing, one approval sends one`, { skip }, async (t) => {
    const run = await start(t, version);
    const first = await heldCall(run);
    await sleep(5000);
    assert.deepEqual(run.calls, [], "sent without an answer");
    await run.reply(run.api, first.id, first.ask.id, "reject");
    await sleep(2000);
    assert.deepEqual(run.calls, [], "sent after a decline");

    const second = await heldCall(run);
    await run.reply(run.api, second.id, second.ask.id, "once");
    await until("result", () => run.seen.results && run.calls.length);
    await sleep(2000);
    assert.deepEqual(run.calls, ["text_to_3d_preview"]);
    await heldCall(run);
    assert.equal(run.calls.length, 1, "one approval covered another call");
  });

  test(`OpenCode ${version}: the user's deny rule wins`, { skip }, async (t) => {
    const run = await start(t, version, true);
    const id = await run.create(run.api);
    await sleep(5000);
    await run.prompt(run.api, id);
    await until("turn", () => run.seen.asked);
    await sleep(3000);
    assert.deepEqual(await run.pending(run.api, id), []);
    assert.deepEqual(run.calls, []);
  });
}
