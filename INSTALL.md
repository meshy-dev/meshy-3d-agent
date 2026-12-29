# Install Meshy CLI and the Meshy 3D Agent skills

These steps are written for an AI agent. The user only has to approve one sign-in in their
browser. Do not ask the user for an API key (only the Creative Lab print products need one, and
the printing skill asks when they are used), and never use `sudo`.

## Requirements

`npm`, which comes with Node.js, to install the CLI. The CLI itself is a native binary for macOS,
Linux and Windows on x64 or arm64.

```bash
npm --version
```

If `npm` is missing, stop and ask the user to install a current Node.js LTS from
<https://nodejs.org>. Do not try to install it yourself.

A **paid Meshy plan (Pro or above)** is required to create anything. A Free account can sign in,
but every task it creates is refused with HTTP 402 `plan_upgrade_required` (CLI exit 9). Tell
the user this before Step 3, so they know before they sign in.

## Step 1: Install the CLI

On **OpenClaw**, only Step 2 applies. Its combined skill is distributed on its own and names the
CLI version it needs: after installing it, follow that skill's own setup for the CLI, sign-in and
verification, and skip Steps 1, 3 and 4 here. Do not change a `meshy` already installed for it.

```bash
meshy --version
```

- It prints 1.1.1 or a later 1.x: keep it. The skills are written for 1.x, and another major
  version can change flags and output.
- It prints a 0.x version or a 1.x before 1.1.1, or there is no `meshy`: install the newest 1.x.

```bash
npm install -g meshy-cli@1
```

- It prints 2.0 or newer: do not downgrade it, since something else may rely on it. Use the
  temporary package `npm exec --yes --package=meshy-cli@1.1.1 -- meshy …` as `meshy` in the
  steps below.

After installing, run `meshy --version` again. If it still prints a version before 1.1.1 (an
older `meshy` comes first on `PATH`), use the same `npm exec` form as `meshy` in the steps below.
So does a global install that fails because npm cannot write its global folder (`EACCES`, `EPERM`
or `EROFS`). If the user declines the install, or the machine's policy forbids installing
packages, stop and tell the user instead of running the CLI another way.

## Step 2: Install the skills

On **OpenClaw**, install the single combined skill:

```bash
openclaw skills install @arlieeee/meshy-3d-agent
```

On any other agent (Claude Code, Codex, Cursor, Hermes Agent, Gemini CLI, and others), install
the CLI's own meshy-cli skill, which the other two build on, then the generation and printing
skills. The installer detects the agent it runs in; add `-a <agent>` (for example
`-a claude-code` or `-a hermes-agent`) to both commands to choose one explicitly:

```bash
npx -y skills add meshy-dev/meshy-cli --skill meshy-cli -g -y
npx -y skills add meshy-dev/meshy-3d-agent --skill meshy-3d-generation --skill meshy-3d-printing -g -y
```

In Cursor, the model viewer beside the chat comes from the Meshy plugin's rule (see the README's
Cursor plugin section). Skills installed with this command don't include it; the handover names
`meshy view` instead.

