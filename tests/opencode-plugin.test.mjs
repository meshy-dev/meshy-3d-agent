// The OpenCode plugin on both of its entry points, with stand-ins for what OpenCode passes in.
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import plugin from "../distribution/opencode/index.js";

const SKILLS = join(dirname(fileURLToPath(import.meta.url)), "..", "skills");
const HOSTED = "https://mcp.meshy.ai/mcp";
const OWN = { type: "remote", url: "https://mcp.meshy.cn/mcp" };

function editor(entries = {}) {
  const items = new Map(Object.entries(entries));
  return {
    items,
    get: (id) => items.get(id),
    set: (id, value) => items.set(id, value),
    add: (value) => items.set(value.id, value),
  };
}

async function setup(servers, skills) {
  const mcp = editor(servers);
  const skill = editor(skills);
  await plugin.setup({
    mcp: { transform: async (edit) => edit(mcp) },
    skill: { transform: async (edit) => edit(skill) },
  });
  return { mcp: mcp.items, skill: skill.items };
}

test("OpenCode 1: adds the server and the skills folder", async () => {
  const config = {};
  const { config: hook } = await plugin.server();
  await hook(config);
  await hook(config);
  assert.deepEqual(config.mcp, { meshy: { type: "remote", url: HOSTED, enabled: true } });
  assert.deepEqual(config.skills.paths, [SKILLS]);
});

test("OpenCode 1: keeps the user's own server", async () => {
  const config = { mcp: { meshy: OWN } };
  await (await plugin.server()).config(config);
  assert.equal(config.mcp.meshy, OWN);
});

test("OpenCode 2: adds the server and every skill in skills/", async () => {
  const { mcp, skill } = await setup();
  assert.deepEqual(mcp.get("meshy"), { type: "remote", url: HOSTED });
  assert.deepEqual([...skill.keys()].sort(), readdirSync(SKILLS).sort());
  for (const [id, entry] of skill) {
    assert.equal(entry.name, id);
    assert.ok(entry.description.length > 50);
    assert.ok(existsSync(entry.path));
    assert.match(entry.content, /^\s*# Meshy/);
  }
});

test("OpenCode 2: keeps the user's own server and skill", async () => {
  const mine = { id: "meshy-3d-printing" };
  const { mcp, skill } = await setup({ meshy: OWN }, { "meshy-3d-printing": mine });
  assert.equal(mcp.get("meshy"), OWN);
  assert.equal(skill.get("meshy-3d-printing"), mine);
});
