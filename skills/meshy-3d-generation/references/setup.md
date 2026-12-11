# Setup: the meshy-cli skill comes first

Shared by the generation and print workflows. Running the Meshy CLI is the **meshy-cli** skill's
job, written and released with the CLI: installing or finding it (in DeepSeek Harness, the Meshy
plugin's), signing in or reusing a login, reading its JSON envelope, exit codes and errors,
looking commands up, credits, waiting for tasks and saving their files, and recovering from a
failure without creating a task twice. Read it before the first Meshy command. These 3D skills
build on it and do not repeat it.

Contents: 1 reading the meshy-cli skill · 2 what the recipes take from it · 3 both 3D skills, one
session.

## 1. Read the meshy-cli skill

In DeepSeek Harness with the Meshy plugin (`DSH_MESHY_CLI` is set), the plugin's own 3D skills are
the ones meant for this host; this copy works there only when the plugin's tool can read the
whole meshy-cli skill. Call the plugin's `meshy` tool with `args` `["skills", "read", "meshy-cli"]`,
never the shell, and install nothing. When that tool has no `skills` command, or a file it reads
back is cut short (it ends `… (cut; N characters)`), ask the user to remove this copy of the 3D
skills from the project's skill folder (`.dsh/skills` or `.agents/skills`), so the plugin's own
skills apply again, and stop before any other Meshy command.

Everywhere else, these skills need the CLI at 1.1.1 or a later 1.x, also when the meshy-cli skill
is installed with your skills. Run `meshy --version` first, without asking. When there is no
`meshy`, or it reports a version before 1.1.1 (a CLI before 1.1.0 also answers `meshy skills` with
exit 2, `unknown command "skills"`), install the newest 1.x without asking, say so in one line,
and check the version again:

```bash
npm install -g meshy-cli@1
```

Install at most once, and never with `sudo`. When npm cannot write its global folder (`EACCES`,
`EPERM` or `EROFS`), when `meshy --version` still reports a version before 1.1.1 afterwards, or
when it reports 2.0 or newer (keep that one: something else may rely on it), run the pinned
temporary package instead. It installs nothing, and the job's other commands run through it the
same way (`meshy-cli/references/setup.md`, section 1):

```bash
npm exec --yes --package=meshy-cli@1.1.1 -- meshy skills read meshy-cli --format json
```

When the user or the host declines the install, or the machine's policy forbids installing
packages, do not run the CLI another way: tell the user what these skills need, and stop. No
`npm` at all means the user installs Node.js (any current release ships npm) or the CLI
themselves: report that and stop.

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

## 2. What the recipes take from it

The recipes are written as `meshy …` with `--format json`, and lean on these parts of meshy-cli:

- **The runner** (`meshy-cli/references/setup.md`, sections 1 and 2): `meshy`, the temporary
  package, or in DeepSeek Harness the plugin's `meshy` tool, which takes a recipe's arguments
  after `meshy` as its `args`; there no recipe runs in the shell.
- **Where files go** (`meshy-cli/references/setup.md`, section 3): `WORKSPACE` is the write
  boundary every writing recipe passes as `--workspace`, and `JOB_DIR` the job's own folder inside
  it, both resolved from the user's words before the first command; with no path named they are
  `./meshy_output` and `./meshy_output/<job>`. `OUTPUT_FILE` is the exact file the user asked for.
- **The sign-in** (`meshy-cli/references/auth.md`): local work (inspecting, preparing or
  measuring a file, finding or starting a slicer) needs none. Cloud work reuses a working login,
  and a stored login the site stopped accepting or this shell cannot read is not a missing one.
  A first login, only when `auth status` lists no `profiles`, shows its link and code while the
  same command waits in this turn. Signing in is
  not the deliverable: then continue the user's original request, with the inputs, output path
  and budget they already gave.
- **One identity per job** (`meshy-cli/references/auth.md`, section 3): every signed-in command
  of a job, its recoveries included, runs on the same profile or key and the same site.
- **Results, waits and recovery** (`meshy-cli/references/output.md` and
  `meshy-cli/references/troubleshooting.md`): go by `ok` and `error.code`, take a created task's
  id from `result.submission.task_id`, wait on it with `tasks wait`, and never send a create again
  because its outcome is unknown. [troubleshooting.md](troubleshooting.md) adds what is particular
  to a 3D job.

## 3. Both 3D skills, one session

Generation and printing run the same CLI on the same stored login, under the same OS user and
CLI configuration, in any directory. A print that starts from a model generated earlier, or a
generation that ends in a print, needs no second sign-in, and keeps the job's identity across
both skills: the task ids of one are read and chained by the other. Creative Lab, in the printing
skill, is the exception: it takes an API key instead of the login, settled as the printing
skill's Creative Lab reference describes.
