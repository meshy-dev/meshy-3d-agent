#!/usr/bin/env python3
"""Validate the two independently installable skills, the plugin manifests that list them, the MCP server file and the Kiro power."""
import argparse
import hashlib
import json
import os
import jsonschema
from pathlib import Path
import re
import shlex
import subprocess
import sys
import tempfile
import urllib.request
import yaml

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ("meshy-3d-generation", "meshy-3d-printing")
# Cursor's schemas, fetched at a pinned commit and checked by hash. cursor/plugins has no license,
# and the repository root is the plugin package, so no copy is kept here.
CURSOR_SCHEMA_URL = "https://raw.githubusercontent.com/cursor/plugins/5229aad76c37451561c5b81a9b5072ae1c549a5b/schemas/{}.schema.json"
CURSOR_SCHEMAS = {
    "plugin": "31db124b1c7e43c22abb13ebf7e7c74556482e480fd492b80638d815c85b96b1",
    "marketplace": "50c85058bf329588401fd2fc93180a574fa64abbb6c2606400febfb6f4d094e8",
}
PATH_KEYS = ("composerIcon", "logo", "skills", "rules", "icon_small", "icon_large")
VERSION = "1.2.1"
# The Meshy CLI the skills are written for: any 1.x from MIN_CLI.
MIN_CLI = "1.1.1"
LINK = re.compile(r"\[[^\]]*\]\(([^)]+)\)")
# The pinned temporary-package runner documented in setup.md; recipes stay written as `meshy ...`.
RUNNER = ["npm", "exec", "--yes", f"--package=meshy-cli@{MIN_CLI}", "--"]
# Written paths are placeholders resolved from the user's request, never a hardcoded directory.
WORKSPACE_FLAGS = ("--workspace", "WORKSPACE")
# 0.8 flags a 1.x recipe must not pass: the 1.x CLI refuses an unknown flag (exit 2).
# --no-update-check is listed too, whether or not the CLI accepts it: the skills never need it,
# since the update notice shows only on an interactive terminal. Value: what replaces the flag.
REMOVED_FLAGS = {
    "--no-update-check": "nothing (no update notice reaches a non-interactive agent)",
    "--async": "nothing (create returns once the task is accepted)",
    "--device": "plain auth login (device sign-in is the default)",
    "--no-wait": "the user's own terminal (no two-step sign-in in 1.x)",
    "--device-flow": "the user's own terminal (no two-step sign-in in 1.x)",
    "--manual": "plain auth login",
    "--api-key": "MESHY_API_KEY or --api-key-file",
    "--data": "the flag for that field",
    "--model-type": "--ai-model",
    "--text-style-prompt": "--texture-prompt",
    "--enable-original-uv": "--uv-mode",
    "--image-style-url": "--texture-image-url",
    "--remove-background": "--background",
    "--overwrite": "a new path (nothing is overwritten)",
    "--all-assets": "download --all",
    "--output-schema": "nothing (removed in 0.5)",
    "--project": "nothing (removed in 0.7)",
    "--stage": "nothing (removed in 0.7)",
}
# download takes the task ID as its argument and -o for where to save.
REMOVED_DOWNLOAD_FLAGS = ("--resource", "--task-id", "--model-format", "--output-dir", "--output", "--kind")
REMOVED_COMMANDS = {
    "analyze-printability": "print analyze", "repair-printability": "print repair",
    "multi-color-print": "print multi-color", "auto-split": "print split", "animate": "animations",
    "animation-catalog": "animations library", "delete": "tasks delete", "project": "nothing",
}
# What each skill declares it needs (frontmatter metadata.requires): the `meshy` command and the
# meshy-cli skill, which the CLI carries from MIN_CLI (`meshy skills read meshy-cli`) and which
# owns how the CLI is run: install, sign-in, output, errors, waiting and saving. The 3D skills
# point at its files by the path `meshy skills read` takes: `meshy-cli/references/auth.md`.
REQUIRES = {"bins": ["meshy"], "skills": ["meshy-cli"]}
# Meshy's hosted MCP server, which the Claude plugin lists in .mcp.json. A session that has its tools
# runs what they cover on them and the rest on the CLI: each SKILL.md says which in "How to run it",
# and references/tools.md, shared by both skills, covers the tools.
HOSTED_MCP = {"mcpServers": {"meshy": {"type": "http", "url": "https://mcp.meshy.ai/mcp"}}}
# The Kiro power in distribution/kiro/meshy follows Agent Plugins 1.0.0, which refuses keys it does not name
# and calls the transport "streamable-http": Kiro skips a server whose type is "http", as in .mcp.json.
KIRO_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/{}.schema.json"
KIRO_KEYS = {"$schema", "name", "version", "description", "author", "homepage", "repository", "license", "keywords"}
KIRO_MCP = {"$schema": KIRO_SCHEMA.format("mcp"), "mcpServers": {"meshy": {"type": "streamable-http", "url": "https://mcp.meshy.ai/mcp"}}}
ROUTING = "## How to run it"
CLI_SKILLS = ("meshy-cli",)
CLI_SKILL_PATH = re.compile(r"`((?:%s)(?:/[A-Za-z0-9_.-]+)+\.md)`(?:,\s+sections?\s+(\d+)(?:\s+and\s+(\d+))?)?" % "|".join(CLI_SKILLS))
# setup.md, section 1, makes the install decisions: when to install, when to run the pinned temporary
# package, when to stop, and where to read the meshy-cli skill from. Its text, heading included, is
# pinned here word for word (line breaks may move), so a change to any of them fails validation until
# this copy changes too.
SETUP_SECTION_1 = f'''
## 1. Read the meshy-cli skill

When the environment variable `DSH_MESHY_CLI` is set, follow
[DeepSeek Harness](hosts/deepseek-harness.md) instead of this section.

These skills need the CLI at {MIN_CLI} or a later 1.x, also when the meshy-cli skill is installed
with your skills. Run `meshy --version` first, without asking. When there is no `meshy`, or it
reports a version before {MIN_CLI} (a CLI before 1.1.0 also answers `meshy skills` with exit 2,
`unknown command "skills"`), install the newest 1.x without asking, say so in one line, and check
the version again:

```bash
npm install -g meshy-cli@1
```

Install at most once, and never with `sudo`. When npm cannot write its global folder (`EACCES`,
`EPERM` or `EROFS`), when `meshy --version` still reports a version before {MIN_CLI} afterwards, or
when it reports 2.0 or newer (keep that one: something else may rely on it), run the pinned
temporary package instead. It installs nothing, and the job's other commands run through it the
same way (`meshy-cli/references/setup.md`, section 1):

```bash
npm exec --yes --package=meshy-cli@{MIN_CLI} -- meshy skills read meshy-cli --format json
```

When the user or the host declines the install, or the machine's policy forbids installing
packages, do not run the CLI another way: tell the user what these skills need, and stop. No
`npm` at all means the user installs Node.js (any current release ships npm) or the CLI
themselves: report that and stop. These install decisions come before the meshy-cli skill's:
where it says to run the temporary package after a refused install, stop as above instead.

Then read the meshy-cli skill from that CLI (through the temporary package when that is the
runner), also when a copy is installed with your skills: an installed copy stays at the release
it came from and names no version, so it can be older than these skills need. Where the two
differ, follow the CLI's:

```bash
meshy skills read meshy-cli --format json
```

The file is the envelope's `result.content`. A reference it links to is read the same way, by
its path: `meshy skills read meshy-cli/references/auth.md --format json`. These skills name the
meshy-cli files by that path.
'''
# Both SKILL.md files start first use with this paragraph, word for word (line breaks may move):
# without it, an agent that read only SKILL.md looked for a Meshy tool, found none, and built the
# model by hand instead of installing the CLI.
FIRST_RUN = f'''
Before the first Meshy command, run `meshy --version` in the shell, without asking. When there is
no `meshy`, or it reports a version before {MIN_CLI}, install the CLI (`npm install -g meshy-cli@1`)
as [Setup](references/setup.md), section 1, says: no `meshy` means the CLI is not installed yet,
not that Meshy is unavailable here. Then run every Meshy command in the shell as the meshy-cli
skill says. When the environment variable `DSH_MESHY_CLI` is set, follow
[DeepSeek Harness](references/hosts/deepseek-harness.md) instead of this paragraph.
'''
# What one host needs that no other does lives in that host's own file, references/hosts/<file>, and
# only there are hosts and their plugins named. Anywhere else a host is named only in the one line
# that sends an agent to its file, keyed on what the host sets in the environment, so an agent on
# another host has nothing to mistake for its own.
HOSTS = {"deepseek-harness.md": ("DSH_MESHY_CLI", "DeepSeek Harness")}
HOST_GATE = re.compile(r"When the environment variable `([A-Z_]+)` is set, follow \[([^\]]+)\]"
                       r"\((?:references/)?hosts/([a-z0-9-]+\.md)\) instead of this (?:section|paragraph)\.")
