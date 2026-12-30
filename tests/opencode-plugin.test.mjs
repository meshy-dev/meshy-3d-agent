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

// OpenCode's own rules for its build and explore agents, then the user's, as OpenCode 2 lists them.
const rule = (action, resource, effect) => ({ action, resource, effect });
const agents = (user = []) => [
  { id: "build", permissions: [rule("*", "*", "allow"), rule("question", "*", "allow"), ...user] },
  {
    id: "explore",
    permissions: [rule("*", "*", "allow"), rule("*", "*", "deny"), rule("shell", "*", "allow"), ...user],
  },
];

// Both versions decide by the last rule that matches. * is any text, and a final " *" may be absent.
const matches = (value, pattern) => {
  const text = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*").replace(/ \.\*$/, "( .*)?");
  return new RegExp(`^${text}$`, "s").test(value);
};
const decide = (rules, action, resource = "*") =>
  rules.findLast((r) => matches(action, r.action) && matches(resource, r.resource)).effect;
const flatten = (permission) => [
  rule("*", "*", "allow"),
  ...Object.entries(permission).flatMap(([action, value]) =>
    typeof value === "string"
      ? [rule(action, "*", value)]
      : Object.entries(value).map(([resource, effect]) => rule(action, resource, effect)),
  ),
];

async function v1Rules(permission) {
  const config = { permission };
  await (await plugin.server()).config(config);
  return flatten(config.permission);
}

async function v2Rules(id, user) {
  const list = agents(user);
  await setup({}, {}, list);
  return list.find((agent) => agent.id === id).permissions;
}

const PAID = ["meshy_text_to_3d_preview", "meshy_image_to_3d", "meshy_check_rigging", "meshy_get_added_later"];
const FREE = ["meshy_get_task", "meshy_list_tasks", "meshy_plan_job", "meshy_check_printability"];
const PAID_COMMANDS = [
  'meshy make "a fox" -o fox/',
  "meshy image-to-3d create --image-url a.png --wait",
  "meshy --format json print repair create --input-task-id t",
  "meshy creative-lab lamp build create",
  "npm exec --yes --package=meshy-cli@1.1.1 -- meshy make fox",
  "npx @meshy-ai/cli make fox",
  "meshy api POST /v2/remesh --data @r.json",
];
const FREE_COMMANDS = ['meshy make "a fox" --dry-run --format json', "meshy balance get", "meshy tasks wait t", "make test"];

async function setup(servers, skills, list = agents()) {
  const mcp = editor(servers);
  const skill = editor(skills);
  await plugin.setup({
    agent: {
      transform: async (edit) =>
        edit({ list: () => list, update: (id, change) => change(list.find((agent) => agent.id === id)) }),
    },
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

test("OpenCode 1: calls that may spend credits ask, the others don't", async () => {
  const rules = await v1Rules();
  for (const tool of PAID) assert.equal(decide(rules, tool), "ask", tool);
  for (const tool of [...FREE, "github_create_issue"]) assert.equal(decide(rules, tool), "allow", tool);
  for (const command of PAID_COMMANDS) assert.equal(decide(rules, "bash", command), "ask", command);
  for (const command of FREE_COMMANDS) assert.equal(decide(rules, "bash", command), "allow", command);
});

test("OpenCode 1: the user's own rules win", async () => {
  assert.equal(decide(await v1Rules("allow"), PAID[0]), "allow");
  assert.equal(decide(await v1Rules({ "meshy_*": "deny" }), FREE[0]), "deny");
  const own = await v1Rules({ meshy_image_to_3d: "allow", bash: { "*": "allow" } });
  assert.equal(decide(own, "meshy_image_to_3d"), "allow");
  assert.equal(decide(own, PAID[0]), "ask");
  assert.equal(decide(own, "bash", PAID_COMMANDS[0]), "allow");
});

test("OpenCode 2: calls that may spend credits ask, the others don't", async () => {
  const build = await v2Rules("build");
  for (const tool of PAID) assert.equal(decide(build, tool), "ask", tool);
  for (const tool of [...FREE, "github_create_issue"]) assert.equal(decide(build, tool), "allow", tool);
  const explore = await v2Rules("explore");
  for (const tool of [...PAID, ...FREE]) assert.equal(decide(explore, tool), "deny", tool);
  for (const rules of [build, explore]) {
    for (const command of PAID_COMMANDS) assert.equal(decide(rules, "shell", command), "ask", command);
    for (const command of FREE_COMMANDS) assert.equal(decide(rules, "shell", command), "allow", command);
  }
});

test("OpenCode 2: the user's own rules win", async () => {
  assert.equal(decide(await v2Rules("build", [rule("*", "*", "allow")]), PAID[0]), "allow");
  assert.equal(decide(await v2Rules("build", [rule("meshy_*", "*", "deny")]), FREE[0]), "deny");
  const own = await v2Rules("build", [rule("meshy_image_to_3d", "*", "allow"), rule("shell", "*", "allow")]);
  assert.equal(decide(own, "meshy_image_to_3d"), "allow");
  assert.equal(decide(own, PAID[0]), "ask");
  assert.equal(decide(own, "shell", PAID_COMMANDS[0]), "allow");
});
