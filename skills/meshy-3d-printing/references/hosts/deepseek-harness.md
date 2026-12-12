# DeepSeek Harness

Only for DeepSeek Harness with the Meshy plugin, where the environment variable `DSH_MESHY_CLI`
is set. Anywhere else this file does not apply: [Setup](../setup.md), section 1, says how to run the
CLI. Here its rules hold for the whole job, in place of Setup, section 1.

Contents: 1 which 3D skills apply · 2 running commands · 3 paid commands · 4 Creative Lab.

## 1. Which 3D skills apply

The plugin's own 3D skills are the ones meant for this host; this copy works here only when the
plugin's tool can read the whole meshy-cli skill. Call the plugin's `meshy` tool with `args`
`["skills", "read", "meshy-cli"]`, never the shell, and install nothing. When that tool has no
`skills` command, or a file it reads back is cut short (it ends `… (cut; N characters)`), ask the
user to remove this copy of the 3D skills from the project's skill folder (`.dsh/skills` or
`.agents/skills`), so the plugin's own skills apply again, and stop before any other Meshy
command.

## 2. Running commands

Every Meshy command goes through the plugin's `meshy` tool, never the shell: its `args` are a
recipe's arguments after `meshy`, one item per argument. Where these skills write `meshy …`, that
is the tool call. Install nothing.

## 3. Paid commands

The plugin asks the user before every paid command (`meshy-cli/references/setup.md`, section 2,
*Credits*). In a run with nobody to answer, nobody can approve one: the defaults in
[Delivery](../delivery.md), *When nobody can answer*, then cover the free steps only, and the
hand-over lists each paid step that did not run.

## 4. Creative Lab

For meshy-3d-printing's Creative Lab products: the plugin's `meshy` tool refuses a key file and a
base URL (`meshy-cli/references/setup.md`, section 2), so on a login Creative Lab runs here only
under an API-key profile the user already stored and names. When `auth status --profile NAME`
reports `kind: "api_key"` and the job's own site (`result.base_url`), the Creative Lab flags are
`--profile NAME`. Without such a profile, tell the user Creative Lab is not available here,
without asking for a key or suggesting they store one, and create nothing.