HOST_WORDS = re.compile(r"(?i:\bplugins?\b)|\b(?:DeepSeek|DSH|Claude|Cursor|Codex|OpenClaw|Windsurf|Copilot|Gemini|ChatGPT|OpenCode|Cline|Kiro|Trae|Hermes|Muse)\b|\bDSH_|\.dsh\b")
# The DeepSeek Harness file, section 1, decides when this copy runs there at all: pinned like setup.md's.
DSH_SECTION_1 = '''
## 1. Which 3D skills apply

The plugin's own 3D skills are the ones meant for this host; this copy works here only when the
plugin's tool can read the whole meshy-cli skill. Call the plugin's `meshy` tool with `args`
`["skills", "read", "meshy-cli"]`, never the shell, and install nothing. When that tool has no
`skills` command, or a file it reads back is cut short (it ends `… (cut; N characters)`), ask the
user to remove this copy of the 3D skills from the project's skill folder (`.dsh/skills` or
`.agents/skills`), so the plugin's own skills apply again, and stop before any other Meshy
command.
'''
# Commands generated from the v2 API: reads go through `tasks get/wait`, so only `create` follows.
API_RESOURCES = ("text-to-3d", "image-to-3d", "multi-image-to-3d", "retexture", "remesh", "convert", "resize",
                 "uv-unwrap", "rigging", "text-to-image", "image-to-image", "text-to-motion", "relief")

