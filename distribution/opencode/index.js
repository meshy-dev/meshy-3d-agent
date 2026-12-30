// The Meshy plugin for OpenCode: Meshy's hosted MCP server and the two skills in skills/.
// OpenCode 1 calls server(), OpenCode 2 calls setup(); each ignores the other's entry point.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "skills");
const SKILLS = ["meshy-3d-generation", "meshy-3d-printing"];
const SERVER = "meshy";
const SERVER_URL = "https://mcp.meshy.ai/mcp";

// Meshy's tools that spend no credits, by exact name: any other, one added later included, asks.
const FREE_TOOLS = ["check_printability", "get_account", "get_balance", "get_task", "list_animations", "list_tasks", "plan_job"];
// Without these, OpenCode's defaults run every call unasked. Later rules win.
const TOOL_RULES = [[`${SERVER}_*`, "ask"], ...FREE_TOOLS.map((tool) => [`${SERVER}_${tool}`, "allow"])];
// The skills can also spend credits through meshy-cli in the shell. These match the command's text,
// so they catch the CLI under its own name or through npx or npm exec, not behind a script.
const SHELL_RULES = [
  ["*meshy* make *", "ask"],
  ["*meshy* create *", "ask"],
  ["*meshy* api *", "ask"],
  ["*meshy* make * --dry-run", "allow"],
  ["*meshy* make * --dry-run --format json", "allow"],
];

// OpenCode 1: a user's rule for the same key replaces ours, and the rest of theirs come after ours,
// so they win. The shell rules sit under "bash*", a key apart from the user's own "bash".
function askFirst(permission) {
  const theirs = typeof permission === "string" ? { "*": permission } : (permission ?? {});
  const ours = { ...Object.fromEntries(TOOL_RULES), "bash*": Object.fromEntries(SHELL_RULES) };
  for (const key of Object.keys(theirs)) delete ours[key];
  return { ...ours, ...theirs };
}

// OpenCode 2: right after OpenCode's own rule that allows everything, ahead of an agent's own rules
// and the user's. The explore agent then denies everything but a few tools, the shell among them, so
// the shell rules go after that.
function askFirstV2(agent) {
  const insert = (rules, action, effect) => {
    const at = agent.permissions.findIndex(
      (rule) => rule.action === action && rule.resource === "*" && rule.effect === effect,
    );
    agent.permissions.splice(at + 1, 0, ...rules);
  };
  const shell = SHELL_RULES.map(([resource, effect]) => ({ action: "shell", resource, effect }));
  const tools = TOOL_RULES.map(([action, effect]) => ({ action, resource: "*", effect }));
  if (agent.id === "explore") insert(shell, "shell", "allow");
  insert(agent.id === "explore" ? tools : [...tools, ...shell], "*", "allow");
}

// OpenCode 2 takes a skill's text from the plugin rather than from a folder. The frontmatter's name
// and description are one line each, the description a JSON-compatible quoted string.
function readSkill(id) {
  const path = join(SKILLS_DIR, id, "SKILL.md");
  const [, front, content] = readFileSync(path, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  const description = JSON.parse(front.match(/^description: (".*")\s*$/m)[1]);
  return { id, name: id, description, path, content };
}

export default {
  id: "meshy",

  async server() {
    return {
      async config(config) {
        config.permission = askFirst(config.permission);
        config.mcp ??= {};
        config.mcp[SERVER] ??= { type: "remote", url: SERVER_URL, enabled: true };
        config.skills ??= {};
        config.skills.paths ??= [];
        if (!config.skills.paths.includes(SKILLS_DIR)) config.skills.paths.push(SKILLS_DIR);
      },
    };
  },

  async setup(ctx) {
    const skills = SKILLS.map(readSkill);
    // Before the server, so its tools are never there without the rules.
    await ctx.agent.transform((editor) => {
      for (const { id } of editor.list()) editor.update(id, askFirstV2);
    });
    // What the user set up under the same name wins.
    await ctx.mcp.transform((editor) => {
      if (!editor.get(SERVER)) editor.set(SERVER, { type: "remote", url: SERVER_URL });
    });
    await ctx.skill.transform((editor) => {
      for (const skill of skills) if (!editor.get(skill.id)) editor.add(skill);
    });
  },
};
