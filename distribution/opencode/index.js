// The Meshy plugin for OpenCode: Meshy's hosted MCP server and the two skills in skills/.
// OpenCode 1 calls server(), OpenCode 2 calls setup(); each ignores the other's entry point.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "skills");
const SKILLS = ["meshy-3d-generation", "meshy-3d-printing"];
const SERVER = "meshy";
const SERVER_URL = "https://mcp.meshy.ai/mcp";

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
    // What the user set up under the same name wins.
    await ctx.mcp.transform((editor) => {
      if (!editor.get(SERVER)) editor.set(SERVER, { type: "remote", url: SERVER_URL });
    });
    await ctx.skill.transform((editor) => {
      for (const skill of skills) if (!editor.get(skill.id)) editor.add(skill);
    });
  },
};