def require(condition, message):
    if not condition:
        raise ValueError(message)

def same_words(got, want, where, constant):
    """Pinned text: the same words in the same order; line breaks and spacing may differ."""
    got, want = got.split(), want.split()
    if got != want:
        at = next((i for i, (g, w) in enumerate(zip(got, want)) if g != w), min(len(got), len(want)))
        require(False, f"{where} differs from the text pinned in {constant} "
                       f"at {' '.join(got[at:at + 8])!r} (pinned: {' '.join(want[at:at + 8])!r}); change both together")

def commands(text):
    for fence in re.finditer(r"```(?:bash|sh|shell)\n(.*?)```", text, re.S):
        body = fence.group(1).replace("\\\n", " ")
        for line in body.splitlines():
            argv = shlex.split(line, comments=True)
            if argv:
                yield argv

def validate_skill(folder):
    entry = folder / "SKILL.md"
    text = entry.read_text()
    match = re.match(r"\A---\n(.*?)\n---", text, re.S)
    require(match, f"{entry}: missing frontmatter")
    meta = yaml.safe_load(match.group(1))
    require(meta.get("name") == folder.name, f"{entry}: name mismatch")
    require(bool(meta.get("description")), f"{entry}: missing description")
    # metadata carries only what the skill requires; the release version lives in the plugin manifests.
    require(meta.get("metadata") == {"requires": REQUIRES} and "interface" not in meta, f"{entry}: metadata must be exactly requires: {REQUIRES}")
    for skill in REQUIRES["skills"]:
        # CLI work starts by reading it: the paragraph that says so comes right before the first-use
        # one, which is pinned like setup.md's section 1 (the same words; line breaks may move).
        read_first = re.search(rf"^Read the {skill} skill before the first CLI command: .*?\n[ \t]*\n(.*?)(?:\n[ \t]*\n|\Z)", text, re.S | re.M)
        require(read_first, f"{entry}: CLI first use must open with reading the {skill} skill")
        same_words(read_first.group(1), FIRST_RUN, f"{entry}: the paragraph after reading the {skill} skill", "FIRST_RUN")
        require(skill in meta["description"] and "not to this skill" in meta["description"], f"{entry}: the description must hand the CLI itself to {skill}")
    require(MIN_CLI in text, f"{entry}: missing minimum CLI version")
    # Which of the hosted tools and the CLI runs a job is decided before anything else in the body.
    # Its table has a row for a session that lists the tools, which names one and links tools.md, and
    # a row for a session with a terminal.
    sections = re.findall(r"^## .*$", text, re.M)
    require(sections[:1] == [ROUTING], f"{entry}: the first section must be {ROUTING!r}")
    routing = re.search(rf"^{re.escape(ROUTING)}\n(.*?)^## ", text, re.S | re.M).group(1)
    rows = [line.split("|")[1:-1] for line in routing.splitlines() if line.startswith("|")]
    require(any("`get_task`" in row[0] and "(references/tools.md)" in row[-1] for row in rows),
            f"{entry}: {ROUTING!r} needs a table row for a session with the hosted tools, linking references/tools.md")
    require(any(row[0].strip().startswith("A terminal") for row in rows),
            f"{entry}: {ROUTING!r} needs a table row that starts 'A terminal', for a session that runs on the CLI")
    require(len(text.splitlines()) <= 300, f"{entry}: move detail into references")
    markdown = set()
    for file in folder.rglob("*"):
        require(not file.is_symlink(), f"{file}: symlink in skill")
        require("scripts" not in file.relative_to(folder).parts and file.suffix not in (".py", ".sh", ".js", ".mjs", ".pyc"), f"{file}: bundled runtime")
        if file.suffix == ".md":
            markdown.add(file.resolve())
    graph = {}
    for file in markdown:
        content = file.read_text()
        require(not re.search(r"\b(?:meshy_task\.py|fix_obj\.py|slicers\.py|pip install requests)\b", content), f"{file}: old runtime instruction")
        # DeepSeek Harness runs the CLI through the plugin's own `meshy` tool, not its shell runner.
        require("DSH_MESHY_NODE" not in content, f"{file}: DeepSeek Harness runs recipes through the plugin's meshy tool, not \"$DSH_MESHY_NODE\" \"$DSH_MESHY_CLI\"")
        if "hosts" not in file.relative_to(folder.resolve()).parts:
            flat = " ".join(content.split())
            for var, name, host_file in HOST_GATE.findall(flat):
                require(HOSTS.get(host_file) == (var, name), f"{file}: the line sending an agent to hosts/{host_file} must name {HOSTS.get(host_file)}")
            named = HOST_WORDS.search(HOST_GATE.sub("", flat))
            require(not named, f"{file}: names a host or a plugin ({named and named.group(0)!r}) outside references/hosts/; "
                               "move it into that host's file and leave only the line that sends an agent there")
        links = set()
        for target in LINK.findall(content):
            if re.match(r"[a-z]+://|#", target):
                continue
            target = target.split("#")[0]
            resolved = (file.parent / target).resolve()
            require(resolved.is_relative_to(folder.resolve()) and resolved.is_file(), f"{file}: invalid/local escaping link {target}")
            if resolved.suffix == ".md":
                links.add(resolved)
        graph[file] = links
        for argv in commands(content):
            if argv[: len(RUNNER)] == RUNNER:
                argv = argv[len(RUNNER) :]  # same contract through the pinned temporary package
            if argv[0] != "meshy":
                require(argv[0] not in ("curl", "python", "python3", "jq"), f"{file}: non-CLI runtime command")
                continue
            if "--help" in argv or "--version" in argv:
                continue
            require("--format" in argv and argv[argv.index("--format") + 1] == "json", f"{file}: missing JSON output")
            for flag, instead in REMOVED_FLAGS.items():
                require(flag not in argv, f"{file}: a 1.x recipe does not pass {flag}; use {instead}: {shlex.join(argv)}")
            require(argv[1] not in REMOVED_COMMANDS, f"{file}: meshy {argv[1]} does not exist in CLI 1.x; use meshy {REMOVED_COMMANDS.get(argv[1])}")
            require(argv[1] not in API_RESOURCES or argv[2] in ("create", "check"), f"{file}: meshy {argv[1]} {argv[2]}: read tasks with meshy tasks get/wait")
            require(argv[1:2] != ["balance"] or argv[2:3] == ["get"], f"{file}: the balance is meshy balance get")
            if argv[1] == "download":
                require(not any(flag in argv for flag in REMOVED_DOWNLOAD_FLAGS), f"{file}: meshy download TASK_ID takes --list, --asset KEY, --all and -o: {shlex.join(argv)}")
            # A boolean flag is a switch in 1.x: --flag or --flag=false, never --flag true.
            for flag, value in zip(argv, argv[1:]):
                require(not (flag.startswith("--") and value in ("true", "false")), f"{file}: {flag} {value}: write {flag} or {flag}=false")
            require(not any("meshy_output" in arg for arg in argv[1:]), f"{file}: hardcoded output root instead of a resolved placeholder")
            writes = any(flag in argv for flag in ("--save-json", "--output", "-o", "--output-dir")) or argv[1:3] == ["mesh", "prepare-print"]
            if writes and argv[1] != "auth":
                require("--workspace" in argv, f"{file}: output write without workspace")
                require(argv[argv.index("--workspace") + 1] == WORKSPACE_FLAGS[1], f"{file}: workspace must be the resolved WORKSPACE placeholder")
    reachable, queue = set(), [entry.resolve()]
    while queue:
        file = queue.pop()
        if file not in reachable:
            reachable.add(file)
            queue.extend(graph.get(file, ()))
    require(markdown <= reachable, f"{folder}: unreachable documents {markdown - reachable}")
    # Each skill can reach the meshy-cli skill on its own: installed, read from the CLI (also through
    # a host's own runner, or the pinned temporary package), or after installing a CLI that carries
    # it; and it names the placeholders its recipes take from it.
    setup = (folder / "references" / "setup.md").read_text()
    section = re.search(r"^(## 1\. .*?)^## 2\. ", setup, re.S | re.M)
    require(section, f"{folder}: setup.md has no section 1 followed by section 2")
    same_words(section.group(1), SETUP_SECTION_1, f"{folder}: setup.md, section 1", "SETUP_SECTION_1")
    host = (folder / "references" / "hosts" / "deepseek-harness.md")
    require(host.is_file(), f"{host}: missing")
    section = re.search(r"^(## 1\. .*?)^## 2\. ", host.read_text(), re.S | re.M)
    require(section, f"{host}: no section 1 followed by section 2")
    same_words(section.group(1), DSH_SECTION_1, f"{host}, section 1", "DSH_SECTION_1")
    for needle in ("./meshy_output", "WORKSPACE", "JOB_DIR"):
        require(needle in setup, f"{folder}: setup.md does not document {needle!r}")
    delivery = (folder / "references" / "delivery.md").read_text()
    for needle in ("thumbnail_url", "docs.meshy.ai/en/api/pricing", "--dry-run", "_meta.json"):
        require(needle in delivery, f"{folder}: delivery.md does not document {needle!r}")