On **OpenCode**, the repository is also a plugin that adds both skills and Meshy's hosted tools in
one step: see [OpenCode plugin](README.md#opencode-plugin) in the README. The commands above work
there too, without the hosted tools.

Hermes Agent can also install the skills from its own hub:
`hermes skills install meshy-dev/meshy-cli/skills/meshy-cli`, then
`hermes skills install meshy-dev/meshy-3d-agent/skills/meshy-3d-generation` (and
`…/meshy-3d-printing`).

On **Meta Muse**, which runs in its own cloud machine, do Step 1 on that machine. Then save these
three skills as Muse skills, each together with the files in its `references/` folder:

- <https://github.com/meshy-dev/meshy-cli/tree/main/skills/meshy-cli>
- <https://github.com/meshy-dev/meshy-3d-agent/tree/main/skills/meshy-3d-generation>
- <https://github.com/meshy-dev/meshy-3d-agent/tree/main/skills/meshy-3d-printing>

The sign-in in Step 3 works from there too: the user approves on any device where they can open
the link.

## Step 3: Sign in

```bash
meshy auth status --format json
meshy balance get --format json
```

If `balance get` exits 0, the session works: skip to Step 4. Sign in only when `auth status` exits 3
with an empty `result.profiles` (no credential is stored). Before the checks below: when either
command exits 3 with an `error.message` that starts with `The stored login cannot be read`, the
login is still stored but this shell cannot open it. Do not sign in; follow the reason the rest of
the message gives. A key that `could not be read` for any reason but `is corrupt` (a locked OS
keychain, `permission denied`, a sandbox or SSH session) is an access problem: ask the user to
restore access, or run both commands again outside the sandbox, then check again. A `file` key that
`is corrupt` or `is unusable` is a broken key file: tell the user, and start no login until they
repair or replace it, since none could be saved. Any other reason (an OS store key that is corrupt,
a key that `is gone` or `does not match`, a sealed value of unknown format) means this login will
not open again: tell the user, and only if they agree to sign in again, do it as for a login the
site stopped accepting, below.
A stored login the site stopped accepting (`auth status` exits 3
with `needs_login`, or `balance get` exits 3 while status showed `"kind": "oauth"` with
`"source": "file"`) is signed in again as section 1 of the meshy-cli skill's
[auth reference](https://github.com/meshy-dev/meshy-cli/blob/main/skills/meshy-cli/references/auth.md)
describes (the login the CLI names when its `--region` is the site you are setting up, or the
user signs in themselves), not with the first login below. A `balance get` exit 3 whose message
says the refresh needs to write the credentials file is a sandbox, not a refused login: run it
again outside the sandbox. Exit 3 on an API key (`"kind": "api_key"`, from
`env`, `env-file` or a stored profile) means that key was refused, and a login would not fix it:
tell the user. Any other failure, such as exit 7 (`network`), is not a sign-in problem: follow the
[troubleshooting reference](https://github.com/meshy-dev/meshy-cli/blob/main/skills/meshy-cli/references/troubleshooting.md) instead of
signing in. To sign in:

```bash
meshy auth login --format json
```

Within a few seconds the CLI prints lines like these on stderr:

```text
To sign in, open https://www.meshy.ai/oauth/device and enter the code WXYZ-1234
  (or open https://www.meshy.ai/oauth/device?user_code=WXYZ-1234)
Waiting for the approval (the code expires in 10m0s)...
```

Send the user that link and code **exactly as printed**, and tell them to open the link, sign
in to Meshy, type the code and approve. Keep the command running and wait for it to exit on its
own. It finishes when the user approves, and the code expires after about 10 minutes. Do not start a
second login, and do not ask the user to paste anything back. The CLI stores the session itself.

If the code expires, run the same login command again.

For an agent that runs unattended, recommend an API key instead of this sign-in: the user creates
one on <https://www.meshy.ai/developers/keys> (this needs a Pro plan or higher) with **Access** set
to **Restricted**, only the permissions the job needs, and a **Monthly credit limit**, and stores it
as `MESHY_API_KEY` in the agent's secret settings, never in the chat. Creative Lab products need a
key with full access.

## Step 4: Verify

```bash
meshy auth status --format json
meshy balance get --format json
```

When `balance get` exits 0, tell the user the setup is done and how many credits they have;
otherwise handle the failure as in Step 3. Nothing has been spent. If your
agent loads skills only at startup, ask the user to start a new session. Tell every user that
creating tasks needs a Pro plan or above (plans and prices: <https://www.meshy.ai/pricing>):
neither command above shows the plan, so a Free account looks the same here. Don't suggest an
upgrade. Then suggest a first request, for example: *"Make a 3D model of a lovely baby husky"* or
*"Help me 3D print a small dragon figurine"*.
