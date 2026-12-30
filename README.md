# Meshy 3D Agent

Meshy skills for creating digital assets and preparing 3D prints. The skills drive
**Meshy CLI 1.x** (1.1.1 or later, `meshy`), a native binary installed with npm, and the Meshy v2
API, and build on the CLI's own **meshy-cli** skill, which covers installing the CLI, signing in
and reading what it prints. Where a session also lists the tools of Meshy's hosted MCP server
(`https://mcp.meshy.ai/mcp`), the skills run what those tools cover on them and the rest on the
CLI; see [Hosted tools](#hosted-tools). They are instructions and references only — no bundled
runtime scripts. Current release: **1.2.1**.

**The CLI requires a paid Meshy plan (Pro or above),** and generation spends Meshy credits. Sign in with
your Meshy account; no API key needed, except for the Creative Lab print products (figures,
lamps, keychains and the like), which take an API key you save yourself. A Free account can
sign in, but creating tasks is refused (HTTP 402 `plan_upgrade_required`, CLI exit 9). On the
hosted tools, what an account can create and download depends on its plan and credits, and a
tool says so when it refuses a request. Plans and prices: <https://www.meshy.ai/pricing>.

## Let your agent install it

Paste this into Claude Code, Codex, Cursor, OpenClaw, Hermes Agent, Meta Muse or another agent:

> Help me install Meshy CLI and the meshy-3d-agent skills:
> https://raw.githubusercontent.com/meshy-dev/meshy-3d-agent/main/INSTALL.md

[INSTALL.md](INSTALL.md) walks the agent through the CLI, the skills for its host and one
browser sign-in.

**Claude users: install from this repository.** Claude's plugin directory lists an old release of
this plugin (0.6.0) that is not updated. If you installed it from there, uninstall that copy first
(in Claude Code: `/plugin`, the **Installed** tab). Then use the prompt above, or add the repository
as a plugin marketplace in Claude Code:

```text
/plugin marketplace add meshy-dev/meshy-3d-agent
/plugin install meshy-3d-generation@meshy-3d-agent
/plugin install meshy-3d-printing@meshy-3d-agent
```

## Start by asking for what you want

Once installed, say the thing, in your own words:

> Turn this photo into a textured GLB and save it to `./assets/chest.glb`. Set it up if it
> isn't yet.

The agent resolves the CLI, checks whether a session already exists and, if not, starts one
browser login and shows you a link and a code. You approve in the browser; nothing is pasted
into the chat, no API key is copied, and the agent then continues the request you actually
made. The file lands at the path you named — `./meshy_output` is only the fallback when you
name none — with a rendered preview alongside it and the task IDs for whatever you ask next
("make a 1500-face LOD", "now as FBX", "scale it to 150 mm").

Two more things worth knowing:

- **The agent installs the CLI.** With no `meshy` (or a 0.x one, or a 1.x before 1.1.1), it runs
  `npm install -g meshy-cli@1`. Where npm cannot write its global folder (`EACCES`, `EPERM` or
  `EROFS`), an older `meshy` still comes first on `PATH` after installing, or a newer major
  version is already installed, it runs the pinned package temporarily instead
  (`npm exec --yes --package=meshy-cli@1.1.1 -- meshy …`); where you decline the install, or the
  machine's policy forbids it, it stops and says so.
- **Local print work needs no account.** Rescaling an OBJ or opening a 3MF in a slicer runs
  entirely on your machine — no login, no balance check, no credits.

### Doing it by hand instead

```bash
npm install -g meshy-cli@1
meshy --version
meshy auth login
meshy balance get --format json
```

`meshy auth login` prints a link and a code, opens the link when it runs in a terminal, and
waits until you approve in your browser; in SSH, CI or container sessions open the printed link
on any device. Keep the login process alive until you have approved. The CLI stores and refreshes the session;
both skills reuse it under the same OS user and CLI configuration, in any directory. On the China
site add `--region cn` to the login; the CLI remembers the region for later commands.

An existing `MESHY_API_KEY` overrides the stored browser session — keep it if that is
intentional; `auth status` reports the effective source. Explicit key files need
`--api-key-file`; the CLI never searches `.env`. Never paste a key into a chat. The CLI's own
[meshy-cli skill](https://github.com/meshy-dev/meshy-cli/tree/main/skills/meshy-cli) has the
version, sign-in, path and error handling in full; `meshy skills read meshy-cli` prints it.

## Skills

| Skill | Workflow |
|---|---|
| [meshy-3d-generation](skills/meshy-3d-generation/SKILL.md) | Text/image/2D/motion, textures, remesh, conversion, sizing, UV, rigging and animation |
| [meshy-3d-printing](skills/meshy-3d-printing/SKILL.md) | White models, multi-color 3MF, analysis/repair, Creative Lab products and slicers |

Both build on the **meshy-cli** skill, which lives with the CLI in
[meshy-dev/meshy-cli](https://github.com/meshy-dev/meshy-cli/tree/main/skills/meshy-cli) and is
released with it: install it beside them (`npx skills add meshy-dev/meshy-cli -g -y`, or
`meshy skills install`, which installs all three). The 3D skills read it from the CLI they run
with `meshy skills read meshy-cli`, also where a copy is installed, since that copy can be older. Each 3D skill installs on its own beside it;
printing controls its generation parameters from the start.
Requested formats and already-approved budgets are preserved. Cost estimates come from
`meshy make --dry-run` or the published price list, never from your balance; the real charge is
the task's own `consumed_credits`. No live spending happens during install.

Install these directories with your host's skills installer, or copy each **whole directory**:

- Claude Code: `.claude/skills/` (the repository also retains its Claude plugin manifest).
- Cursor: `.cursor/skills/`, or the whole repository as a plugin (see [Cursor plugin](#cursor-plugin)).
- Codex: `.agents/skills/`.
- OpenCode: `.opencode/skills/`, or the whole repository as a plugin (see [OpenCode plugin](#opencode-plugin)).

Replace a prior managed skill directory rather than merging files, so old `scripts/` files are
removed. Back up personal edits before replacement. Do not remove model projects or CLI state.
Host discovery and browser interaction require a real host smoke test; local contract tests
alone do not certify a host or operating system.

### Hosted tools

Meshy's hosted MCP server gives an agent Meshy's tools with nothing to install: generating,
texturing, remeshing, resizing, rigging, animating, finding and downloading models, under the
Meshy account the user connects in the host. Each `SKILL.md` opens with *How to run it*, which
decides between the tools and the CLI from what the session has:

- **meshy-3d-generation** uses the tools first and the CLI for what they do not do, such as UV
  unwrapping or a model file from outside Meshy. With a terminal and no tools, everything runs on
  the CLI, as before.
- **meshy-3d-printing** runs a print job on the CLI from its first step wherever there is a
  terminal. With the tools and no terminal it makes the model, sizes it and hands over its STL or
  3MF download, and says that print preparation is not available there.

[`references/tools.md`](skills/meshy-3d-generation/references/tools.md), shared by both skills,
covers the tools: which one a request needs, credits and consent, and how the CLI continues from
a model they made.

The Claude plugin lists the server in [`.mcp.json`](.mcp.json), so installing the plugin offers
it: in Claude Code it loads with the plugin and waits for a sign-in; in Claude chat, where a skill
has no terminal for the CLI, it is listed with the plugin for the user to connect. The
[OpenCode plugin](#opencode-plugin) adds it too. Other hosts get the tools only when the user
connects the server there themselves. Privacy policy:
<https://www.meshy.ai/privacy-policy>.

### Cursor plugin

The repository is also a Cursor plugin. [`.cursor-plugin/plugin.json`](.cursor-plugin/plugin.json)
loads `meshy-3d-generation` and `meshy-3d-printing`, plus a Cursor-only rule,
[`rules/meshy-viewer.mdc`](rules/meshy-viewer.mdc), that shows previews inline and opens a delivered
model in Cursor's browser beside the chat. Only the plugin carries that rule: skills installed with
`npx skills add` or copied into `.cursor/skills/` don't, and there the handover names `meshy view`
instead. To load the plugin from a clone instead of the marketplace:

```bash
git clone https://github.com/meshy-dev/meshy-3d-agent.git ~/.cursor/plugins/local/meshy-3d-agent
```

Restart Cursor or run **Developer: Reload Window**, then check under **Customize** that both
skills are listed. Clone into that folder rather than symlinking to it: Cursor skips a symlink
that points outside `~/.cursor/plugins/local`. On Enterprise plans an admin has to allow local
plugin imports first.

You need npm (to install the CLI) and the paid Meshy plan described at the top of this page. The skills
quote an estimate in credits and stay within the budget you approve before starting a paid task.

Cursor's agent runs terminal commands in a sandbox that blocks most network access, so the first
sign-in or task asks to run outside it. To let the Meshy CLI through, add Meshy's domains to
`.cursor/sandbox.json` in your project (or `~/.cursor/sandbox.json` for every project):

```json
{
  "networkPolicy": {
    "allow": ["api.meshy.ai", "www.meshy.ai", "assets.meshy.ai", "docs.meshy.ai"]
  }
}
```

On the China site, use `api.meshy.cn`, `meshy.cn`, `assets.meshy.cn` and `docs.meshy.cn` instead. A team admin can set the same
allowlist for everyone in Cursor's dashboard. See
[Cursor's sandbox reference](https://cursor.com/docs/reference/sandbox).

### OpenCode plugin

The repository is also an [OpenCode](https://opencode.ai) plugin, for OpenCode 1 and 2.
[`distribution/opencode/index.js`](distribution/opencode/index.js) adds Meshy's hosted MCP server
and both skills in one install. On OpenCode 2:

```bash
opencode plugin add github:meshy-dev/meshy-3d-agent
opencode mcp auth meshy
```

On OpenCode 1, the first command is `opencode plugin github:meshy-dev/meshy-3d-agent --global`.
The second command opens Meshy in your browser to sign in; approve within 10 minutes, or run it again.
The plugin takes a few seconds to load after the install: if `opencode mcp list` shows no servers,
wait and run it again.

If you already have some of this:

- A server you named `meshy` in `opencode.json` is kept, on both versions. On the China site, add one
  with `https://mcp.meshy.cn/mcp` there.
- A skill you installed yourself under the same name is kept on OpenCode 2. On OpenCode 1 the plugin's
  copy replaces it.

The plugin makes OpenCode ask before each Meshy call that may spend credits; if you decline, no request
is sent. Tools known to be free, such as `meshy_get_task`, `meshy_get_balance` and `meshy_plan_job`,
run without asking; every other Meshy tool asks. Commands that create something through
[meshy-cli](https://github.com/meshy-dev/meshy-cli) ask too, except a `--dry-run`. OpenCode
recognizes those by the command's text, so it does not see one inside a script. All of this covers
only a server named `meshy`; one under another name, or added without the plugin, follows your own
rules.

Your own permission rules win. To run Meshy's tools without asking, add this to `opencode.json` on
OpenCode 2:

```json
{ "permissions": [{ "action": "meshy_*", "resource": "*", "effect": "allow" }] }
```

On OpenCode 1, it is `{ "permission": { "meshy_*": "allow" } }`. A rule that allows everything, or
every shell command, turns off the asking it covers.

`opencode run` can't ask, so it refuses these calls. Start OpenCode and ask for a model there.

To use the hosted tools without the skills, add only the server (OpenCode 2):

```bash
opencode mcp add meshy --url https://mcp.meshy.ai/mcp --global
opencode mcp auth meshy
```

### OpenClaw and Hermes Agent

OpenClaw installs one skill per listing, so it gets both workflows in a single skill that lives in
[meshy-openclaw](https://github.com/meshy-dev/meshy-openclaw) and carries this repository's
references. It is published on ClawHub as
[Meshy 3D Agent](https://clawhub.ai/arlieeee/skills/meshy-3d-agent):
`openclaw skills install @arlieeee/meshy-3d-agent`.

Hermes Agent reads the same skills from skills.sh, ClawHub or GitHub:
`hermes skills install meshy-dev/meshy-3d-agent/skills/meshy-3d-generation`, or
`npx skills add … -a hermes-agent` as in [INSTALL.md](INSTALL.md).

Until the 0.6.0 skills release the OpenClaw skill was a separate Python client that called the
REST API with an API key. It is gone; its task IDs remain usable from the CLI.

## Data and local effects

The CLI sends prompts, media and task requests to the resolved Meshy API origins (normally
`api.meshy.ai`, or `api.meshy.cn` on the China site); OAuth opens Meshy's browser page. Its API
commands are built from the spec the docs site publishes (`docs.meshy.ai`, or `docs.meshy.cn`),
fetched without a credential and cached in the configuration folder. API requests name the
CLI and the AI agent running it (from the variables each agent sets) in their User-Agent;
`MESHY_CLI_AGENT=none` leaves the agent out. Asset downloads contact their media hosts without
the API credential; input URLs are checked by the API, not fetched by the CLI first. npm is
contacted when the CLI is installed or run as a temporary package. An unexpected custom API or login origin must be resolved before
credentials are sent.

CLI profiles normally live in `~/.config/meshy/credentials.v2.json` with mode 0600, their keys
and tokens encrypted under a key the OS keeps (Keychain, DPAPI or the Secret Service) or, where
no OS store is usable (CI, containers, many SSH sessions), a 0600 `master.key` beside the file.
`MESHY_CONFIG_DIR` moves the config root, including the journal of create requests;
`MESHY_CREDENTIALS_PATH` overrides only the credential file. CLI 0.8 reads the same file, so a
login made by either works for both. The skills never read or copy tokens, and never print a
token, device code or signed URL.
`auth login --profile` changes the shared active profile, so concurrent tasks should not switch
accounts independently. Profile sharing is local, not automatic across machines or containers.

Models, previews and the small `_meta.json` sidecar that records each delivered task are written
inside one workspace per job: the directory you named, or `./meshy_output` when you named none.
Every writing command carries that boundary explicitly, so a path outside it — including through
a symlink — is refused rather than written. Downloads are selected, not fetched in every format;
existing files are not overwritten, and a rerun replaces only the files the same task saved there
before. OBJ preparation writes a new file. Slicer integration launches a detected
installed application; a launch request is not proof the model was imported.

## Development and validation

Only maintainers need Python 3.11+, PyYAML and jsonschema. None of these tools ships in the CLI
skill folders.

```bash
python3 scripts/build.py
python3 scripts/build.py --check
python3 scripts/validate_skills.py
MESHY_CLI_BIN=/absolute/path/to/meshy node --test tests/*.test.mjs
```

`build.py` copies the shared setup, delivery, troubleshooting, visual-hosts and tools references and the
host files under `references/hosts/` from generation to printing so each skill directory installs on
its own; `--check` fails when a copy is stale. `validate_skills.py` checks frontmatter (with the
`requires` each skill declares), that *How to run it* is each skill's first section and its table has a row for the hosted tools and
a row for a terminal, that
`.mcp.json` names the hosted server and nothing else, link closure, the absence of bundled runtime files, the JSON
envelope and resolved workspace placeholder on every documented CLI command, and the plugin
manifests, for all three skills. It also checks the Cursor manifests against Cursor's plugin and
marketplace schemas, downloaded from a pinned commit of cursor/plugins and checked by hash (set
`CURSOR_SCHEMA_CACHE` to keep them in a folder of your choice), and requires the plugin manifest to
list exactly the generation and printing skills. Given a CLI (`--cli PATH`, or `MESHY_CLI_BIN`), it
also checks that the CLI carries the meshy-cli skill the skills require, with every meshy-cli file
and section they cite; without one it says that this was not checked. Section 1 of the shared
`setup.md` holds the install decisions (when to install, when to run the pinned temporary package,
when to stop, and where to read the meshy-cli skill from), and `validate_skills.py` pins its text,
heading included, word for word in `SETUP_SECTION_1`: changing that section means changing the
validator too. The same holds for section 1 of `references/hosts/deepseek-harness.md`
(`DSH_SECTION_1`) and for the first-use paragraph both SKILL.md files share (`FIRST_RUN`). What one
host needs that no other does goes in that host's own file under `references/hosts/`: the validator
fails on a host or a plugin named anywhere else, except in the one line that sends an agent to the
host's file.

Tests use a loopback API, synthetic credentials and temporary config/workspace directories.
`MESHY_CLI_BIN` is a Meshy CLI 1.x binary: the `meshy` that
`npm install --prefix DIR meshy-cli@1.1.1` puts in `DIR/node_modules/.bin`, as CI does, or one
built from the CLI repository with `go build -o bin/meshy ./cmd/meshy`.
`tests/runner-contract.test.mjs` instead runs the documented `npm exec` entry point, so it
populates an isolated npm cache from the registry on its first run and needs no `MESHY_CLI_BIN`;
it reports itself as pending until the pinned version is published. A test for a command the CLI
under test does not have yet is skipped with that command named. Tests never contact production or
spend credits. Without `MESHY_CLI_BIN`, the CLI contract tests skip explicitly — a skip is not a
pass, so set it.

## Upgrade and rollback

Old task IDs remain usable: `meshy tasks get` or `meshy tasks wait` reads an API task of any type
by its ID, tasks made with CLI 0.8 included; a Creative Lab task is read with its product's own
`meshy creative-lab … get` (see the printing skill's Creative Lab reference); never recreate a task just to migrate. CLI 1.x keeps
0.8's sign-in, so an existing login keeps working. Going back to the 0.9.x skills needs CLI 0.8
again (`npm install -g meshy-cli@0.8`). CLI 0.7.0 removed the project store (`meshy project`, `--project` and `--stage`
are gone), so a `metadata.json` or `history.json` left by an older version is not read: take the
task IDs from it by hand. Returning to an old Python skill requires its old runtime and API-key
setup; it cannot use the CLI OAuth store. Keep the CLI for inspecting in-flight tasks rather than
submitting again.

## Terms, privacy and support

Using Meshy through these skills is covered by Meshy's
[Terms of Use](https://www.meshy.ai/terms-of-use) and
[Privacy Policy](https://www.meshy.ai/privacy-policy).
[Data and local effects](#data-and-local-effects) lists what the CLI sends and writes. For account
or billing help, email support@meshy.ai. Report problems with the skills in
[GitHub issues](https://github.com/meshy-dev/meshy-3d-agent/issues).

## License

[MIT](LICENSE)

This repository contains skills, references, and the manifests and small loader that let hosts install
them as a plugin; it does not include the Meshy CLI or any of its dependencies. Setup installs the
[Meshy CLI](https://www.npmjs.com/package/meshy-cli) from npm as a separate tool, under its own MIT
license.