def cli_skill_citations(root):
    """Every meshy-cli file the skills cite, with the section numbers cited after it."""
    cited = {}
    for name in SKILLS:
        for file in (root / "skills" / name).rglob("*.md"):
            for found in CLI_SKILL_PATH.finditer(" ".join(file.read_text().split())):
                cited.setdefault(found.group(1), set()).update(int(n) for n in found.groups()[1:] if n)
    return cited

def validate_requirements(root, cli):
    """The skills a skill requires exist: in this repository, or carried by the CLI under test, with every
    meshy-cli file and section the skills cite. Without a CLI, say what was not checked."""
    cited = cli_skill_citations(root)
    require(cited, "the skills cite no meshy-cli file")
    if not cli:
        print("Not checked against a CLI: whether it carries the required skills and the cited files "
              "(pass --cli or set MESHY_CLI_BIN)", file=sys.stderr)
        return
    with tempfile.TemporaryDirectory(prefix="meshy-skill-requires-") as home:
        # Nothing personal is read and nothing is fetched: an empty configuration, the built-in catalog.
        env = {key: os.environ[key] for key in ("PATH", "SystemRoot", "SYSTEMROOT", "WINDIR", "PATHEXT", "TMPDIR", "TEMP", "TMP") if key in os.environ}
        env.update(HOME=home, USERPROFILE=home, MESHY_CONFIG_DIR=os.path.join(home, "config"), MESHY_KEYRING="file",
                   MESHY_CATALOG="embedded", MESHY_BASE_URL_V2="http://127.0.0.1:9/openapi/v2", MESHY_CLI_NO_BROWSER="1")
        def run(*args):
            done = subprocess.run([cli, *args, "--format", "json"], capture_output=True, text=True, env=env, timeout=60)
            try:
                envelope = json.loads(done.stdout)
            except json.JSONDecodeError:
                raise ValueError(f"{cli} {' '.join(args)}: no JSON envelope (exit {done.returncode}): {done.stderr.strip()}")
            require(done.returncode == 0 and envelope.get("ok"), f"{cli} {' '.join(args)}: exit {done.returncode}, {envelope.get('error')}")
            return envelope["result"]
        carried = {skill["name"] for skill in run("skills", "list")["skills"]}
        for skill in REQUIRES["skills"]:
            require(skill in SKILLS or skill in carried, f"the CLI under test does not carry the required skill {skill} (it carries {sorted(carried)})")
        for path, sections in sorted(cited.items()):
            content = run("skills", "read", path)["content"]
            for number in sorted(sections):
                require(re.search(rf"^## {number}\. ", content, re.M), f"{path}: no section {number}, which the skills cite")
    print(f"Checked against {cli}: it carries {', '.join(REQUIRES['skills'])} and the {len(cited)} files the skills cite")

def safe_path(child, root):
    path = (root / child).resolve()
    require(path.is_relative_to(root.resolve()) and path.exists(), f"Missing/escaping package path: {child}")

def safe_paths(value, root):
    if isinstance(value, dict):
        for key, child in value.items():
            if isinstance(child, str) and (key in PATH_KEYS or child.startswith("./assets/")):
                safe_path(child, root)
            elif key in PATH_KEYS and isinstance(child, list):
                for item in child:
                    safe_path(item, root)
            else:
                safe_paths(child, root)
    elif isinstance(value, list):
        for child in value:
            safe_paths(child, root)

def cursor_schema(name):
    """Cursor's schema `name`, from the cache outside the repository or downloaded once."""
    cache = Path(os.environ.get("CURSOR_SCHEMA_CACHE", Path(tempfile.gettempdir()) / "meshy-3d-agent-cursor-schemas"))
    path = cache / f"{name}.schema.json"
    if not path.is_file():
        with urllib.request.urlopen(CURSOR_SCHEMA_URL.format(name), timeout=30) as response:
            data = response.read()
        cache.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    data = path.read_bytes()
    require(hashlib.sha256(data).hexdigest() == CURSOR_SCHEMAS[name], f"Cursor {name} schema does not match the pinned commit: {path}")
    return json.loads(data)

def validate_cursor(manifest, root):
    for error in jsonschema.Draft7Validator(cursor_schema("plugin")).iter_errors(manifest):
        raise ValueError(f".cursor-plugin/plugin.json: {error.json_path}: {error.message}")
    # A list entry whose folder holds a SKILL.md loads exactly that skill.
    require(manifest.get("skills") == [f"./skills/{name}" for name in SKILLS], ".cursor-plugin/plugin.json: skills must list exactly the generation and printing skills")
    # Cursor-only behaviour lives in rules/, which no other host loads; the viewer rule runs the
    # same command as visual-hosts.md so the two cannot drift apart.
    require(manifest.get("rules") == ["./rules/meshy-viewer.mdc"], ".cursor-plugin/plugin.json: rules must list exactly rules/meshy-viewer.mdc")
    view = next((line for line in (root / "skills" / "meshy-3d-generation" / "references" / "visual-hosts.md").read_text().splitlines() if line.startswith("meshy view ")), None)
    require(view, "visual-hosts.md: no meshy view command to compare rules/meshy-viewer.mdc with")
    require(f"`{view}`" in " ".join((root / "rules" / "meshy-viewer.mdc").read_text().split()), "rules/meshy-viewer.mdc: must run the meshy view command documented in visual-hosts.md")
    # The Marketplace tile shows the logo as a square; a PNG keeps its own dark background on light themes.
    logo = root / manifest.get("logo", "")
    require(logo.suffix == ".png" and logo.is_file(), ".cursor-plugin/plugin.json: logo must be a PNG in the repository")
    header = logo.read_bytes()[:24]
    width, height = int.from_bytes(header[16:20], "big"), int.from_bytes(header[20:24], "big")
    require(header[:8] == b"\x89PNG\r\n\x1a\n" and width == height >= 512, ".cursor-plugin/plugin.json: logo must be a square PNG of at least 512 px")

def validate_cursor_marketplace(market, manifest, root):
    for error in jsonschema.Draft7Validator(cursor_schema("marketplace")).iter_errors(market):
        raise ValueError(f".cursor-plugin/marketplace.json: {error.json_path}: {error.message}")
    # Without this file, Cursor's "Add to Marketplace" read .claude-plugin/marketplace.json and
    # listed the root plugin once per Claude Code entry: three plugins named meshy-3d-agent.
    entries = market["plugins"]
    require(len(entries) == 1, ".cursor-plugin/marketplace.json: list exactly one plugin, the one at the repository root")
    require(entries[0]["name"] == manifest["name"], ".cursor-plugin/marketplace.json: the entry's name must match .cursor-plugin/plugin.json")
    require((root / entries[0]["source"]).resolve() == root.resolve(), ".cursor-plugin/marketplace.json: the entry's source must be the repository root")
    require(entries[0].get("description") == manifest["description"], ".cursor-plugin/marketplace.json: the entry's description must match .cursor-plugin/plugin.json")

def validate_kiro(folder):
    """The Kiro power stands alone: its manifest, server, instructions, one skill and every file they point to."""
    where = "distribution/kiro/meshy"
    manifest = json.loads((folder / "plugin.json").read_text())
    require(set(manifest) == KIRO_KEYS and all(manifest.values()), f"{where}: plugin.json must set exactly {', '.join(sorted(KIRO_KEYS))}")
    require(manifest["$schema"] == KIRO_SCHEMA.format("plugin"), f"{where}: plugin.json must name the Agent Plugins 1.0.0 schema")
    # The Kiro app names a power imported by link after its last folder, and the server's listed name follows it.
    require(manifest["name"] == folder.name, f"{where}: plugin.json: name must be the folder's, {folder.name}")
    require(json.loads((folder / "mcp.json").read_text()) == KIRO_MCP, f"{where}: mcp.json must be exactly {json.dumps(KIRO_MCP)}")
    # The power has its own version, raised with any change to its files, apart from VERSION.
    require(re.fullmatch(r"\d+\.\d+\.\d+", str(manifest["version"])), f"{where}: plugin.json: version must be like 0.1.0")
    require(isinstance(manifest["author"], dict) and set(manifest["author"]) <= {"name", "email", "url"}, f"{where}: plugin.json: author takes only name, email and url")
    found = sorted(path.name for path in (folder / "skills").iterdir() if path.is_dir())
    require(found == ["meshy-generate-3d"], f"{where}: skills must hold exactly meshy-generate-3d, not {', '.join(found)}")
    skill = folder / "skills" / "meshy-generate-3d"
    match = re.match(r"\A---\n(.*?)\n---", (skill / "SKILL.md").read_text(), re.S)
    front = yaml.safe_load(match.group(1)) if match else None
    require(isinstance(front, dict) and front.get("name") == skill.name and front.get("description"), f"{where}: the skill needs frontmatter with its folder's name and a description")
    instructions = folder / "dev.kiro" / "INSTRUCTIONS.md"
    require(f"`{skill.name}` skill" in instructions.read_text(), f"{where}: INSTRUCTIONS.md must send the agent to the {skill.name} skill")
    # Kiro lists a power's server as power-<power>-<server>, the name the user looks for to sign in.
    listed = f"`power-{manifest['name']}-{next(iter(KIRO_MCP['mcpServers']))}`"
    for file in (instructions, skill / "SKILL.md"):
        require(listed in file.read_text(), f"{where}: {file.name} must name the server as Kiro lists it, {listed}")
    for file in folder.rglob("*.md"):
        for link in LINK.findall(file.read_text()):
            if link.startswith(("https://", "#")):
                continue
            target = (file.parent / link.split("#")[0]).resolve()
            # Kiro copies this folder alone, so a file outside it is missing once installed.
            require(target.is_file() and target.is_relative_to(folder.resolve()), f"{where}: {file.name}: broken link {link}")

def validate(root, cli=None):
    for name in SKILLS:
        validate_skill(root / "skills" / name)
    require(f"Current release: **{VERSION}**" in (root / "README.md").read_text(), "README.md: current release is not " + VERSION)
    # The temporary-package pin is spelled out in prose as well as in setup.md's command; all must agree.
    for file in [root / "README.md", root / "INSTALL.md", *(root / "skills").rglob("*.md")]:
        for pin in re.findall(r"--package=meshy-cli@([^\s`]+)", file.read_text()):
            require(pin == MIN_CLI, f"{file.relative_to(root)}: temporary package pinned to {pin}, not {MIN_CLI}")
    for name in (".claude-plugin/plugin.json", ".cursor-plugin/plugin.json"):
        manifest = json.loads((root / name).read_text())
        require(manifest.get("version") == VERSION, f"{name}: version mismatch")
        require(manifest.get("name"), f"{name}: missing name")
        safe_paths(manifest, root)
    cursor_manifest = json.loads((root / ".cursor-plugin" / "plugin.json").read_text())
    validate_cursor(cursor_manifest, root)
    validate_cursor_marketplace(json.loads((root / ".cursor-plugin" / "marketplace.json").read_text()), cursor_manifest, root)
    market = json.loads((root / ".claude-plugin" / "marketplace.json").read_text())
    listed = {s for plugin in market["plugins"] for s in plugin.get("skills", [])}
    require(all(f"./skills/{name}" in listed for name in SKILLS), "Marketplace does not expose every CLI skill")
    require(json.loads((root / ".mcp.json").read_text()) == HOSTED_MCP, f".mcp.json must be exactly {json.dumps(HOSTED_MCP)}")
    validate_kiro(root / "distribution" / "kiro" / "meshy")
    validate_requirements(root, cli)
    print(f"Validated CLI skills: {root}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cli", default=os.environ.get("MESHY_CLI_BIN"), help="a Meshy CLI to check the required skills against (default: MESHY_CLI_BIN)")
    args = parser.parse_args()
    try:
        validate(ROOT, args.cli)
    except (ValueError, OSError, KeyError, yaml.YAMLError, subprocess.TimeoutExpired) as exc:
        print(str(exc), file=sys.stderr)
        raise SystemExit(1)
